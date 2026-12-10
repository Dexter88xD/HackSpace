import type { Socket } from 'socket.io';
import type { JwtPayload } from '../../auth/interfaces/jwt-payload.interface';

export interface AuthenticatedSocketData {
  user?: JwtPayload;
}

export type AuthenticatedSocket = Socket<
  Record<string, never>,
  Record<string, never>,
  Record<string, never>,
  AuthenticatedSocketData
>;
