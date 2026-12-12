import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  EntityManager,
  IsNull,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { Hackathon } from './entities/hackathon.entity';
import { CreateHackathonDto } from './dto/create-hackathon.dto';
import { UpdateHackathonDto } from './dto/update-hackathon.dto';
import { HackathonSettings } from './entities/hackathon-settings.entity';
import {
  HackathonFiltersDto,
  HackathonSortField,
  SortOrder,
} from './dto/hackathons-filters.dto';
import { HackathonUser, HackRoleName } from './entities/hackathon-user.entity';
import { User } from '../users/entities/user.entity';
import { RoleName } from '../users/entities/user-role.entity';
import { HackathonPhaseName } from './entities/hackathon-phase.entity';
import { Team } from '../teams/entities/team.entity';
import { TeamMember } from '../teams/entities/team-member.entity';
import { TeamSubmission } from '../teams/entities/team-submission.entity';
import { validatePhaseSchedule } from './utils/validate-phase-schedule';
import { HackathonPhase } from './entities/hackathon-phase.entity';
import { StoredFile } from '../../shared/files/entities/stored-file.entity';
import { FileManager } from '../../shared/files/file-manager';
import { ChatMember } from '../chat/entities/chat-member.entity';
import { ChatGateway } from '../chat/chat.gateway';

@Injectable()
export class HackathonsService {
  constructor(
    @InjectRepository(Hackathon)
    private readonly hackathonRepository: Repository<Hackathon>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(HackathonUser)
    private readonly hackathonUserRepository: Repository<HackathonUser>,

    private readonly dataSource: DataSource,
    private readonly storage: FileManager,
    private readonly chatGateway: ChatGateway,
  ) {}

  async canEditHackathon(
    hackathonId: number,
    userId: number,
    manager?: EntityManager,
  ): Promise<boolean> {
    const userRepository = manager?.getRepository(User) ?? this.userRepository;

    const hackathonUserRepository =
      manager?.getRepository(HackathonUser) ?? this.hackathonUserRepository;

    const user = await userRepository.findOne({
      where: { id: userId },
      relations: { role: true },
    });

    if (!user?.role) {
      return false;
    }

    if (user.role.roleName === RoleName.ROLE_ADMIN) {
      return true;
    }

    const membership = await hackathonUserRepository.findOne({
      where: {
        user: { id: userId },
        hackathon: { id: hackathonId },
        hackRoleName: HackRoleName.ORGANIZER,
      },
    });

    return !!membership;
  }

