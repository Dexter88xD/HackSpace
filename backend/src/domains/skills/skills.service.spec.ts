import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { SkillsService } from './skills.service';
import { Skill } from './entities/skill.entity';
import { UserProfile } from '../users/entities/user-profile.entity';
import { User } from '../users/entities/user.entity';
import { RoleName } from '../users/entities/user-role.entity';

const makeSkill = (id = 1, name = 'TypeScript'): Skill =>
  ({ id, name, normalizedName: name.toLowerCase() }) as Skill;

describe('SkillsService', () => {
  let service: SkillsService;
  const skills = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    findBy: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const profiles = {
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    existsBy: jest.fn(),
  };
  const users = { findOne: jest.fn() };
  const builder = {
    insert: jest.fn(),
    into: jest.fn(),
    values: jest.fn(),
    orIgnore: jest.fn(),
    execute: jest.fn(),
    delete: jest.fn(),
    from: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
  };

  beforeEach(() => {
    jest.resetAllMocks();
    Object.values(builder).forEach((mock) => mock.mockReturnValue(builder));
    builder.execute.mockResolvedValue({});
    skills.createQueryBuilder.mockReturnValue(builder);
    profiles.findOne.mockResolvedValue({ id: 10 });
    profiles.findOneBy.mockResolvedValue({ id: 10 });
    profiles.existsBy.mockResolvedValue(true);
    users.findOne.mockResolvedValue({
      role: { roleName: RoleName.ROLE_ADMIN },
    });
    skills.findOneBy.mockResolvedValue(makeSkill());
    skills.findBy.mockResolvedValue([makeSkill()]);
    service = new SkillsService(
      skills as unknown as Repository<Skill>,
      profiles as unknown as Repository<UserProfile>,
      users as unknown as Repository<User>,
    );
  });

  it('lists catalog skills in a stable order', async () => {
    skills.find.mockResolvedValue([makeSkill()]);
    await expect(service.findAll()).resolves.toEqual([makeSkill()]);
    expect(skills.find).toHaveBeenCalledWith({
      order: { name: 'ASC', id: 'ASC' },
    });
  });

  it('returns an empty list for an existing profile without skills', async () => {
    skills.find.mockResolvedValue([]);
    await expect(service.findByProfile(10)).resolves.toEqual([]);
    expect(skills.find).toHaveBeenCalledWith({
      where: { profiles: { id: 10 } },
      order: { name: 'ASC', id: 'ASC' },
    });
  });

  it('rejects a missing profile during reads', async () => {
    profiles.findOneBy.mockResolvedValue(null);
    await expect(service.findByProfile(10)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('attaches a skill by ID for its profile owner', async () => {
    await expect(service.add({ profileId: 10, id: 1 }, 7)).resolves.toEqual(
      makeSkill(),
    );
    expect(profiles.findOne).toHaveBeenCalledWith({
      where: { id: 10 },
    });
    expect(profiles.existsBy).toHaveBeenCalledWith({ id: 10, user: { id: 7 } });
    expect(users.findOne).not.toHaveBeenCalled();
    expect(builder.values).toHaveBeenCalledWith({
      profile_id: 10,
      skill_id: 1,
    });
    expect(builder.orIgnore).toHaveBeenCalled();
  });

  it.each([undefined, null])(
    'reuses a matching name when id is %p without a catalog insert',
    async (id) => {
      await expect(
        service.add({ profileId: 10, id, name: ' TypeScript ' }, 7),
      ).resolves.toEqual(makeSkill());
      expect(skills.findOneBy).toHaveBeenCalledWith({
        normalizedName: 'typescript',
      });
      expect(builder.into).not.toHaveBeenCalledWith(Skill);
    },
  );

  it('creates a missing name and tolerates concurrent creation', async () => {
    skills.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeSkill(2, 'Machine Learning'));
    await expect(
      service.add({ profileId: 10, name: ' Machine \n Learning ' }, 7),
    ).resolves.toEqual(makeSkill(2, 'Machine Learning'));
    expect(builder.values).toHaveBeenCalledWith({
      name: 'Machine Learning',
      normalizedName: 'machine learning',
    });
    expect(builder.orIgnore).toHaveBeenCalledTimes(2);
    expect(builder.values).toHaveBeenLastCalledWith({
      profile_id: 10,
      skill_id: 2,
    });
  });

  it('uses the ID even when a different name is supplied', async () => {
    await expect(
      service.add({ profileId: 10, id: 1, name: 'JavaScript' }, 7),
    ).resolves.toEqual(makeSkill());
    expect(skills.findOneBy).toHaveBeenCalledTimes(1);
    expect(skills.findOneBy).toHaveBeenCalledWith({ id: 1 });
    expect(builder.into).not.toHaveBeenCalledWith(Skill);
  });

  it('creates a catalog skill without a profile and skips profile checks and assignment', async () => {
    skills.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeSkill());
    await expect(service.add({ name: 'TypeScript' }, 7)).resolves.toEqual(
      makeSkill(),
    );
    expect(profiles.findOne).not.toHaveBeenCalled();
    expect(profiles.existsBy).not.toHaveBeenCalled();
    expect(users.findOne).not.toHaveBeenCalled();
    expect(builder.into).toHaveBeenCalledWith(Skill);
    expect(builder.into).not.toHaveBeenCalledWith('user_profile_skills');
    expect(builder.execute).toHaveBeenCalledTimes(1);
  });

  it.each([
    { id: 1 },
    { name: 'TypeScript' },
    { id: null, name: 'TypeScript' },
  ])('reuses a catalog skill without a profile: %p', async (dto) => {
    await expect(service.add(dto, 7)).resolves.toEqual(makeSkill());
    expect(profiles.findOne).not.toHaveBeenCalled();
    expect(profiles.existsBy).not.toHaveBeenCalled();
    expect(users.findOne).not.toHaveBeenCalled();
    expect(skills.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('rejects a missing catalog-only skill ID without creating it from the supplied name', async () => {
    skills.findOneBy.mockResolvedValue(null);
    await expect(
      service.add({ id: 999, name: 'Fallback' }, 7),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(profiles.findOne).not.toHaveBeenCalled();
    expect(skills.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('rejects a missing skill without inserting assignments', async () => {
    skills.findOneBy.mockResolvedValue(null);
    await expect(
      service.add({ profileId: 10, id: 99, name: 'Fallback' }, 7),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(skills.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('rejects a missing profile during mutation', async () => {
    profiles.findOne.mockResolvedValue(null);
    await expect(
      service.add({ profileId: 10, id: 1 }, 7),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(skills.findOneBy).not.toHaveBeenCalled();
  });

  it('allows admins to manage another profile', async () => {
    profiles.existsBy.mockResolvedValue(false);
    await expect(service.add({ profileId: 10, id: 1 }, 7)).resolves.toEqual(
      makeSkill(),
    );
    expect(users.findOne).toHaveBeenCalledWith({
      where: { id: 7 },
      relations: { role: true },
    });
  });

  it.each([null, { role: { roleName: RoleName.ROLE_USER } }])(
    'rejects nonowners without admin status: %p',
    async (user) => {
      profiles.existsBy.mockResolvedValue(false);
      users.findOne.mockResolvedValue(user);
      await expect(
        service.add({ profileId: 10, id: 1 }, 7),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(builder.execute).not.toHaveBeenCalled();
    },
  );

  it('detaches a deduplicated batch without deleting catalog skills', async () => {
    await expect(
      service.removeFromProfile(10, [1, 1], 7),
    ).resolves.toBeUndefined();
    expect(builder.andWhere).toHaveBeenCalledWith('skill_id IN (:...ids)', {
      ids: [1],
    });
    expect(skills.delete).not.toHaveBeenCalled();
  });

  it('allows removing an existing skill that is already detached', async () => {
    builder.execute.mockResolvedValue({ affected: 0 });
    await expect(
      service.removeFromProfile(10, [1], 7),
    ).resolves.toBeUndefined();
  });

  it('rejects removal of missing catalog skills', async () => {
    skills.findBy.mockResolvedValue([]);
    await expect(service.removeFromProfile(10, [1], 7)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(builder.execute).not.toHaveBeenCalled();
  });

  it('rejects unauthorized removal', async () => {
    profiles.existsBy.mockResolvedValue(false);
    users.findOne.mockResolvedValue(null);
    await expect(service.removeFromProfile(10, [1], 7)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('propagates unrelated database failures', async () => {
    const error = new Error('Database unavailable');
    builder.execute.mockRejectedValue(error);
    await expect(service.add({ profileId: 10, id: 1 }, 7)).rejects.toBe(error);
  });
});
