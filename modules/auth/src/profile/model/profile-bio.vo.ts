import { Text } from '@literaclubs/shared';

export class ProfileBio extends Text {
  protected static override readonly TOO_SHORT: string = 'BIO_TOO_SHORT';
  protected static override readonly TOO_LONG: string = 'BIO_TOO_LONG';
  protected static override readonly DEFAULT_MAX_LENGTH = 300;
}
