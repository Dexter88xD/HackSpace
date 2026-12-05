import { IsEnum } from 'class-validator';
import { RoleName } from '../../users/entities/user.entity';

export class UpdateUserRoleDto {
  @IsEnum(RoleName)
  role!: RoleName;
}
