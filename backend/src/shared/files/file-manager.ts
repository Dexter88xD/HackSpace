import type { StoredFile } from './entities/stored-file.entity';
import type { EntityManager } from 'typeorm';
import type { Readable } from 'node:stream';
import type { UploadFile } from './interfaces/upload-file.interface';

export const MAX_FILE_UPLOAD_BYTES = 'MAX_FILE_UPLOAD_BYTES';

export abstract class FileManager {
  abstract upload(
    file: UploadFile,
    manager?: EntityManager,
  ): Promise<StoredFile>;
  abstract getStream(file: StoredFile): Promise<Readable>;
  abstract delete(file: StoredFile): Promise<void>;
  abstract deleteObject(file: StoredFile): Promise<void>;
}
