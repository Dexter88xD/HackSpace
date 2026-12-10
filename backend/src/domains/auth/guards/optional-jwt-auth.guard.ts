import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Lets guests through with no user instead of answering 401.
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest(_err: unknown, user: any): any {
    return user || null;
  }
}
