import 'dotenv/config';
import { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AccessErrors, AssignRoles } from '@literaclubs/access';
import { Result } from '@literaclubs/shared';
import { AppModule } from '../../../app.module';
import { PrismaService } from '../../../db/prisma.service';
import { AccountDirectoryPrisma } from '../../account/provider/account-directory.prisma';
import { AccessChangePrisma } from '../provider/access-change.prisma';
import { AccountRolePrisma } from '../provider/account-role.prisma';
import { RolePrisma } from '../provider/role.prisma';

const SUPER_ADMIN = 'super_admin';

export type GrantSuperAdminOutput = { accountId: string; alreadyHeld: boolean };

/** Gives the account with this e-mail the super_admin role, as the system (no actor). Holding it already is a success. */
export async function grantSuperAdmin(
  app: INestApplicationContext,
  email: string,
): Promise<Result<GrantSuperAdminOutput>> {
  const directory = app.get(AccountDirectoryPrisma, { strict: false });
  const roles = app.get(RolePrisma, { strict: false });
  const assignments = app.get(AccountRolePrisma, { strict: false });
  const changes = app.get(AccessChangePrisma, { strict: false });
  const prisma = app.get(PrismaService, { strict: false });

  const account = await directory.findByEmail(email);
  if (account.isFailure) return Result.fail(account.errors);
  if (!account.instance) return Result.fail(AccessErrors.ACCOUNT_NOT_FOUND);
  const accountId = account.instance.id;

  const held = await assignments.rolesOf(accountId);
  if (held.isFailure) return Result.fail(held.errors);
  if (held.instance.some((assignment) => assignment.role.key === SUPER_ADMIN)) {
    return Result.ok({ accountId, alreadyHeld: true });
  }

  const assigned = await new AssignRoles(
    roles,
    assignments,
    changes,
    directory,
    prisma,
  ).execute({
    accountId,
    roleRefs: [SUPER_ADMIN],
    actorId: null,
    confirmed: true,
    reason: 'grant-super-admin',
    now: new Date(),
  });
  if (assigned.isFailure) return Result.fail(assigned.errors);
  return Result.ok({ accountId, alreadyHeld: false });
}

async function main(): Promise<void> {
  const email = process.argv[2];
  if (!email) {
    console.error('Usage: access:grant-super-admin -- <email>');
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const result = await grantSuperAdmin(app, email);
    if (result.isFailure) {
      console.error(JSON.stringify({ errors: result.errors }));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify(result.instance));
    }
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
