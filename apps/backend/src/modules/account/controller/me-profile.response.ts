import { ApiProperty } from '@nestjs/swagger';

export class ProfileResponse {
  @ApiProperty({
    example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 'Helena Duarte' })
  name!: string;

  @ApiProperty({ example: 'helena.duarte@exemplo.com', format: 'email' })
  email!: string;

  @ApiProperty({
    example: 'Leitora de ficção científica e clássicos brasileiros.',
    nullable: true,
  })
  bio!: string | null;

  @ApiProperty({
    example: 'BR',
    nullable: true,
    description: 'ISO 3166-1 alpha-2 country code',
  })
  countryCode!: string | null;

  @ApiProperty({ example: 'Recife', nullable: true })
  city!: string | null;

  @ApiProperty({
    type: [String],
    example: ['pt', 'en'],
    description: 'ISO 639-1 language codes in the order the person chose',
  })
  languages!: string[];

  @ApiProperty({
    example: '2026-12-01T14:30:00.000Z',
    format: 'date-time',
    description: 'When the current password was set (UTC)',
  })
  passwordChangedAt!: string;
}
