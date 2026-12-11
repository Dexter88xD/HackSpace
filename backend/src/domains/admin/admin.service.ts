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
  In,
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
import { Team } from '../teams/entities/team.entity';
import { TeamMember } from '../teams/entities/team-member.entity';
import { TeamJoinRequest } from '../teams/entities/team-join-request.entity';
import { Friendship } from '../friendships/entities/friendship.entity';
import { HackathonPhaseName } from '../hackathons/entities/hackathon-phase.entity';
import { ChatMember } from '../chat/entities/chat-member.entity';
import { ChatRoomType } from '../chat/entities/chat-room.entity';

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
    const revokedSeats = await this.dataSource.transaction(async (manager) => {
      const user = await this.lockAndFindUser(manager, userId);

      if (user.role.roleName === RoleName.ROLE_ADMIN)
        await this.ensureNotLastAdmin(manager, 'delete');

      await manager.update(User, user.id, { deletedAt: new Date() });

      // A deleted user can no longer log in, so free their team slots (the
      // next member becomes leader), drop their join requests and friendships.
      const memberships = await manager.find(TeamMember, {
        where: { hackathonUser: { user: { id: user.id } } },
        relations: { team: { hackathon: { phases: true } } },
      });
      const now = new Date();
      for (const membership of memberships) {
        const { team } = membership;
        // Lock the team like TeamsService, so joins and leaves wait for us.
        await manager.findOne(Team, {
          where: { id: team.id },
          lock: { mode: 'pessimistic_write' },
        });
        await manager.remove(membership);

        // Like a leave, an empty team is only deleted during registration,
        // before it can have files, a submission or scores.
        const registrationOpen = team.hackathon.phases.some(
          (phase) =>
            phase.phaseName === HackathonPhaseName.REGISTRATION &&
            now >= phase.startAt &&
            now < phase.endAt,
        );
        if (
          registrationOpen &&
          !(await manager.existsBy(TeamMember, { team: { id: team.id } }))
        )
          await manager.delete(Team, team.id);
      }
      await manager.remove(
        await manager.findBy(TeamJoinRequest, {
          hackathonUser: { user: { id: user.id } },
        }),
      );
      await manager.delete(Friendship, { requesterId: user.id });
      await manager.delete(Friendship, { addresseeId: user.id });

      // Remove the user's chat seats, and the other person's seat in their
      // private chats, like removeFriend. Messages are kept.
      const seats = await manager.find(ChatMember, {
        where: { user: { id: user.id } },
        relations: { chatRoom: true },
      });
      const privateRoomIds = seats
        .filter((seat) => seat.chatRoom.chatRoomType === ChatRoomType.PRIVATE)
        .map((seat) => seat.chatRoom.id);
      await manager.remove(seats);

      const friendSeats = await manager.find(ChatMember, {
        where: { chatRoom: { id: In(privateRoomIds) } },
        relations: { user: true, chatRoom: true },
      });
      const revoked = friendSeats.map((seat) => ({
        userId: seat.user.id,
        roomId: seat.chatRoom.id,
      }));
      await manager.remove(friendSeats);
      return revoked;
    });

    // After the commit: close the sockets the user already has open, and
    // take the former friends' sockets out of the private chats.
    this.chatGateway.disconnectUser(userId);
    for (const seat of revokedSeats)
      await this.chatGateway.removeUserFromRoom(seat.userId, seat.roomId);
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
