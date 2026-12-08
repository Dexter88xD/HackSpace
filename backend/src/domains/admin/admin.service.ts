import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  ILike,
  IsNull,
  QueryFailedError,
  Repository,
} from 'typeorm';

import { ChatGateway } from '../chat/chat.gateway';
import { User } from '../users/entities/user.entity';
import { RoleName, UserRole } from '../users/entities/user-role.entity';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ApiKeysService } from '../auth/api-keys/api-keys.service';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly chatGateway: ChatGateway,
    private readonly keys: ApiKeysService,
  ) {}

  async findUsers(query: AdminUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.search?.trim() ?? '';

    const where = search
      ? [
          { username: ILike(`%${search}%`), deletedAt: IsNull() },
          { fullName: ILike(`%${search}%`), deletedAt: IsNull() },
          { email: ILike(`%${search}%`), deletedAt: IsNull() },
        ]
      : { deletedAt: IsNull() };

    const [users, total] = await this.userRepository.findAndCount({
      where,
      relations: { role: true },
      order: { id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const activeKeys = await this.keys.findActiveIdsByUserIds(
      users.map((user) => user.id),
    );

    return {
      data: users.map((user) =>
        this.toResponse(user, activeKeys.get(user.id) ?? null),
      ),
      total,
      page,
      limit,
    };
  }

  async findUser(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId, deletedAt: IsNull() },
      relations: { role: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const [activeKey] = await this.keys.list(user.id);
    return this.toResponse(user, activeKey?.id ?? null);
  }

  async updateUser(userId: number, body: UpdateUserDto) {
    if (body.username === undefined && body.fullName === undefined)
      throw new BadRequestException('Provide a username or a full name');

    // update() writes only the sent fields; save() would also write back an
    // outdated role or deletedAt.
    const result = await this.userRepository
      .update({ id: userId, deletedAt: IsNull() }, body)
      .catch((error: unknown) => {
        if (
          error instanceof QueryFailedError &&
          (error.driverError as { code?: string }).code === '23505'
        )
          throw new ConflictException('Username is already taken');
        throw error;
      });
    if (!result.affected) throw new NotFoundException('User not found');

    const user = await this.userRepository.findOneOrFail({
      where: { id: userId },
      relations: { role: true },
    });
    const [activeKey] = await this.keys.list(user.id);
    return this.toResponse(user, activeKey?.id ?? null);
  }

  async updateRole(userId: number, roleName: RoleName) {
    const user = await this.dataSource.transaction(async (manager) => {
      const user = await this.lockAndFindUser(manager, userId);
      if (user.role.roleName === roleName) return user;

      const newRole = await manager.findOne(UserRole, {
        where: { roleName },
      });
      if (!newRole) throw new NotFoundException('Role not found');

      if (user.role.roleName === RoleName.ROLE_ADMIN)
        await this.ensureNotLastAdmin(manager, 'demote');

      user.role = newRole;
      await manager.save(user);
      return user;
    });

    const [activeKey] = await this.keys.list(user.id);
    return this.toResponse(user, activeKey?.id ?? null);
  }

  async deleteUser(userId: number): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const user = await this.lockAndFindUser(manager, userId);

      if (user.role.roleName === RoleName.ROLE_ADMIN)
        await this.ensureNotLastAdmin(manager, 'delete');

      await manager.update(User, user.id, { deletedAt: new Date() });
    });

    // After the commit: close the sockets the user already has open.
    this.chatGateway.disconnectUser(userId);
  }

  // Locks the ROLE_ADMIN row first so concurrent role changes and deletions
  // run one after the other; the admin count is then always up to date.
  private async lockAndFindUser(manager: EntityManager, userId: number) {
    await manager.findOne(UserRole, {
      where: { roleName: RoleName.ROLE_ADMIN },
      lock: { mode: 'pessimistic_write' },
    });
    const user = await manager.findOne(User, {
      where: { id: userId, deletedAt: IsNull() },
      relations: { role: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async ensureNotLastAdmin(
    manager: EntityManager,
    action: 'demote' | 'delete',
  ) {
    const adminCount = await manager.count(User, {
      where: {
        role: { roleName: RoleName.ROLE_ADMIN },
        deletedAt: IsNull(),
      },
    });
    if (adminCount <= 1)
      throw new ConflictException(`Cannot ${action} the last administrator`);
  }

  private toResponse(user: User, keyId: string | null) {
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      role: user.role.roleName,
      createdAt: user.createdAt,
      keyId,
    };
  }
}
