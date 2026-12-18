import { ApiProperty } from '@nestjs/swagger';
import { APP_LOCALES } from '@literaclubs/shared';

export class UpdateProfileBody {
  @ApiProperty({
    enum: ['about', 'location'],
    example: 'about',
    description:
      'Which section is saved: about (name and bio) or location (country, city and languages)',
  })
  section!: 'about' | 'location';

  @ApiProperty({
    example: 'Helena Duarte',
    required: false,
    description: 'Display name; sent with the about section',
  })
  name?: string;

  @ApiProperty({
    example: 'Leitora de ficção científica e clássicos brasileiros.',
    required: false,
    nullable: true,
    description:
      'Short presentation; sent with the about section. Omitted keeps the current one; null or empty clears it',
  })
  bio?: string | null;

  @ApiProperty({
    example: 'BR',
    required: false,
    nullable: true,
    description:
      'ISO 3166-1 alpha-2 country code; sent with the location section. Omitted keeps the current one; null or empty clears it',
  })
  countryCode?: string | null;

  @ApiProperty({
    example: 'Recife',
    required: false,
    nullable: true,
    description:
      'City name; sent with the location section. Omitted keeps the current one; null or empty clears it',
  })
  city?: string | null;

  @ApiProperty({
    type: [String],
    example: ['pt', 'en'],
    required: false,
    description:
      'ISO 639-1 language codes in the order the person chose; sent with the location section. Omitted keeps the current ones; an empty list clears them',
  })
  languages?: string[];
}

export class RequestEmailChangeBody {
  @ApiProperty({
    example: 'helena.duarte@exemplo.com',
    format: 'email',
    description: 'The address the account should move to',
  })
  newEmail!: string;

  @ApiProperty({
    example: '#Senha123',
    format: 'password',
    description: 'The current password, as proof it is the owner asking',
  })
  currentPassword!: string;
}

export class ChangePasswordBody {
  @ApiProperty({
    example: '#Senha123',
    format: 'password',
    description: 'The current password',
  })
  currentPassword!: string;

  @ApiProperty({
    example: '#NovaSenha456',
    format: 'password',
    description:
      'The new password; it must be strong and differ from the current one',
  })
  newPassword!: string;
}

export class ChangeLocaleBody {
  @ApiProperty({
    enum: APP_LOCALES,
    example: 'en',
    description: 'Preferred interface and e-mail locale for the account',
  })
  locale!: string;
}
