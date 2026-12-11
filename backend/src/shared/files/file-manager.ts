import type { StoredFile } from './entities/stored-file.entity';
import type { PendingFileDeletion } from './entities/pending-file-deletion.entity';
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
  abstract deleteObject(
    file: Pick<StoredFile, 'bucket' | 'storedName'>,
  ): Promise<void>;
  abstract stageDelete(
    files: StoredFile | StoredFile[],
    manager: EntityManager,
  ): Promise<PendingFileDeletion[]>;
  abstract processPendingDeletions(
    pending?: PendingFileDeletion[],
  ): Promise<void>;
}
