import { Injectable } from '@nestjs/common';
import {
  ClubModeratorDefaultRepository,
  ClubModeratorDefaults,
} from '@literaclubs/access';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type DefaultRow = { permissionKey: string; enabled: boolean };

/** The stored flags over the catalog's, so a key the sync has not written yet still has a value. */
function toDomain(rows: readonly DefaultRow[]): Result<ClubModeratorDefaults> {
  return ClubModeratorDefaults.fromCatalog().with(
    Object.fromEntries(rows.map((row) => [row.permissionKey, row.enabled])),
  );
}

@Injectable()
export class ClubModeratorDefaultPrisma implements ClubModeratorDefaultRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async load(tx?: TransactionContext): Promise<Result<ClubModeratorDefaults>> {
    return Result.tryAsync(async () =>
      toDomain(await this.clientOf(tx).clubModeratorDefault.findMany()),
    );
  }

  async save(
    defaults: ClubModeratorDefaults,
    actorId: string | null,
    now: Date,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client = this.clientOf(tx);
    return Result.tryAsync(async () => {
      for (const { permission, enabled } of defaults.entries()) {
        await client.clubModeratorDefault.upsert({
          where: { permissionKey: permission },
          create: {
            permissionKey: permission,
            enabled,
            updatedAt: now,
            updatedBy: actorId,
          },
          update: { enabled, updatedAt: now, updatedBy: actorId },
        });
      }
    });
  }
}
