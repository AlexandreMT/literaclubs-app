import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { AuthModule } from '../auth/auth.module';
import { AccessChangePrisma } from './provider/access-change.prisma';
import { AccessPrisma } from './provider/access.prisma';
import { AccountRolePrisma } from './provider/account-role.prisma';
import { ClubModeratorDefaultPrisma } from './provider/club-moderator-default.prisma';
import { PermissionCatalogSync } from './provider/permission-catalog-sync.prisma';
import { RolePrisma } from './provider/role.prisma';

@Module({
  imports: [DbModule, AuthModule],
  providers: [
    RolePrisma,
    AccountRolePrisma,
    AccessChangePrisma,
    ClubModeratorDefaultPrisma,
    AccessPrisma,
    PermissionCatalogSync,
  ],
  exports: [AccessPrisma],
})
export class AccessModule {}
