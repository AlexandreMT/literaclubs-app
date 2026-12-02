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
