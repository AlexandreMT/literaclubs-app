import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { AccountModule } from '../account/account.module';
import { AccessController } from './controller/access.controller';
import { MeAccessController } from './controller/me-access.controller';
import { PermissionGuard } from './guard/permission.guard';
import { AccessChangePrisma } from './provider/access-change.prisma';
import { AccessPrisma } from './provider/access.prisma';
import { AccountRolePrisma } from './provider/account-role.prisma';
import { ClubModeratorDefaultPrisma } from './provider/club-moderator-default.prisma';
import { PermissionCatalogSync } from './provider/permission-catalog-sync.prisma';
import { RolePrisma } from './provider/role.prisma';

@Module({
  imports: [DbModule, AccountModule],
  controllers: [AccessController, MeAccessController],
  providers: [
    RolePrisma,
    AccountRolePrisma,
    AccessChangePrisma,
    ClubModeratorDefaultPrisma,
    AccessPrisma,
    PermissionCatalogSync,
    PermissionGuard,
  ],
  exports: [AccessPrisma, PermissionGuard],
})
export class AccessModule {}
