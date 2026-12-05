import { ApiProperty } from '@nestjs/swagger';

export class UserResponse {
  @ApiProperty({
    example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 'Ana Souza' })
  name!: string;

  @ApiProperty({ example: 'ana.souza@exemplo.com', format: 'email' })
  email!: string;

  @ApiProperty({
    example: 'https://exemplo.com/avatars/ana.png',
    required: false,
  })
  avatarUrl?: string;
}

export class AuthenticatedUserResponse {
  @ApiProperty({
    example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 'Ana Souza' })
  name!: string;

  @ApiProperty({ example: 'ana.souza@exemplo.com', format: 'email' })
  email!: string;
}

export class SignInResponse {
  @ApiProperty({
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
  })
  accessToken!: string;

  @ApiProperty({ type: AuthenticatedUserResponse })
  user!: AuthenticatedUserResponse;
}

export class ConfirmEmailChangeResponse {
  @ApiProperty({
    example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
    format: 'uuid',
  })
  userId!: string;
}

export class SessionTokenResponse {
  @ApiProperty({
    example:
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
    description:
      'A new access token with the current name and e-mail and the same expiry as the one sent',
  })
  accessToken!: string;
}
