import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  OnModuleInit,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, type EntityManager } from 'typeorm';
import { InjectS3 } from 'nestjs-s3';
import type { S3 } from 'nestjs-s3';
import { S3ServiceException } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import { FileManager, MAX_FILE_UPLOAD_BYTES } from './file-manager';
import type { UploadFile } from './interfaces/upload-file.interface';
import { StoredFile } from './entities/stored-file.entity';
import { PendingFileDeletion } from './entities/pending-file-deletion.entity';
import { ALLOWED_FILE_TYPES } from './file-type';
import { validateFileFormat } from './validate-file-format';
import { Hackathon } from '../../domains/hackathons/entities/hackathon.entity';
import { Team } from '../../domains/teams/entities/team.entity';
import { FileBucket } from './file-bucket';

@Injectable()
export class S3FileManager extends FileManager implements OnModuleInit {
  private readonly logger = new Logger(S3FileManager.name);

  constructor(
    @InjectS3() private readonly s3: S3,
    @InjectRepository(StoredFile)
    private readonly files: Repository<StoredFile>,
    @InjectRepository(Hackathon)
    private readonly hackathons: Repository<Hackathon>,
    @InjectRepository(Team) private readonly teams: Repository<Team>,
    @InjectRepository(PendingFileDeletion)
    private readonly pendingDeletions: Repository<PendingFileDeletion>,
    @Inject(MAX_FILE_UPLOAD_BYTES) private readonly maxUploadBytes: number,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    for (const bucket of Object.values(FileBucket)) {
      try {
        await this.s3.headBucket({ Bucket: bucket });
      } catch (error) {
        const reason = error instanceof Error ? error.name : 'unknown error';
        throw new Error(
          `Cannot access MinIO bucket "${bucket}" (${reason}); check application credentials and run MinIO provisioning`,
          { cause: error },
        );
      }
    }
  }

  async delete(file: StoredFile): Promise<void> {
    await this.deleteObject(file);
    await this.files.delete(file.id);
  }

  async deleteObject(
    file: Pick<StoredFile, 'bucket' | 'storedName'>,
  ): Promise<void> {
    try {
      await this.s3.deleteObject({
        Bucket: file.bucket,
        Key: file.storedName,
      });
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      ) {
        return;
      }
      throw error;
    }
  }

  async stageDelete(
    files: StoredFile | StoredFile[],
    manager: EntityManager,
  ): Promise<PendingFileDeletion[]> {
    const list = Array.isArray(files) ? files : [files];
    if (list.length === 0) return [];

    const pendingRepo = manager.getRepository(PendingFileDeletion);
    const seen = new Set<string>();
    const records: PendingFileDeletion[] = [];

    for (const file of list) {
      const key = `${file.bucket}:${file.storedName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      records.push(
        pendingRepo.create({
          id: randomUUID(),
          bucket: file.bucket,
          storedName: file.storedName,
          attempts: 0,
          lastError: null,
          lastAttemptAt: null,
        }),
      );
    }

    await pendingRepo
      .createQueryBuilder()
      .insert()
      .into(PendingFileDeletion)
      .values(records)
      .orIgnore()
      .execute();

    await manager.delete(
      StoredFile,
      list.map((file) => file.id),
    );

    return records;
  }

  async processPendingDeletions(
    pending?: PendingFileDeletion[],
  ): Promise<void> {
    const targets =
      pending ??
      (await this.pendingDeletions.find({
        order: {
          lastAttemptAt: { direction: 'ASC', nulls: 'FIRST' },
          createdAt: 'ASC',
        },
        take: 100,
      }));

    for (const item of targets) {
      try {
        await this.deleteObject(item);
        await this.pendingDeletions.delete({
          bucket: item.bucket,
          storedName: item.storedName,
        });
      } catch (error) {
        this.logger.error(
          `Failed to delete MinIO object ${item.bucket}/${item.storedName}`,
          error,
        );
        try {
          await this.pendingDeletions
            .createQueryBuilder()
            .update(PendingFileDeletion)
            .set({
              attempts: () => 'attempts + 1',
              lastError: error instanceof Error ? error.message : String(error),
              lastAttemptAt: new Date(),
            })
            .where('bucket = :bucket AND stored_name = :storedName', {
              bucket: item.bucket,
              storedName: item.storedName,
            })
            .execute();
        } catch (updateError) {
          this.logger.error(
            `Failed to record retry metadata for ${item.bucket}/${item.storedName}`,
            updateError,
          );
        }
      }
    }
  }

  async getStream(file: StoredFile): Promise<Readable> {
    try {
      const object = await this.s3.getObject({
        Bucket: file.bucket,
        Key: file.storedName,
      });
      if (!(object.Body instanceof Readable)) {
        throw new InternalServerErrorException('File stream is unavailable');
      }
      return object.Body;
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      ) {
        throw new NotFoundException('File not found');
      }
      throw error;
    }
  }

  async upload(file: UploadFile, manager?: EntityManager): Promise<StoredFile> {
    const files = manager?.getRepository(StoredFile) ?? this.files;
    const hackathons = manager?.getRepository(Hackathon) ?? this.hackathons;
    const teams = manager?.getRepository(Team) ?? this.teams;
    if (file.buffer.length > this.maxUploadBytes) {
      throw new PayloadTooLargeException(
        `File exceeds the maximum upload size of ${this.maxUploadBytes} bytes`,
      );
    }
    const allowed =
      ALLOWED_FILE_TYPES[extname(file.originalname).toLowerCase()];
    if (!allowed || !allowed.mimeTypes.includes(file.mimetype.toLowerCase())) {
      throw new BadRequestException('Unsupported file type or MIME mismatch');
    }
    await validateFileFormat(file.buffer, allowed.type);
    const bucket = file.bucket ?? FileBucket.DEFAULT;
    if (!Object.values(FileBucket).includes(bucket)) {
      throw new BadRequestException('Invalid bucket name');
    }

    let hackathon: Hackathon | null = null;
    let team: Team | null = null;
    if (file.hackathonId !== undefined) {
      hackathon = await hackathons.findOneBy({ id: file.hackathonId });
      if (!hackathon) throw new NotFoundException('Hackathon not found');
    }
    if (file.teamId !== undefined) {
      team = await teams.findOne({
        where: { id: file.teamId },
        relations: { hackathon: true },
      });
      if (!team) throw new NotFoundException('Team not found');
      if (hackathon && hackathon.id !== team.hackathon.id) {
        throw new BadRequestException(
          'Team does not belong to the specified hackathon',
        );
      }
      hackathon = team.hackathon;
    }

    const id = randomUUID();
    const key = `${id}${extname(file.originalname)}`;
    const storedFile = files.create({
      id,
      name: file.originalname,
      bucket,
      storedName: key,
      fileType: allowed.type,
      hackathon,
      team,
    });

    await this.s3.putObject({
      Bucket: bucket,
      Key: key,
      Body: file.buffer,
      ContentType: allowed.mimeTypes[0],
    });

    try {
      return await files.save(storedFile);
    } catch (error) {
      try {
        await this.s3.deleteObject({ Bucket: bucket, Key: key });
      } catch (cleanupError) {
        this.logger.error(
          'Failed to delete uploaded object after metadata save failed',
          cleanupError,
        );
      }
      throw error;
    }
  }
}
