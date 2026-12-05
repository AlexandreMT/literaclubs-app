import { Text } from '@literaclubs/shared';

export const ProfileBioErrors = { BIO_TOO_SHORT: 'BIO_TOO_SHORT', BIO_TOO_LONG: 'BIO_TOO_LONG' } as const;

export class ProfileBio extends Text {
  protected static override readonly TOO_SHORT: string = ProfileBioErrors.BIO_TOO_SHORT;
  protected static override readonly TOO_LONG: string = ProfileBioErrors.BIO_TOO_LONG;
  protected static override readonly DEFAULT_MAX_LENGTH = 300;
}
