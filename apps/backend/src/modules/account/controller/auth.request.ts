import { ApiProperty } from '@nestjs/swagger';

export class SignUpBody {
  @ApiProperty({ example: 'Ana Souza' })
  name!: string;

  @ApiProperty({ example: 'ana.souza@exemplo.com', format: 'email' })
  email!: string;

  @ApiProperty({ example: '#Senha123', format: 'password' })
  password!: string;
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
