import { Request } from 'express';
import { AuthenticatedUser } from '@literaclubs/shared';

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}
