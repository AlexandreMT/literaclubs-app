import { Injectable } from '@nestjs/common';
import { AccessQuery } from '@literaclubs/access';
import {
  ClubPermission,
  isClubPermission,
  isPlatformPermission,
  PlatformPermission,
  Result,
  sortByCatalog,
} from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';

/** What a person may do, read from the database on every call (never cached, never in the token). */
@Injectable()
export class AccessPrisma implements AccessQuery {
  constructor(private readonly prisma: PrismaService) {}

  async platformPermissionsOf(
    accountId: string,
  ): Promise<Result<PlatformPermission[]>> {
    return Result.tryAsync(async () => {
      const links = await this.prisma.client.rolePermission.findMany({
        where: {
          role: { deletedAt: null, accounts: { some: { accountId } } },
        },
        select: { permissionKey: true },
        distinct: ['permissionKey'],
      });
      return sortByCatalog(
        links.map((link) => link.permissionKey).filter(isPlatformPermission),
      );
    });
  }

  async clubModeratorDefaults(): Promise<Result<ClubPermission[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.clubModeratorDefault.findMany({
        where: { enabled: true },
        select: { permissionKey: true },
      });
      return sortByCatalog(
        rows.map((row) => row.permissionKey).filter(isClubPermission),
      );
    });
  }
}
