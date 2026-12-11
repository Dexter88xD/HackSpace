import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class UpdateUserDto {
  @ValidateIf((dto: UpdateUserDto) => dto.username !== undefined)
  @Transform(trimLower)
  @IsString()
  @IsNotEmpty()
  @Matches(/^[^@]+$/, {
    message: 'Username cannot contain @',
  })
  username?: string;

  @ValidateIf((dto: UpdateUserDto) => dto.fullName !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  fullName?: string;
}
