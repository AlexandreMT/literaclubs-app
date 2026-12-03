import { Result, Text } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';

export const ROLE_NAME_MIN_LENGTH = 2;
export const ROLE_NAME_MAX_LENGTH = 60;

export class RoleName extends Text {
  protected static override readonly TOO_SHORT: string = AccessErrors.ROLE_NAME_TOO_SHORT;
  protected static override readonly TOO_LONG: string = AccessErrors.ROLE_NAME_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = ROLE_NAME_MIN_LENGTH;
  protected static override readonly DEFAULT_MAX_LENGTH: number = ROLE_NAME_MAX_LENGTH;

  public static override tryCreate(value: string): Result<RoleName> {
    return super.tryCreate(value) as Result<RoleName>;
  }
}
