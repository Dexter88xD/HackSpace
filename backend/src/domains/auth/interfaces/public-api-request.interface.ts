import type { Request } from 'express';
import type { AuthenticatedRequest } from './authenticated-request.interface';

export type PublicApiRequest = Request & {
  user?: AuthenticatedRequest['user'];
};
