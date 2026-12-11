import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Lets guests through with no user instead of answering 401.
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(err: unknown, user: any): any {
    // A bad or revoked token means guest; anything else is a real error.
    if (err instanceof Error && !(err instanceof UnauthorizedException))
      throw err;
    return user || null;
  }
}
