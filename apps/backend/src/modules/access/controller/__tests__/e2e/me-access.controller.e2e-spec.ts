import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { isPlatformPermission, sortByCatalog } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  cleanupAccess,
  createE2eApp,
  createTestAccount,
  grantRoleByKey,
  TestAccount,
} from '../mock/access-e2e.mock';

// Needs Postgres and JWT_SECRET, as the app does. Creates its own accounts and deletes only them.
describe('MeAccessController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let plain: TestAccount;
  let moderatorKeys: string[];

  const meAccess = (token: string) =>
    request(app.getHttpServer())
      .get('/api/v1/me/access')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

  beforeAll(async () => {
    app = await createE2eApp();
    prisma = app.get(PrismaService);
    plain = await createTestAccount(app, 'me-access-plain');
    // The moderator role may have been edited (UI, other suites): read what it holds now.
    const links = await prisma.client.rolePermission.findMany({
      where: { role: { key: 'moderator', deletedAt: null } },
      select: { permissionKey: true },
    });
    moderatorKeys = sortByCatalog(
      links.map((link) => link.permissionKey).filter(isPlatformPermission),
    );
  });

  afterAll(async () => {
    if (plain) await cleanupAccess(prisma, { accountIds: [plain.id] });
    await app.close();
  });

  test('without a token answers 401', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/me/access')
      .expect(401);
    expect(res.body).toMatchObject({
      statusCode: 401,
      path: '/api/v1/me/access',
    });
  });

  test('a plain account has no platform permission', async () =>
    expect((await meAccess(plain.token)).body).toEqual({ platform: [] }));

  test('a removed role stops counting on the very next request', async () => {
    expect(moderatorKeys.length).toBeGreaterThan(0);
    await grantRoleByKey(prisma, plain.id, 'moderator');
    const granted = (await meAccess(plain.token)).body.platform;
    expect(granted).toHaveLength(moderatorKeys.length);
    expect(granted).toEqual(moderatorKeys);
    await prisma.client.accountRole.deleteMany({
      where: { accountId: plain.id },
    });
    expect((await meAccess(plain.token)).body.platform).toEqual([]);
  });
});
