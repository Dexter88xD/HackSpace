import { type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import {
  InjectThrottlerStorage,
  ThrottlerGuard,
  seconds,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { PublicApiGuard, positiveInt } from '../api-keys/public-api.guard';
import { JwtAuthGuard } from './jwt-auth.guard';

const DEFAULT_UNAUTHENTICATED_RATE_LIMIT = 20;
const DEFAULT_WINDOW_SECONDS = 60;

export const UNAUTHENTICATED_THROTTLE_OPTIONS =
  'UNAUTHENTICATED_THROTTLE_OPTIONS';

const JwtPassportGuard = AuthGuard('jwt');

function isSkippedRouteGuard(guard: unknown): boolean {
  if (
    guard === JwtAuthGuard ||
    guard === JwtPassportGuard ||
    guard === PublicApiGuard
  ) {
    return true;
  }

  if (typeof guard === 'function') {
    return (
      guard.prototype instanceof JwtPassportGuard ||
      guard.prototype instanceof PublicApiGuard
    );
  }

  return guard instanceof JwtPassportGuard || guard instanceof PublicApiGuard;
}

export function unauthenticatedThrottleOptionsFromConfig(
  config: ConfigService,
): ThrottlerModuleOptions {
  return unauthenticatedThrottleOptions({
    limit: positiveInt(
      config,
      'UNAUTHENTICATED_RATE_LIMIT',
      DEFAULT_UNAUTHENTICATED_RATE_LIMIT,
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

export function unauthenticatedThrottleOptions({
  limit = DEFAULT_UNAUTHENTICATED_RATE_LIMIT,
  windowMs = seconds(DEFAULT_WINDOW_SECONDS),
} = {}): ThrottlerModuleOptions {
  return {
    throttlers: [
      {
        ttl: windowMs,
        blockDuration: 0,
        limit,
      },
    ],
    // Share one bucket per IP across all unauthenticated endpoints, isolated from PublicApiGuard keys.
    generateKey: (_context, tracker, name) =>
      `unauthenticated:${name}:${tracker}`,
  };
}

/**
 * Global rate-limiting guard applied to unauthenticated HTTP endpoints.
 * Skips non-HTTP contexts, JWT-authenticated routes, and PublicApiGuard routes.
 */
@Injectable()
export class UnauthenticatedRateLimitGuard extends ThrottlerGuard {
  constructor(
    @Inject(UNAUTHENTICATED_THROTTLE_OPTIONS)
    options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
  ) {
    super(options, storage, reflector);
  }

  protected shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return Promise.resolve(true);
    }

    const classGuards =
      this.reflector.get<unknown[]>(GUARDS_METADATA, context.getClass()) ?? [];
    const handlerGuards =
      this.reflector.get<unknown[]>(GUARDS_METADATA, context.getHandler()) ??
      [];

    return Promise.resolve(
      [...classGuards, ...handlerGuards].some(isSkippedRouteGuard),
    );
  }

  protected async getTracker(request: Record<string, any>): Promise<string> {
    return `ip:${await super.getTracker(request)}`;
  }
}
