import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { IsNull } from 'typeorm';
import { isEmail, isStrongPassword } from 'class-validator';
import dataSource from './data-source';
import { User } from '../domains/users/entities/user.entity';
import { UserProfile } from '../domains/users/entities/user-profile.entity';
import { RoleName, UserRole } from '../domains/users/entities/user-role.entity';

async function main(): Promise<void> {
  await dataSource.initialize();

  try {
    await dataSource.transaction(async (manager) => {
      const role = await manager.findOne(UserRole, {
        where: { roleName: RoleName.ROLE_ADMIN },
        lock: { mode: 'pessimistic_write' },
      });

      if (!role) {
        throw new Error('Administrator role not found');
      }

      const existingAdmin = await manager.exists(User, {
        where: {
          role: { roleName: RoleName.ROLE_ADMIN },
          deletedAt: IsNull(),
        },
      });

      if (existingAdmin) {
        console.log('Administrator already exists');
        return;
      }

      const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const password = process.env.ADMIN_PASSWORD;

      if (!email || !isEmail(email)) {
        throw new Error('Invalid ADMIN_EMAIL');
      }

      if (
        !password ||
        !isStrongPassword(password) ||
        Buffer.byteLength(password, 'utf8') > 72
      ) {
        throw new Error('Invalid ADMIN_PASSWORD');
      }

      const conflicts = await manager.find(User, {
        where: [{ email }, { username: 'admin' }],
      });

      if (conflicts.some((user) => user.deletedAt !== null)) {
        throw new Error(
          'Administrator email or username belongs to a deleted account. Manual recovery is required.',
        );
      }

      if (conflicts.length > 0) {
        throw new Error('Administrator email or username already taken');
      }

      const user = await manager.save(
        User,
        manager.create(User, {
          username: 'admin',
          fullName: 'Administrator',
          email,
          emailVerified: true,
          passwordHash: await bcrypt.hash(password, 12),
          role,
        }),
      );

      await manager.save(UserProfile, manager.create(UserProfile, { user }));
    });
  } finally {
    await dataSource.destroy();
  }
}

void main().catch((error: unknown) => {
  console.error('Administrator setup failed:', error);
  process.exitCode = 1;
});
