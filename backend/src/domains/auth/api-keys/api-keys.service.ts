import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { In, IsNull, QueryFailedError, Repository } from 'typeorm';
import { ACTIVE_API_KEY_INDEX, ApiKey } from './api-key.entity';
import { User } from '../../users/entities/user.entity';
import { RoleName } from '../../users/entities/user-role.entity';

const credentialPattern =
  /^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})\.([a-f0-9]{64})$/;

function digest(secret: string): Buffer {
  return createHash('sha256').update(secret).digest();
}

@Injectable()
export class ApiKeysService {
  private readonly logger = new Logger(ApiKeysService.name);

  constructor(
    @InjectRepository(ApiKey) private readonly keys: Repository<ApiKey>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async list(userId: number) {
    const keys = await this.keys.find({
      where: { userId, revokedAt: IsNull() },
      select: { id: true, createdAt: true },
    });
    return keys.map(({ id, createdAt }) => ({ id, createdAt }));
  }

  async findActiveIdsByUserIds(
    userIds: number[],
  ): Promise<Map<number, string>> {
    if (userIds.length === 0) return new Map();
    const keys = await this.keys.find({
      where: { userId: In(userIds), revokedAt: IsNull() },
      select: { id: true, userId: true },
    });
    return new Map(keys.map(({ userId, id }) => [userId, id]));
  }

  async issue(userId: number) {
    const id = randomUUID();
    const secret = randomBytes(32).toString('hex');
    const createdAt = new Date();

    try {
      await this.keys.insert({
        id,
        userId,
        secretDigest: digest(secret),
        createdAt,
      });
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const failure = error.driverError as {
          code?: string;
          constraint?: string;
        };
        if (
          failure.code === '23505' &&
          failure.constraint === ACTIVE_API_KEY_INDEX
        ) {
          throw new ConflictException(
            'Revoke the active API key before issuing another',
          );
        }
      }
      throw error;
    }

    this.logger.log({ message: 'API key issued', userId, keyId: id });
    return { id, createdAt, apiKey: `${id}.${secret}` };
  }

  async revoke(userId: number, id: string): Promise<void> {
    const isAdmin = await this.users.existsBy({
      id: userId,
      deletedAt: IsNull(),
      role: { roleName: RoleName.ROLE_ADMIN },
    });

    const target = isAdmin ? { id } : { userId, id };
    const result = await this.keys.update(
      { ...target, revokedAt: IsNull() },
      { revokedAt: () => 'CURRENT_TIMESTAMP' },
    );

    if (result.affected) {
      this.logger.log({ message: 'API key revoked', userId, keyId: id });
      return;
    }

    if (!(await this.keys.existsBy(target))) {
      throw new NotFoundException('API key not found');
    }
  }

  async authenticate(credential: string): Promise<number | null> {
    if (credential.length !== 101) return null;
    const match = credentialPattern.exec(credential);
    if (!match) return null;

    const [, id, secret] = match;
    const key = await this.keys.findOne({
      where: { id, revokedAt: IsNull(), user: { deletedAt: IsNull() } },
      select: { id: true, userId: true, secretDigest: true },
    });

    if (!key || !timingSafeEqual(key.secretDigest, digest(secret))) return null;
    return key.userId;
  }
}
