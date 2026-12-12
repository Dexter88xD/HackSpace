import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  ILike,
  IsNull,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';

import { User } from './entities/user.entity';
import { UserProfile } from './entities/user-profile.entity';

import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ProfileResponseDto } from './dto/profile-response-dto';
import { PublicProfileResponseDto } from './dto/public-profile-response.dto';

import { StoredFile } from '../../shared/files/entities/stored-file.entity';
import { PendingFileDeletion } from '../../shared/files/entities/pending-file-deletion.entity';
import { FileManager } from '../../shared/files/file-manager';
import type { UploadFile } from '../../shared/files/interfaces/upload-file.interface';
import { FileBucket } from '../../shared/files/file-bucket';
import { FileType } from '../../shared/files/file-type';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(UserProfile)
    private readonly userProfileRepository: Repository<UserProfile>,
    private readonly dataSource: DataSource,
    private readonly fileManager: FileManager,
  ) {}

  async getProfile(userId: number): Promise<ProfileResponseDto> {
    try {
      return this.toResponse(await this.findProfile(userId));
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      // New accounts have no profile yet: give them an empty one instead of a 404.
      try {
        return await this.createProfile(userId, {});
      } catch (creationError) {
        if (!(creationError instanceof ConflictException)) throw creationError;
        return this.toResponse(await this.findProfile(userId));
      }
    }
  }

  async getAvatar(userId: number): Promise<StreamableFile> {
    const profile = await this.findProfile(userId);
    if (!profile.avatar) throw new NotFoundException('Avatar not found');
    return new StreamableFile(
      await this.fileManager.getStream(profile.avatar),
      {
        type:
          profile.avatar.fileType === FileType.JPG ? 'image/jpeg' : 'image/png',
        disposition: 'inline',
      },
    );
  }

  async createProfile(
    userId: number,
    dto: CreateProfileDto,
  ): Promise<ProfileResponseDto> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) throw new NotFoundException('User not found');

    const existingProfile = await this.userProfileRepository.findOne({
      where: {
        user: { id: userId },
      },
    });

    if (existingProfile) {
      if (
        existingProfile.bio === null &&
        existingProfile.organizationName === null &&
        existingProfile.major === null
      ) {
        return this.updateProfile(userId, dto);
      }
      throw new ConflictException('Profile already exists');
    }

    const profile = this.userProfileRepository.create({
      bio: dto.bio ?? null,
      avatar: null,
      organizationName: dto.organizationName ?? null,
      major: dto.major ?? null,
      user,
    });

    try {
      const savedProfile = await this.userProfileRepository.save(profile);
      return this.toResponse(savedProfile);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === '23505'
      ) {
        throw new ConflictException('Profile already exists');
      }

      throw error;
    }
  }

  async updateProfile(
    userId: number,
    dto: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    const profile = await this.findProfile(userId);

    try {
      const changes = {
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.organizationName !== undefined
          ? { organizationName: dto.organizationName }
          : {}),
        ...(dto.major !== undefined ? { major: dto.major } : {}),
      };
      if (Object.keys(changes).length) {
        await this.userProfileRepository.update(profile.id, changes);
      }
      return this.toResponse(await this.findProfile(userId));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === '23505'
      ) {
        throw new ConflictException(
          'Profile update conflicts with existing data',
        );
      }
      throw error;
    }
  }

  private avatarUrl(avatar: StoredFile | null): string | null {
    return avatar
      ? `/api/users/me/profile/avatar?file=${encodeURIComponent(avatar.id)}`
      : null;
  }

  private toResponse(profile: UserProfile): ProfileResponseDto {
    return {
      id: profile.id,
      bio: profile.bio,
      avatarFileId: profile.avatar?.id ?? null,
      avatarUrl: this.avatarUrl(profile.avatar),
      organizationName: profile.organizationName,
      major: profile.major,
    };
  }

  private async findProfile(userId: number): Promise<UserProfile> {
    const profile = await this.userProfileRepository.findOne({
      relations: { avatar: true },
      where: {
        user: {
          id: userId,
        },
      },
    });

    if (!profile) throw new NotFoundException('Profile not found');

    return profile;
  }

  async getPublicProfile(userId: number): Promise<PublicProfileResponseDto> {
    const user = await this.userRepository.findOne({
      where: { id: userId, deletedAt: IsNull() },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const profile = await this.userProfileRepository.findOne({
      where: { user: { id: userId } },
      relations: {
        avatar: true,
        skills: true,
      },
    });

    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      bio: profile?.bio ?? null,
      major: profile?.major ?? null,
      organizationName: profile?.organizationName ?? null,
      avatarUrl: profile?.avatar ? `/api/users/${userId}/public/avatar` : null,
      skills: profile?.skills?.map((skill) => skill.name) ?? [],
    };
  }

  async searchUsers(query: string, currentUserId: number) {
    const q = query?.trim() ?? '';

    if (q.length < 2 || q.length > 50) {
      throw new BadRequestException(
        'Search must contain between 2 and 50 characters',
      );
    }

    const escaped = q.replace(/[\\%_]/g, '\\$&');

    const users = await this.userRepository.find({
      where: {
        id: Not(currentUserId),
        username: ILike(`%${escaped}%`),
        deletedAt: IsNull(),
      },
      select: {
        id: true,
        username: true,
        fullName: true,
      },
      relations: {
        profile: {
          avatar: true,
        },
      },
      order: {
        username: 'ASC',
      },
      take: 10,
    });

    return users.map((user) => ({
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.profile?.avatar
        ? `/api/users/${user.id}/public/avatar`
        : null,
    }));
  }

  async uploadAvatar(
    userId: number,
    file: UploadFile | undefined,
  ): Promise<string> {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    // check allowed file types
    if (file.mimetype !== 'image/jpeg' && file.mimetype !== 'image/png') {
      throw new BadRequestException('Avatar must be a JPG or PNG file');
    }

    // get profile
    let profile: UserProfile;
    try {
      profile = await this.findProfile(userId);
    } catch (error) {
      if (!(error instanceof NotFoundException)) throw error;
      try {
        await this.createProfile(userId, {});
      } catch (creationError) {
        // Another request may have created the profile in the meantime.
        if (!(creationError instanceof ConflictException)) throw creationError;
      }
      profile = await this.findProfile(userId);
    }

    const storedAvatar = await this.fileManager.upload({
      ...file,
      bucket: FileBucket.AVATAR,
    });
    let pending: PendingFileDeletion[];
    try {
      pending = await this.dataSource.transaction(async (manager) => {
        const profiles = manager.getRepository(UserProfile);
        const locked = await profiles.findOne({
          where: { id: profile.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!locked) throw new NotFoundException('Profile not found');
        const current = await profiles.findOne({
          where: { id: profile.id },
          relations: { avatar: true },
        });
        if (!current) throw new NotFoundException('Profile not found');
        await profiles.update(profile.id, { avatar: storedAvatar });
        if (current.avatar && current.avatar.id !== storedAvatar.id) {
          return this.fileManager.stageDelete(current.avatar, manager);
        }
        return [];
      });
    } catch (error) {
      await this.cleanupAvatar(storedAvatar);
      throw error;
    }

    await this.fileManager.processPendingDeletions(pending);
    return this.avatarUrl(storedAvatar)!;
  }

  async deleteAvatar(userId: number): Promise<void> {
    const pending = await this.dataSource.transaction(async (manager) => {
      const profiles = manager.getRepository(UserProfile);
      const locked = await profiles.findOne({
        where: { user: { id: userId } },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) return [];
      const current = await profiles.findOne({
        where: { id: locked.id },
        relations: { avatar: true },
      });
      if (!current?.avatar) return [];
      await profiles.update(locked.id, { avatar: null });
      return this.fileManager.stageDelete(current.avatar, manager);
    });
    await this.fileManager.processPendingDeletions(pending);
  }

  private async cleanupAvatar(file: StoredFile): Promise<void> {
    try {
      const pending = await this.dataSource.transaction((manager) =>
        this.fileManager.stageDelete(file, manager),
      );
      await this.fileManager.processPendingDeletions(pending);
    } catch (error) {
      this.logger.error(`Failed to clean up avatar file ${file.id}`, error);
    }
  }
}
