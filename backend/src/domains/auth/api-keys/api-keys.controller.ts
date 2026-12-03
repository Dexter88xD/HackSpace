import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
import { ApiKeysService } from './api-keys.service';

class ApiKeyMetadata {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;
}

class IssuedApiKey extends ApiKeyMetadata {
  @ApiProperty({ description: 'Full API key. Returned only when issued.' })
  apiKey!: string;
}

@ApiTags('API keys')
@ApiCookieAuth('accessToken')
@ApiUnauthorizedResponse({ description: 'A signed-in session is required' })
@UseGuards(JwtAuthGuard)
@Controller('users/me/api-keys')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List your active API key metadata' })
  @ApiOkResponse({ type: [ApiKeyMetadata] })
  list(@Req() req: AuthenticatedRequest): Promise<ApiKeyMetadata[]> {
    return this.keys.list(req.user.userId);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Issue an API key and return its credential once' })
  @ApiCreatedResponse({ type: IssuedApiKey })
  @ApiConflictResponse({ description: 'The caller already has an active key' })
  issue(@Req() req: AuthenticatedRequest): Promise<IssuedApiKey> {
    return this.keys.issue(req.user.userId);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke one of your API keys' })
  @ApiNoContentResponse({ description: 'Key revoked or already revoked' })
  @ApiNotFoundResponse({ description: 'The caller does not own this key' })
  revoke(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<void> {
    return this.keys.revoke(req.user.userId, id);
  }
}
