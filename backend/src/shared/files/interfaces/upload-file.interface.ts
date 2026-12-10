import type { FileBucket } from '../file-bucket';

export interface UploadFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  bucket?: FileBucket;
  hackathonId?: number;
  teamId?: number;
}
