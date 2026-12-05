import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export const ACTIVE_API_KEY_INDEX = 'UQ_api_keys_active_user';

@Entity('api_keys')
@Index('IDX_api_keys_user_id', ['userId'])
@Index(ACTIVE_API_KEY_INDEX, ['userId'], {
  unique: true,
  where: '"revoked_at" IS NULL',
})
@Check('CHK_api_keys_digest_length', 'octet_length("secret_digest") = 32')
export class ApiKey {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'integer' })
  userId!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_api_keys_user' })
  user!: User;

  @Column({ name: 'secret_digest', type: 'bytea', select: false })
  secretDigest!: Buffer;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;
}
