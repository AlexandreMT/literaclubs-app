import { ApiProperty } from '@nestjs/swagger';
import {
  PLATFORM_PERMISSIONS,
  type PlatformPermission,
} from '@literaclubs/shared';

export class MyAccessResponse {
  @ApiProperty({
    description:
      'The platform permissions the account holds now: the union of its roles, in catalog order',
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['reports.review', 'content.hide'],
  })
  platform!: PlatformPermission[];
}
