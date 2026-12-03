import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
import { ApiKeysService } from './api-keys.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keys: ApiKeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const credential = request.headers['x-api-key'];
    const userId =
      typeof credential === 'string'
        ? await this.keys.authenticate(credential)
        : null;

    if (userId === null) {
      throw new UnauthorizedException('Missing or invalid API key');
    }

    request.user = { userId };
    return true;
  }
}
