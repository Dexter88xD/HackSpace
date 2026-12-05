import { RoleName } from '../../users/entities/user.entity';
import { SetMetadata } from '@nestjs/common';

export const Roles = (...roles: RoleName[]) => SetMetadata('roles', roles);
