import * as bcrypt from 'bcrypt';
import type { EntityManager } from 'typeorm';
import { User } from '../../domains/users/entities/user.entity';
import { UserProfile } from '../../domains/users/entities/user-profile.entity';
import {
  RoleName,
  UserRole,
} from '../../domains/users/entities/user-role.entity';

const ACCOUNTS = [
  { username: 'demo_organizer', fullName: 'Olivia Morgan' },
  { username: 'demo_judge', fullName: 'James Wilson' },
  { username: 'demo_alice', fullName: 'Alice Bennett' },
  { username: 'demo_bob', fullName: 'Bob Parker' },
  { username: 'demo_charlie', fullName: 'Charlie Taylor' },
];

export async function seedUsers(
  manager: EntityManager,
): Promise<Map<string, User>> {
  const role = await manager.findOneBy(UserRole, {
    roleName: RoleName.ROLE_USER,
  });

  if (!role) {
    throw new Error('User role not found. Run migrations first.');
  }

  const password = process.env.SEED_USER_PASSWORD;

  if (
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'SEED_USER_PASSWORD must be a valid password of at least 12 characters and at most 72 bytes.',
    );
  }

  const users = new Map<string, User>();

  for (const account of ACCOUNTS) {
    const email = `${account.username}@example.test`;

    const matches = await manager.find(User, {
      where: [{ username: account.username }, { email }],
      relations: { role: true },
    });

    if (
      matches.some(
        (user) =>
          user.username !== account.username ||
          user.email !== email ||
          user.role?.roleName !== RoleName.ROLE_USER ||
          user.deletedAt !== null,
      )
    ) {
      throw new Error(`Conflicting demo account: ${account.username}`);
    }

    let user = matches[0];

    if (!user) {
      user = await manager.save(
        User,
        manager.create(User, {
          ...account,
          email,
          passwordHash: await bcrypt.hash(password, 12),
          emailVerified: true,
          role,
        }),
      );

      await manager.save(
        UserProfile,
        manager.create(UserProfile, {
          user,
          bio: `${account.fullName} is a HackSpace community member.`,
          organizationName: 'HackSpace Community',
          major: 'Computer Science',
          avatar: null,
        }),
      );
    }

    users.set(account.username, user);
  }

  return users;
}