  async findAll(filterQuery: HackathonFiltersDto) {
    if (
      filterQuery.startDate &&
      filterQuery.endDate &&
      filterQuery.startDate > filterQuery.endDate
    ) {
      throw new BadRequestException(
        'startDate must be before or equal to endDate',
      );
    }
    const query = this.hackathonRepository.createQueryBuilder('hackathon');
    const pageNumber = filterQuery.page ?? 1;
    const pageLimit = filterQuery.limit ?? 12;
    const now = new Date();

    if (filterQuery.upcomingOnly === true) {
      query.andWhere('hackathon.startAt > :now', { now });
    }

    if (filterQuery.search) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where('hackathon.title ILIKE :search')
            .orWhere('hackathon.description ILIKE :search')
            .orWhere('hackathon.organizationName ILIKE :search');
        }),
        { search: `%${filterQuery.search}%` },
      );
    }

    if (filterQuery.startDate) {
      query.andWhere('hackathon.endAt >= :startDate', {
        startDate: new Date(`${filterQuery.startDate}T00:00:00.000Z`),
      });
    }

    if (filterQuery.endDate) {
      const nextDay = new Date(`${filterQuery.endDate}T00:00:00.000Z`);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      query.andWhere('hackathon.startAt < :nextDay', {
        nextDay,
      });
    }

    if (filterQuery.phase) {
      query
        .innerJoin('hackathon.phases', 'phase')
        .andWhere('phase.phaseName = :phase', {
          phase: filterQuery.phase,
        })
        .andWhere('phase.startAt <= :now', { now })
        .andWhere('phase.endAt > :now', { now });
    }

    const sortField: Record<HackathonSortField, string> = {
      [HackathonSortField.CREATED_AT]: 'hackathon.createdAt',
      [HackathonSortField.START_AT]: 'hackathon.startAt',
      [HackathonSortField.TITLE]: 'hackathon.title',
    };

    const selectedField = filterQuery.sortBy ?? HackathonSortField.START_AT;
    const sortColumn = sortField[selectedField];
    const selectedOrder = filterQuery.sortOrder ?? SortOrder.ASC;
    const sortDirection = selectedOrder === SortOrder.DESC ? 'DESC' : 'ASC';
    query
      .orderBy(sortColumn, sortDirection)
      .addOrderBy('hackathon.id', 'ASC')
      .skip((pageNumber - 1) * pageLimit)
      .take(pageLimit);

    const [data, total] = await query.getManyAndCount();
    return {
      data,
      total,
      page: pageNumber,
      limit: pageLimit,
    };
  }

  async findOne(hackathonId: number) {
    const hackathon = await this.hackathonRepository.findOne({
      where: { id: hackathonId },
      relations: { phases: true, settings: true },
    });
    if (!hackathon) {
      throw new NotFoundException('Hackathon not found');
    }
    return hackathon;
  }

  async findMine(userId: number, filterQuery: HackathonFiltersDto) {
    if (!filterQuery.role) {
      throw new BadRequestException('The role query parameter is required');
    }
    const query = this.hackathonRepository
      .createQueryBuilder('hackathon')
      .innerJoin('hackathon.hackathonUsers', 'membership');
    query.where('membership.user_id = :userId', {
      userId,
    });
    query.andWhere('membership.hackRoleName = :role', {
      role: filterQuery.role,
    });
    const pageNumber = filterQuery.page ?? 1;
    const pageLimit = filterQuery.limit ?? 12;
    query
      .orderBy('hackathon.startAt', 'ASC')
      .addOrderBy('hackathon.id', 'ASC')
      .skip((pageNumber - 1) * pageLimit)
      .take(pageLimit);

    const [data, total] = await query.getManyAndCount();
    return {
      data,
      total,
      page: pageNumber,
      limit: pageLimit,
    };
  }

  async findDetails(hackathonId: number, userId: number) {
    const hackathon = await this.findOne(hackathonId);

    const canEdit = await this.canEditHackathon(hackathonId, userId);

    return {
      ...hackathon,
      canEdit,
    };
  }

  private validateTeamSizeLimits(
    minTeamMembers: number,
    maxTeamMembers: number,
  ): void {
    if (minTeamMembers < 1 || minTeamMembers > maxTeamMembers) {
      throw new BadRequestException(
        'Minimum team size must be at least 1 and cannot exceed the maximum team size',
      );
    }
  }

  async create(dto: CreateHackathonDto, userId: number) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    if (
      !Number.isFinite(startAt.getTime()) ||
      !Number.isFinite(endAt.getTime()) ||
      startAt >= endAt
    ) {
      throw new BadRequestException(
        'Hackathon start date must be before its end date',
      );
    }
    validatePhaseSchedule(dto.phases, startAt, endAt);
    return this.dataSource.transaction(async (manager) => {
      const hackathon = manager.create(Hackathon, {
        title: dto.title,
        description: dto.description ?? null,
        organizationName: dto.organizationName,
        startAt: startAt,
        endAt: endAt,
      });
      const savedHackathon = await manager.save(hackathon);
      const hackathonSettings = manager.create(HackathonSettings, {
        ...dto.settings,
        hackathon: savedHackathon,
      });
      this.validateTeamSizeLimits(
        hackathonSettings.minTeamMembers,
        hackathonSettings.maxTeamMembers,
      );
      await manager.save(hackathonSettings);
      const hackathonUser = manager.create(HackathonUser, {
        user: { id: userId },
        hackathon: savedHackathon,
        hackRoleName: HackRoleName.ORGANIZER,
      });
      await manager.save(hackathonUser);
      const phases = dto.phases.map((phase) =>
        manager.create(HackathonPhase, {
          phaseName: phase.phaseName,
          description: phase.description ?? null,
          startAt: new Date(phase.startAt),
          endAt: new Date(phase.endAt),
          hackathon: savedHackathon,
        }),
      );
      await manager.save(HackathonPhase, phases);

      return manager.findOneOrFail(Hackathon, {
        where: { id: savedHackathon.id },
        relations: { phases: true, settings: true },
      });
    });
  }

  replace(hackathonId: number, dto: CreateHackathonDto, userId: number) {
    const defaults = new HackathonSettings();
    return this.update(
      hackathonId,
      {
        ...dto,
        description: dto.description ?? null,
        phases: dto.phases.map((phase) => ({
          ...phase,
          description: phase.description ?? null,
        })),
        settings: {
          minTeamMembers:
            dto.settings?.minTeamMembers ?? defaults.minTeamMembers,
          maxTeamMembers:
            dto.settings?.maxTeamMembers ?? defaults.maxTeamMembers,
          filesLimit: dto.settings?.filesLimit ?? defaults.filesLimit,
          fileMaxSize: dto.settings?.fileMaxSize ?? defaults.fileMaxSize,
        },
      },
      userId,
    );
  }

  async update(hackathonId: number, dto: UpdateHackathonDto, userId: number) {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException(
        'At least one field must be provided for an update',
      );
    }

    if (dto.phases !== undefined) {
      const names = dto.phases.map((phase) => phase.phaseName);

      if (new Set(names).size !== names.length) {
        throw new BadRequestException('Duplicate phase names are not allowed');
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const hackathon = await manager
        .getRepository(Hackathon)
        .createQueryBuilder('hackathon')
        .leftJoinAndSelect('hackathon.phases', 'phase')
        .leftJoinAndSelect('hackathon.settings', 'settings')
        .where('hackathon.id = :hackathonId', { hackathonId })
        .orderBy('phase.startAt', 'ASC')
        .setLock('pessimistic_write', undefined, ['hackathon'])
        .getOne();

      if (!hackathon) {
        throw new NotFoundException('Hackathon not found');
      }

      const canEdit = await this.canEditHackathon(hackathonId, userId, manager);

      if (!canEdit) {
        throw new ForbiddenException('Forbidden');
      }

      if (dto.settings !== undefined) {
        const settings = hackathon.settings;

        if (!settings) {
          throw new NotFoundException('Hackathon settings not found');
        }

        const minTeamMembers =
          dto.settings.minTeamMembers ?? settings.minTeamMembers;

        const maxTeamMembers =
          dto.settings.maxTeamMembers ?? settings.maxTeamMembers;

        this.validateTeamSizeLimits(minTeamMembers, maxTeamMembers);

        if (maxTeamMembers < settings.maxTeamMembers) {
          const teams = await manager.getRepository(Team).find({
            where: {
              hackathon: { id: hackathonId },
            },
            relations: {
              members: true,
            },
          });

          const oversizedTeam = teams.find(
            (team) => team.members.length > maxTeamMembers,
          );

          if (oversizedTeam) {
            throw new ConflictException(
              `Cannot reduce the maximum team size to ${maxTeamMembers}: team "${oversizedTeam.name}" already has ${oversizedTeam.members.length} members`,
            );
          }
        }

        settings.minTeamMembers = minTeamMembers;
        settings.maxTeamMembers = maxTeamMembers;
        settings.filesLimit = dto.settings.filesLimit ?? settings.filesLimit;
        settings.fileMaxSize = dto.settings.fileMaxSize ?? settings.fileMaxSize;

        await manager.save(HackathonSettings, settings);
      }

      const startAt =
        dto.startAt !== undefined ? new Date(dto.startAt) : hackathon.startAt;

      const endAt =
        dto.endAt !== undefined ? new Date(dto.endAt) : hackathon.endAt;

      if (
        !Number.isFinite(startAt.getTime()) ||
        !Number.isFinite(endAt.getTime()) ||
        startAt >= endAt
      ) {
        throw new BadRequestException(
          'Hackathon start date must be before its end date',
        );
      }

      const phasesToValidate = hackathon.phases.map((existingPhase) => {
        const incomingPhase = dto.phases?.find(
          (phase) => phase.phaseName === existingPhase.phaseName,
        );

        return {
          phaseName: existingPhase.phaseName,
          description:
            incomingPhase?.description === undefined
              ? existingPhase.description
              : incomingPhase.description,
          startAt:
            incomingPhase?.startAt ?? existingPhase.startAt.toISOString(),
          endAt: incomingPhase?.endAt ?? existingPhase.endAt.toISOString(),
        };
      });

      validatePhaseSchedule(phasesToValidate, startAt, endAt);

      const now = new Date();

      for (const existingPhase of hackathon.phases) {
        const proposedPhase = phasesToValidate.find(
          (phase) => phase.phaseName === existingPhase.phaseName,
        );

        if (!proposedPhase) {
          continue;
        }

        const proposedStartAt = new Date(proposedPhase.startAt);
        const proposedEndAt = new Date(proposedPhase.endAt);

        const hasStarted = now >= existingPhase.startAt;
        const hasEnded = now >= existingPhase.endAt;

        if (
          hasStarted &&
          proposedStartAt.getTime() !== existingPhase.startAt.getTime()
        ) {
          throw new BadRequestException(
            `Cannot change the start date of ${existingPhase.phaseName} after it starts`,
          );
        }

        if (
          hasEnded &&
          proposedEndAt.getTime() !== existingPhase.endAt.getTime()
        ) {
          throw new BadRequestException(
            `Cannot change the end date of ${existingPhase.phaseName} after it ends`,
          );
        }

        if (hasStarted && !hasEnded && proposedEndAt <= now) {
          throw new BadRequestException(
            `The end date of active phase ${existingPhase.phaseName} must be in the future`,
          );
        }
      }

      hackathon.title = dto.title ?? hackathon.title;
      hackathon.description =
        dto.description === undefined ? hackathon.description : dto.description;
      hackathon.organizationName =
        dto.organizationName ?? hackathon.organizationName;
      hackathon.startAt = startAt;
      hackathon.endAt = endAt;

      await manager.save(Hackathon, hackathon);

      if (dto.phases !== undefined) {
        const updatedPhases: HackathonPhase[] = [];

        for (const incomingPhase of dto.phases) {
          const existingPhase = hackathon.phases.find(
            (phase) => phase.phaseName === incomingPhase.phaseName,
          );

          if (!existingPhase) {
            throw new BadRequestException(
              `Phase ${incomingPhase.phaseName} does not exist`,
            );
          }

          existingPhase.description =
            incomingPhase.description === undefined
              ? existingPhase.description
              : incomingPhase.description;

          existingPhase.startAt = new Date(incomingPhase.startAt);
          existingPhase.endAt = new Date(incomingPhase.endAt);

          updatedPhases.push(existingPhase);
        }

        await manager.save(HackathonPhase, updatedPhases);
      }

      return hackathon;
    });
  }

  async remove(hackathonId: number, userId: number): Promise<void> {
    const pending = await this.dataSource.transaction(async (manager) => {
      const hackathon = await manager.findOne(Hackathon, {
        where: { id: hackathonId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!hackathon) {
        throw new NotFoundException('Hackathon not found');
      }

      const canEdit = await this.canEditHackathon(hackathonId, userId, manager);

      if (!canEdit) {
        throw new ForbiddenException('Forbidden');
      }

      // Files only get SET NULL on delete, so stage the hackathon's and its
      // teams' files for deletion here, then remove their MinIO objects after commit.
      const files = await manager.find(StoredFile, {
        where: [
          { hackathon: { id: hackathonId } },
          { team: { hackathon: { id: hackathonId } } },
        ],
      });

      const pending = await this.storage.stageDelete(files, manager);
      await manager.delete(Hackathon, hackathonId);

      return pending;
    });

    await this.storage.processPendingDeletions(pending);
  }

  async getHackathonCurrentPhase(hackathonId: number) {
    const hackathon = await this.hackathonRepository.findOne({
      where: { id: hackathonId },
      relations: { phases: true },
    });

    if (!hackathon) {
      throw new NotFoundException('Hackathon not found');
    }

    const now = new Date();

    const currentPhase = hackathon.phases.find(
      (phase) => new Date(phase.startAt) <= now && new Date(phase.endAt) > now,
    );
    return currentPhase ?? null;
  }

  async hackathonRegister(userId: number, hackathonId: number) {
    const hackathon = await this.hackathonRepository.findOne({
      where: { id: hackathonId },
      relations: { phases: true },
    });

    if (!hackathon) {
      throw new NotFoundException('Hackathon not found');
    }

    const registrationPhase = hackathon.phases.find(
      (phase) => phase.phaseName === HackathonPhaseName.REGISTRATION,
    );

    const now = new Date();

    if (
      !registrationPhase ||
      new Date(registrationPhase.startAt) > now ||
      new Date(registrationPhase.endAt) <= now
    ) {
      throw new BadRequestException('Registration is not open');
    }

    const hackathonUserExists = await this.hackathonUserRepository.findOne({
      where: {
        user: { id: userId },
        hackathon: { id: hackathonId },
      },
    });

    if (hackathonUserExists) {
      throw new ConflictException(
        'You are already registered to this hackathon',
      );
    }

    const hackathonUser = this.hackathonUserRepository.create({
      user: { id: userId },
      hackathon,
    });

    try {
      return await this.hackathonUserRepository.save(hackathonUser);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driverError = error.driverError as {
          code?: string;
          constraint?: string;
        };

        if (
          driverError.code === '23505' &&
          driverError.constraint === 'UQ_hackathon_users_user_hackathon'
        ) {
          throw new ConflictException(
            'You are already registered to this hackathon',
          );
        }
      }
      throw error;
    }
  }

  async checkDirectoryAccess(hackathonId: number, userId: number) {
    const canManage = await this.canEditHackathon(hackathonId, userId);
    if (!canManage) {
      const membership = await this.getMembership(userId, hackathonId);
      if (membership.role !== HackRoleName.PARTICIPANT) {
        throw new ForbiddenException(
          'Hackathon participant or manager required',
        );
      }
    }
    return canManage;
  }

  async getDirectory(hackathonId: number, userId: number) {
    const hackathon = await this.findOne(hackathonId);
    const canManage = await this.checkDirectoryAccess(hackathonId, userId);
    const now = new Date();
    const phase = hackathon.phases.find(
      (entry) => now >= entry.startAt && now < entry.endAt,
    );
    const registrations = await this.hackathonUserRepository.find({
      where: { hackathon: { id: hackathonId }, user: { deletedAt: IsNull() } },
      relations: { user: { profile: { avatar: true } } },
      order: { user: { username: 'ASC' } },
    });
    const teams = await this.dataSource.manager.find(Team, {
      where: { hackathonId },
      relations: { members: { hackathonUser: true } },
      order: { name: 'ASC', id: 'ASC' },
    });
    const submissions = canManage
      ? await this.dataSource.manager.findBy(TeamSubmission, { hackathonId })
      : [];
    const submittedIds = new Set(
      submissions
        .filter((submission) => submission.isSubmitted)
        .map((submission) => submission.teamId),
    );
    const teamByRegistration = new Map<number, { id: number; name: string }>();
    for (const team of teams) {
      for (const member of team.members) {
        teamByRegistration.set(member.hackathonUser.id, {
          id: team.id,
          name: team.name,
        });
      }
    }
    const people = registrations.map(({ id, user, hackRoleName }) => ({
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.profile?.avatar
        ? `/api/users/${user.id}/public/avatar`
        : null,
      role: hackRoleName,
      team: teamByRegistration.get(id) ?? null,
    }));
    const peopleByRegistration = new Map(
      registrations.map((registration, index) => [
        registration.id,
        people[index],
      ]),
    );

    return {
      canManage,
      phase: phase?.phaseName ?? null,
      people,
      teams: teams.map((team) => {
        const members = [...team.members].sort(
          (a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || a.id - b.id,
        );
        const leader = members.length
          ? peopleByRegistration.get(members[0].hackathonUser.id)
          : undefined;
        return {
          id: team.id,
          name: team.name,
          description: team.description,
          memberCount: members.length,
          minMembers: hackathon.settings.minTeamMembers,
          maxMembers: hackathon.settings.maxTeamMembers,
          leaderId: leader?.userId ?? null,
          members: members.flatMap((member) => {
            const person = peopleByRegistration.get(member.hackathonUser.id);
            return person ? [person] : [];
          }),
          isSubmitted: canManage ? submittedIds.has(team.id) : null,
        };
      }),
    };
  }

  async hackathonUnregister(
    userId: number,
    hackathonId: number,
    actorUserId?: number,
  ) {
    const chatRoomId = await this.dataSource.transaction(async (manager) => {
      // Serialize participant removal with team creation and join acceptance.
      const hackathon = await manager.findOne(Hackathon, {
        where: { id: hackathonId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!hackathon) throw new NotFoundException('Hackathon not found');

      if (
        actorUserId !== undefined &&
        !(await this.canEditHackathon(hackathonId, actorUserId, manager))
      ) {
        throw new ForbiddenException(
          'Only organizers or admins can remove participants',
        );
      }

      const registrationPhase = await manager.findOneBy(HackathonPhase, {
        hackathon: { id: hackathonId },
        phaseName: HackathonPhaseName.REGISTRATION,
      });
      const now = new Date();
      if (
        !registrationPhase ||
        registrationPhase.startAt > now ||
        registrationPhase.endAt <= now
      ) {
        throw new BadRequestException(
          'The registration period is not currently active',
        );
      }

      const hackathonUser = await manager.findOne(HackathonUser, {
        where: { user: { id: userId }, hackathon: { id: hackathonId } },
      });
      if (!hackathonUser) {
        throw new ConflictException('User is not part of this hackathon');
      }
      if (hackathonUser.hackRoleName !== HackRoleName.PARTICIPANT) {
        throw new ForbiddenException('Only participants can be unregistered');
      }

      const membership = await manager.findOne(TeamMember, {
        where: { hackathonUser: { id: hackathonUser.id } },
        relations: { team: { chatRoom: true } },
      });
      if (membership) {
        await manager.findOne(Team, {
          where: { id: membership.team.id },
          lock: { mode: 'pessimistic_write' },
        });
        // Remove the team chat membership explicitly.
        await manager.delete(ChatMember, {
          user: { id: userId },
          chatRoom: { id: membership.team.chatRoom.id },
        });
      }

      // Team membership and pending join requests cascade with registration.
      await manager.remove(hackathonUser);
      if (membership) {
        const remaining = await manager.count(TeamMember, {
          where: { team: { id: membership.team.id } },
        });
        if (remaining === 0) await manager.delete(Team, membership.team.id);
      }
      return membership?.team.chatRoom.id;
    });

    // After the commit, revoke access for the user's open sockets.
    if (chatRoomId) {
      await this.chatGateway.removeUserFromRoom(userId, chatRoomId);
    }
    return { message: 'Successfully unregistered from the hackathon' };
  }

  async getMembership(userId: number, hackathonId: number) {
    const hackathon = await this.hackathonRepository.findOne({
      where: { id: hackathonId },
    });

    if (!hackathon)
      throw new NotFoundException(
        `Hackathon with ${hackathonId} doesn't exist`,
      );

    const membership = await this.hackathonUserRepository.findOne({
      where: {
        user: { id: userId },
        hackathon: { id: hackathonId },
      },
    });

    return {
      isRegistered: !!membership,
      role: membership?.hackRoleName ?? null,
    };
  }
}
