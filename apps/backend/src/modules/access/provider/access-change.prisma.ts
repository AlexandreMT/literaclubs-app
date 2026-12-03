import { Injectable } from '@nestjs/common';
import { AccessChange, AccessChangeRepository } from '@literaclubs/access';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

/** Appends one entry; the log only ever grows. */
export async function appendAccessChange(
  client: Prisma.TransactionClient,
  change: AccessChange,
): Promise<void> {
  await client.accessChange.create({
    data: {
      id: change.id,
      actorId: change.actorId,
      action: change.action,
      targetId: change.targetId,
      changes: change.changes as Prisma.InputJsonObject,
      reason: change.reason,
      createdAt: change.createdAt,
    },
  });
}

@Injectable()
export class AccessChangePrisma implements AccessChangeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async append(
    change: AccessChange,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client =
      (tx as PrismaTransactionContext | undefined)?.client ??
      this.prisma.client;
    return Result.tryAsync(() => appendAccessChange(client, change));
  }
}
