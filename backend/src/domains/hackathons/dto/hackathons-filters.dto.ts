import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  Matches,
} from 'class-validator';
import { HackathonPhaseName } from '../entities/hackathon-phase.entity';
import { HackRoleName } from '../entities/hackathon-user.entity';

export enum HackathonSortField {
  START_AT = 'startAt',
  TITLE = 'title',
  CREATED_AT = 'createdAt',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class HackathonFiltersDto {
  @IsOptional()
  @IsString()
  search?: string;

  /** Inclusive lower boundary in YYYY-MM-DD format (UTC). */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must use the YYYY-MM-DD format',
  })
  @IsDateString({ strict: true })
  startDate?: string;

  /** Inclusive upper boundary in YYYY-MM-DD format (UTC). */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate must use the YYYY-MM-DD format',
  })
  @IsDateString({ strict: true })
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsEnum(HackathonPhaseName)
  phase?: HackathonPhaseName;

  @IsOptional()
  @IsEnum(HackathonSortField)
  sortBy?: HackathonSortField;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder;

  @IsOptional()
  @IsEnum(HackRoleName)
  role?: HackRoleName;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  upcomingOnly?: boolean;
}
