import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { FileBucket } from '../file-bucket';

@Entity('pending_file_deletions')
@Unique('UQ_pending_file_deletions_bucket_stored_name', [
  'bucket',
  'storedName',
])
export class PendingFileDeletion {
  @PrimaryColumn({
    type: 'uuid',
    primaryKeyConstraintName: 'PK_pending_file_deletions',
  })
  id!: string;

  @Column({ type: 'varchar', length: 63 })
  bucket!: FileBucket;

  @Column({ name: 'stored_name', type: 'text' })
  storedName!: string;

  @Column({ type: 'integer', default: 0 })
  attempts!: number;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError!: string | null;

  @Column({ name: 'last_attempt_at', type: 'timestamp', nullable: true })
  lastAttemptAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;
}
