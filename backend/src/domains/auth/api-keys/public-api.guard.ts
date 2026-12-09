import {
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  seconds,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';
import type { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
import { ApiKeysService } from './api-keys.service';

type PublicApiRequest = Request & { user?: AuthenticatedRequest['user'] };

const DEFAULT_UNAUTHENTICATED_LIMIT = 20;
const DEFAULT_AUTHENTICATED_LIMIT = 60;
const DEFAULT_WINDOW_SECONDS = 60;

export function positiveInt(
  config: ConfigService,
  name: string,
  fallback: number,
): number {
  const raw = config.get<string | number>(name);
  const value = raw === undefined || raw === '' ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function publicApiThrottleOptionsFromConfig(
  config: ConfigService,
): ThrottlerModuleOptions {
  return publicApiThrottleOptions({
    unauthenticatedLimit: positiveInt(
      config,
      'PUBLIC_API_RATE_LIMIT_UNAUTHENTICATED',
      DEFAULT_UNAUTHENTICATED_LIMIT,
    ),
    authenticatedLimit: positiveInt(
      config,
      'PUBLIC_API_RATE_LIMIT_AUTHENTICATED',
      DEFAULT_AUTHENTICATED_LIMIT,
    ),
    windowMs: seconds(
      positiveInt(
        config,
        'PUBLIC_API_RATE_LIMIT_WINDOW_SECONDS',
        DEFAULT_WINDOW_SECONDS,
      ),
    ),
  });
}

export function publicApiThrottleOptions({
  unauthenticatedLimit = DEFAULT_UNAUTHENTICATED_LIMIT,
  authenticatedLimit = DEFAULT_AUTHENTICATED_LIMIT,
  windowMs = seconds(DEFAULT_WINDOW_SECONDS),
} = {}): ThrottlerModuleOptions {
  return {
    throttlers: [
      {
        ttl: windowMs,
        blockDuration: 0,
        limit: (context) =>
          context.switchToHttp().getRequest<PublicApiRequest>().user
            ? authenticatedLimit
            : unauthenticatedLimit,
      },
    ],
    // A controller-wide bucket is shared by every HTTP method and route.
    generateKey: (context, tracker, name) =>
      `${context.getClass().name}:${name}:${tracker}`,
  };
}

@Injectable()
export class PublicApiGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly keys: ApiKeysService,
  ) {
    super(options, storage, reflector);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PublicApiRequest>();
    const credential = request.headers['x-api-key'];
    const userId =
      typeof credential === 'string'
        ? await this.keys.authenticate(credential)
        : null;
    // Only a verified key can select an account's budget.
    request.user = userId === null ? undefined : { userId };

    // Charge the IP budget before returning 401 so failed attempts count too.
    const allowed = await super.canActivate(context);
    if (userId === null) {
      throw new UnauthorizedException(
        'Missing or invalid API key or deleted user.',
      );
    }

    return allowed;
  }

  protected async getTracker(request: PublicApiRequest): Promise<string> {
    // A rotated key or a new address still shares the same user's quota.
    if (request.user) return `user:${request.user.userId}`;
    return `ip:${await super.getTracker(request)}`;
  }
}
