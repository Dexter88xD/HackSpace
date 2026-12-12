import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiSecurity,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { HackathonsService } from './hackathons.service';
import { CreateHackathonDto } from './dto/create-hackathon.dto';
import { UpdateHackathonDto } from './dto/update-hackathon.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PublicApiGuard } from '../auth/api-keys/public-api.guard';
import { HackathonFiltersDto } from './dto/hackathons-filters.dto';
import type { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';

@UseGuards(JwtAuthGuard)
@Controller('hackathons')
export class HackathonsController {
  constructor(private readonly hackathonsService: HackathonsService) {}

  @Post()
  create(
    @Body() createHackathonDto: CreateHackathonDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.create(createHackathonDto, req.user.userId);
  }

  @Get()
  findAll(@Query() query: HackathonFiltersDto) {
    return this.hackathonsService.findAll(query);
  }

  @Get('mine')
  findMine(
    @Query() query: HackathonFiltersDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.findMine(req.user.userId, query);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.findDetails(id, req.user.userId);
  }

  @Get(':id/current-phase')
  getHackathonCurrentPhase(@Param('id', ParseIntPipe) id: number) {
    return this.hackathonsService.getHackathonCurrentPhase(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateHackathonDto: UpdateHackathonDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.update(
      id,
      updateHackathonDto,
      req.user.userId,
    );
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    return this.hackathonsService.remove(id, req.user.userId);
  }

  // Hackathon Registration
  @Post(':id/register')
  async hackathonRegister(
    @Param('id', ParseIntPipe) hackathonId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    const registration = await this.hackathonsService.hackathonRegister(
      req.user.userId,
      hackathonId,
    );
    return {
      message: 'Successfully registered for the hackathon',
      data: {
        hackathonId,
        userId: req.user.userId,
        role: registration.hackRoleName,
      },
    };
  }

  @Delete(':id/unregister')
  hackathonUnregister(
    @Param('id', ParseIntPipe) hackathonId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.hackathonUnregister(
      req.user.userId,
      hackathonId,
    );
  }

  @Get(':id/directory')
  getDirectory(
    @Param('id', ParseIntPipe) hackathonId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.getDirectory(hackathonId, req.user.userId);
  }

  @Delete(':id/participants/:userId')
  removeParticipant(
    @Param('id', ParseIntPipe) hackathonId: number,
    @Param('userId', ParseIntPipe) participantId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.hackathonUnregister(
      participantId,
      hackathonId,
      req.user.userId,
    );
  }

  @Get(':id/membership')
  async getMembership(
    @Param('id', ParseIntPipe) hackathonId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return await this.hackathonsService.getMembership(
      req.user.userId,
      hackathonId,
    );
  }
}

@ApiTags('Public hackathons')
@ApiSecurity('publicApiKey')
@ApiUnauthorizedResponse({ description: 'Missing or invalid API key' })
@ApiTooManyRequestsResponse({
  description: 'Shared per-minute limit reached',
  headers: {
    'Retry-After': {
      description: 'Seconds until a request can be retried',
      schema: { type: 'integer', minimum: 0 },
    },
  },
})
@UseGuards(PublicApiGuard)
@Controller('public/v1/hackathons')
export class PublicHackathonsController {
  constructor(private readonly hackathonsService: HackathonsService) {}

  @Get()
  @ApiOperation({ summary: 'List hackathons' })
  findAll(@Query() query: HackathonFiltersDto) {
    return this.hackathonsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Read a hackathon' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.hackathonsService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a hackathon as the key owner' })
  create(@Body() dto: CreateHackathonDto, @Req() req: AuthenticatedRequest) {
    return this.hackathonsService.create(dto, req.user.userId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Replace a hackathon as its organizer or an admin' })
  @ApiForbiddenResponse({ description: 'Organizer or platform admin required' })
  replace(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateHackathonDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.hackathonsService.replace(id, dto, req.user.userId);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a hackathon as its organizer or an admin' })
  @ApiNoContentResponse({ description: 'Hackathon deleted' })
  @ApiForbiddenResponse({ description: 'Organizer or platform admin required' })
  @ApiNotFoundResponse({ description: 'Hackathon not found' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    return this.hackathonsService.remove(id, req.user.userId);
  }
}
