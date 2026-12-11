import { IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { IsSkillName, NormalizeSkillName } from './skill-validation.dto';

export class AddSkillDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  id?: number | null;

  @ValidateIf((_dto: AddSkillDto, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  profileId?: number;

  @ValidateIf(
    (dto: AddSkillDto, value: unknown) => dto.id == null || value !== undefined,
  )
  @NormalizeSkillName()
  @IsSkillName()
  name?: string;
}
