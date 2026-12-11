import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SkillsService } from './skills.service';
import { AddSkillDto } from './dto/add-skill.dto';
import { RemoveSkillsDto } from './dto/remove-skills.dto';
import {
  ProfileIdParamsDto,
  SkillNameQueryDto,
} from './dto/skill-validation.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';

@UseGuards(JwtAuthGuard)
@Controller('skills')
export class SkillsController {
  constructor(private readonly skillsService: SkillsService) {}

  @Get()
  findAll(@Query() query: SkillNameQueryDto) {
    return this.skillsService.findAll(query);
  }

  @Post()
  add(@Body() dto: AddSkillDto, @Req() req: AuthenticatedRequest) {
    return this.skillsService.add(dto, req.user.userId);
  }

  @Get('profiles/:profileId')
  findByProfile(@Param() params: ProfileIdParamsDto) {
    return this.skillsService.findByProfile(params.profileId);
  }

  @Delete('profiles/:profileId')
  @HttpCode(204)
  removeFromProfile(
    @Param() params: ProfileIdParamsDto,
    @Body() dto: RemoveSkillsDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.skillsService.removeFromProfile(
      params.profileId,
      dto.skillIds,
      req.user.userId,
    );
  }
}
