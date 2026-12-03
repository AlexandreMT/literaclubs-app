import { INestApplication } from '@nestjs/common';
import { App } from 'supertest/types';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  cleanupAccess,
  createE2eApp,
  createTestAccount,
  TestAccount,
} from '../../../controller/__tests__/mock/access-e2e.mock';
import { grantSuperAdmin } from '../../grant-super-admin.command';

// Needs Postgres and JWT_SECRET, as the app does. Creates its own account and deletes only what it created.
describe('grantSuperAdmin (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let account: TestAccount;

  const lastChangeFor = (accountId: string) =>
    prisma.client.accessChange.findFirstOrThrow({
      where: { targetId: accountId },
      orderBy: { createdAt: 'desc' },
    });

  beforeAll(async () => {
    app = await createE2eApp();
    prisma = app.get(PrismaService);
    account = await createTestAccount(app, 'grant-super-admin');
  });

  afterAll(async () => {
    if (account) await cleanupAccess(prisma, { accountIds: [account.id] });
    await app.close();
  });

  test('an unknown e-mail fails with ACCOUNT_NOT_FOUND', async () =>
    expect(
      (await grantSuperAdmin(app, 'ninguem.e2e@exemplo.com')).errors,
    ).toContain('ACCOUNT_NOT_FOUND'));

  test('grants super_admin as the system and is idempotent', async () => {
    const first = await grantSuperAdmin(app, account.email);
    expect(first.instance).toEqual({
      accountId: account.id,
      alreadyHeld: false,
    });
    expect(await lastChangeFor(account.id)).toMatchObject({
      action: 'role.assigned',
      actorId: null,
    });
    const held = await prisma.client.accountRole.count({
      where: { accountId: account.id },
    });
    expect(held).toBe(1);

    const second = await grantSuperAdmin(app, account.email);
    expect(second.instance.alreadyHeld).toBe(true);
    expect(
      await prisma.client.accountRole.count({
        where: { accountId: account.id },
      }),
    ).toBe(1);
  });
});
