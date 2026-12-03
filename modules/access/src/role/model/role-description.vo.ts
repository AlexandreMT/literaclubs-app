import { Result, Text } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';

export const ROLE_DESCRIPTION_MAX_LENGTH = 280;

export class RoleDescription extends Text {
  protected static override readonly TOO_SHORT: string = AccessErrors.ROLE_DESCRIPTION_TOO_SHORT;
  protected static override readonly TOO_LONG: string = AccessErrors.ROLE_DESCRIPTION_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 1;
  protected static override readonly DEFAULT_MAX_LENGTH: number = ROLE_DESCRIPTION_MAX_LENGTH;

  public static override tryCreate(value: string): Result<RoleDescription> {
    return super.tryCreate(value) as Result<RoleDescription>;
  }
}
