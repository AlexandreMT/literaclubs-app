import { ApiProperty } from '@nestjs/swagger';
import { APP_LOCALES } from '@literaclubs/shared';

export class SignUpBody {
  @ApiProperty({ example: 'Ana Souza' })
  name!: string;

  @ApiProperty({ example: 'ana.souza@exemplo.com', format: 'email' })
  email!: string;

  @ApiProperty({ example: '#Senha123', format: 'password' })
  password!: string;

  @ApiProperty({
    enum: APP_LOCALES,
    example: 'en',
    required: false,
    description:
      'Preferred interface and e-mail locale; falls back to the Accept-Language header when omitted',
  })
  locale?: string;
}

export class SignInBody {
  @ApiProperty({ example: 'ana.souza@exemplo.com', format: 'email' })
  email!: string;

  @ApiProperty({ example: '#Senha123', format: 'password' })
  password!: string;
}

export class ConfirmEmailChangeBody {
  @ApiProperty({
    example: 'k3yQ0m8s2Zr1T6vX9bN4cJ7hLpW5dFgA8uEoI1tYxRs',
    description: 'The token carried by the confirmation link sent by e-mail',
  })
  token!: string;
}
