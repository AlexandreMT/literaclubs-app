import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  ACCESS_CHANGE_REASON_MAX_LENGTH,
  ROLE_DESCRIPTION_MAX_LENGTH,
} from '@literaclubs/access';
import {
  isPlatformPermission,
  permissionDefinitionOf,
  sortByCatalog,
  type PlatformPermission,
} from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  cleanupAccess,
  createE2eApp,
  createTestAccount,
  grantRoleByKey,
  TestAccount,
} from '../mock/access-e2e.mock';

type Method = 'get' | 'post' | 'put' | 'delete';
type RoleState = {
  id: string;
  name: string;
  description: string;
  version: number;
  updatedAt: Date;
  updatedBy: string | null;
  permissions: PlatformPermission[];
};
type RoleDraft = {
  name: string;
  description: string;
  permissions: unknown;
  expectedVersion: unknown;
  confirmed?: unknown;
};
type ErrorBody = { message: string[]; details?: unknown[] };
type RoleDetailBody = {
  ref: string;
  version: number;
  updatedBy: { id: string; name: string | null } | null;
};
type DefaultsBody = {
  delegable: { permission: string; enabled: boolean }[];
  ownerOnly: string[];
};

const UUID = '00000000-0000-4000-8000-000000000000';
const PERSONAL = 'account.view_personal' satisfies PlatformPermission;

// Every route of the controller, as the brief lists them.
const ROUTES: readonly [Method, string][] = [
  ['get', '/access/permissions'],
  ['get', '/access/roles'],
  ['get', '/access/roles/moderator'],
  ['post', '/access/roles'],
  ['post', '/access/roles/moderator/preview'],
  ['put', '/access/roles/moderator'],
  ['delete', `/access/roles/${UUID}`],
  ['get', '/access/people'],
  ['get', '/access/accounts/lookup?email=a@b.com'],
  ['post', `/access/accounts/${UUID}/roles`],
  ['delete', `/access/accounts/${UUID}/roles/moderator`],
  ['get', '/access/club-moderator-defaults'],
  ['put', '/access/club-moderator-defaults'],
];

// Needs Postgres and JWT_SECRET, as the app does. Creates its own accounts and roles and deletes only them;
// what it changes in shared rows (super_admin holders, club defaults, the moderator role) is put back.
describe('AccessController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let plain: TestAccount;
  let moderatorAccount: TestAccount;
  let superA: TestAccount;
  let superB: TestAccount;
  let target: TestAccount;
  let member: TestAccount;
  const createdRoleIds: string[] = [];

  let moderator: RoleState;
  let opsAdmin: RoleState;
  let savedDefaults: {
    permissionKey: string;
    enabled: boolean;
    updatedAt: Date;
    updatedBy: string | null;
  }[];

  const call = (method: Method, path: string, token?: string) => {
    const req = request(app.getHttpServer())[method](`/api/v1${path}`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };
  const get = (path: string, as: TestAccount) => call('get', path, as.token);
  const post = (path: string, as: TestAccount, body?: object) =>
    call('post', path, as.token).send(body);
  const put = (path: string, as: TestAccount, body?: object) =>
    call('put', path, as.token).send(body);
  const del = (path: string, as: TestAccount, body?: object) =>
    call('delete', path, as.token).send(body);
  const meAccess = async (as: TestAccount): Promise<PlatformPermission[]> =>
    (
      (await get('/me/access', as).expect(200)).body as {
        platform: PlatformPermission[];
      }
    ).platform;
  const messageOf = (body: unknown): string[] => (body as ErrorBody).message;

  const moderatorDraft = (): RoleDraft => ({
    name: moderator.name,
    description: moderator.description,
    permissions: moderator.permissions,
    expectedVersion: moderator.version,
    confirmed: true,
  });
  // Adds the personal-data key, or takes it out when the role already has it: either way it needs confirmation.
  const moderatorDraftWithPersonalData = (): RoleDraft => ({
    ...moderatorDraft(),
    permissions: moderator.permissions.includes(PERSONAL)
      ? moderator.permissions.filter((key) => key !== PERSONAL)
      : [...moderator.permissions, PERSONAL],
  });

  const readRole = async (
    key: 'moderator' | 'ops_admin',
  ): Promise<RoleState> => {
    const role = await prisma.client.role.findFirstOrThrow({
      where: { key, deletedAt: null },
      include: { permissions: { select: { permissionKey: true } } },
    });
    return {
      id: role.id,
      name: role.name,
      description: role.description,
      version: role.version,
      updatedAt: role.updatedAt,
      updatedBy: role.updatedBy,
      permissions: sortByCatalog(
        role.permissions
          .map((link) => link.permissionKey)
          .filter(isPlatformPermission),
      ),
    };
  };

  const createTeamRole = async (name: string): Promise<string> => {
    const ref = String(
      (
        await post('/access/roles', superA, {
          name,
          description: 'Papel de teste.',
        }).expect(201)
      ).body.ref,
    );
    createdRoleIds.push(ref);
    return ref;
  };

  const superAdminRoleId = async (): Promise<string> =>
    (
      await prisma.client.role.findFirstOrThrow({
        where: { key: 'super_admin', deletedAt: null },
        select: { id: true },
      })
    ).id;

  beforeAll(async () => {
    app = await createE2eApp();
    prisma = app.get(PrismaService);
    plain = await createTestAccount(app, 'access-plain');
    moderatorAccount = await createTestAccount(app, 'access-moderator');
    superA = await createTestAccount(app, 'access-super-a');
    superB = await createTestAccount(app, 'access-super-b');
    target = await createTestAccount(app, 'access-target');
    member = await createTestAccount(app, 'access-member');
    await grantRoleByKey(prisma, moderatorAccount.id, 'moderator');
    await grantRoleByKey(prisma, member.id, 'moderator');
    await grantRoleByKey(prisma, superA.id, 'super_admin');
    await grantRoleByKey(prisma, superB.id, 'super_admin');
    // The system roles may have been edited (UI, other suites): read what they hold now (R6).
    moderator = await readRole('moderator');
    opsAdmin = await readRole('ops_admin');
    savedDefaults = await prisma.client.clubModeratorDefault.findMany();
  });

  afterAll(async () => {
    // Only a broken test would have changed the moderator role; put it back as it was read.
    const now = await readRole('moderator');
    if (now.version !== moderator.version) {
      await prisma.client.rolePermission.deleteMany({
        where: { roleId: moderator.id },
      });
      await prisma.client.rolePermission.createMany({
        data: moderator.permissions.map((permissionKey) => ({
          roleId: moderator.id,
          permissionKey,
        })),
      });
      await prisma.client.role.update({
        where: { id: moderator.id },
        data: {
          name: moderator.name,
          description: moderator.description,
          version: moderator.version,
          updatedAt: moderator.updatedAt,
          updatedBy: moderator.updatedBy,
        },
      });
    }
    for (const row of savedDefaults ?? []) {
      await prisma.client.clubModeratorDefault.update({
        where: { permissionKey: row.permissionKey },
        data: {
          enabled: row.enabled,
          updatedAt: row.updatedAt,
          updatedBy: row.updatedBy,
        },
      });
    }
    const accountIds = [plain, moderatorAccount, superA, superB, target, member]
      .filter((account): account is TestAccount => account !== undefined)
      .map((account) => account.id);
    await cleanupAccess(prisma, { accountIds, roleIds: createdRoleIds });
    await app.close();
  });

  test.each(ROUTES)(
    '%s %s answers 401 without a token and 403 FORBIDDEN without roles.manage',
    async (method, path) => {
      await call(method, path).expect(401);
      for (const token of [plain.token, moderatorAccount.token]) {
        const res = await call(method, path, token).expect(403);
        expect(res.body).toMatchObject({
          message: ['FORBIDDEN'],
          details: [{ permission: 'roles.manage' }],
        });
      }
    },
  );

  test('the catalog lists every permission with its scope, area, flag and category', async () => {
    const body = (await get('/access/permissions', superA).expect(200))
      .body as {
      key: string;
      scope: string;
    }[];
    expect(body).toHaveLength(27);
    expect(body[0]).toEqual({
      key: 'reports.review',
      scope: 'platform',
      area: 'moderation',
      flag: null,
      category: null,
      moderatorDefault: null,
    });
    expect(body.find((entry) => entry.key === 'club.delete')).toMatchObject({
      scope: 'club',
      category: 'owner_only',
    });
  });

  test('roles are listed and read by ref', async () => {
    const roles = (await get('/access/roles', superA).expect(200))
      .body as RoleDetailBody[];
    expect(roles.slice(0, 4).map((role) => role.ref)).toEqual([
      'super_admin',
      'moderator',
      'ops_admin',
      'user',
    ]);
    const role = (await get('/access/roles/moderator', superA).expect(200))
      .body as RoleDetailBody & {
      permissions: string[];
    };
    expect(role).toMatchObject({
      ref: 'moderator',
      version: moderator.version,
    });
    expect(role.permissions).toEqual(moderator.permissions);
    expect(
      messageOf((await get(`/access/roles/${UUID}`, superA).expect(404)).body),
    ).toContain('ROLE_NOT_FOUND');
  });

  test('roles.manage is refused on a role that is not super_admin', async () =>
    expect(
      messageOf(
        (
          await put('/access/roles/moderator', superA, {
            ...moderatorDraft(),
            permissions: [...moderator.permissions, 'roles.manage'],
          }).expect(400)
        ).body,
      ),
    ).toContain('CRITICAL_PERMISSION_SUPER_ADMIN_ONLY'));

  test('the preview measures a draft without storing it', async () => {
    const preview = (
      await post(
        '/access/roles/moderator/preview',
        superA,
        moderatorDraftWithPersonalData(),
      ).expect(200)
    ).body as {
      role: { ref: string };
      version: number;
      confirmation: { required: boolean };
    };
    expect(preview).toMatchObject({
      role: { ref: 'moderator' },
      version: moderator.version,
      confirmation: { required: true },
    });
    expect((await readRole('moderator')).version).toBe(moderator.version);
  });

  test('a team role: confirmation, version and conflict', async () => {
    const ref = await createTeamRole('E2E papel');
    const draft = {
      name: 'E2E papel',
      description: 'Teste.',
      permissions: [PERSONAL],
      expectedVersion: 1,
    };
    expect(
      messageOf(
        (await put(`/access/roles/${ref}`, superA, draft).expect(400)).body,
      ),
    ).toContain('CONFIRMATION_REQUIRED');
    expect(
      (
        await put(`/access/roles/${ref}`, superA, {
          ...draft,
          confirmed: true,
        }).expect(200)
      ).body.version,
    ).toBe(2);
    const conflict = await put(`/access/roles/${ref}`, superB, {
      ...draft,
      confirmed: true,
    }).expect(409);
    expect(messageOf(conflict.body)).toEqual(['ROLE_VERSION_CONFLICT']);
    expect((conflict.body as ErrorBody).details?.[0]).toMatchObject({
      ref,
      version: 2,
      updatedBy: { id: superA.id },
    });
    const preview = await post(
      `/access/roles/${ref}/preview`,
      superB,
      draft,
    ).expect(409);
    expect((preview.body as ErrorBody).details?.[0]).toMatchObject({
      version: 2,
    });
  });

  test('two applies on the same version: one wins, one conflicts', async () => {
    const ref = await createTeamRole('E2E corrida');
    const v1 = {
      name: 'E2E corrida',
      description: 'Teste.',
      permissions: ['reports.review'],
      expectedVersion: 1,
      confirmed: true,
    };
    const statuses = (
      await Promise.all([
        put(`/access/roles/${ref}`, superA, v1),
        put(`/access/roles/${ref}`, superB, v1),
      ])
    )
      .map((res) => res.status)
      .sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
  });

  test('assign and remove ask for confirmation when personal data moves', async () => {
    const sensitive = opsAdmin.permissions.filter(
      (key) => permissionDefinitionOf(key).flag === 'sensitive',
    ).length;
    expect(sensitive).toBeGreaterThan(0);
    const path = `/access/accounts/${target.id}/roles`;
    expect(
      messageOf(
        (await post(path, superA, { roleRefs: ['ops_admin'] }).expect(400))
          .body,
      ),
    ).toContain('CONFIRMATION_REQUIRED');
    expect(
      messageOf(
        (
          await post(path, superA, {
            roleRefs: ['ops_admin'],
            confirmed: 'true',
          }).expect(400)
        ).body,
      ),
    ).toContain('CONFIRMATION_REQUIRED');
    const assigned = (
      await post(path, superA, {
        roleRefs: ['ops_admin'],
        confirmed: true,
        reason: 'E2E motivo',
      }).expect(200)
    ).body as {
      accountId: string;
      permissionCount: number;
      sensitivePermissionCount: number;
    };
    expect(assigned).toMatchObject({
      accountId: target.id,
      permissionCount: opsAdmin.permissions.length,
      sensitivePermissionCount: sensitive,
    });
    expect(
      messageOf((await del(`${path}/ops_admin`, superA, {}).expect(400)).body),
    ).toContain('CONFIRMATION_REQUIRED');
    await del(`${path}/ops_admin`, superA).expect(400);
    const removed = (
      await del(`${path}/ops_admin`, superA, { confirmed: true }).expect(200)
    ).body as {
      lostPermissions: string[];
      opensPanel: boolean;
    };
    expect(removed.opensPanel).toBe(false);
    expect(removed.lostPermissions).toEqual(opsAdmin.permissions);
    expect(
      messageOf(
        (
          await del(`${path}/ops_admin`, superA, { confirmed: true }).expect(
            404,
          )
        ).body,
      ),
    ).toContain('ASSIGNMENT_NOT_FOUND');
    expect(
      messageOf(
        (
          await post(`/access/accounts/${UUID}/roles`, superA, {
            roleRefs: ['ops_admin'],
          }).expect(404)
        ).body,
      ),
    ).toContain('ACCOUNT_NOT_FOUND');
  });

  test('a deleted team role stops granting and every role route answers 404', async () => {
    // Review focus 4.
    const ref = await createTeamRole('E2E apagado');
    const draft = {
      name: 'E2E apagado',
      description: 'Teste.',
      permissions: [PERSONAL],
      expectedVersion: 1,
      confirmed: true,
    };
    await put(`/access/roles/${ref}`, superA, draft).expect(200);
    await post(`/access/accounts/${target.id}/roles`, superA, {
      roleRefs: [ref],
      confirmed: true,
    }).expect(200);
    expect(await meAccess(target)).toContain(PERSONAL);

    await del(`/access/roles/${ref}`, superA, {}).expect(400);
    const deleted = (
      await del(`/access/roles/${ref}`, superA, { confirmed: true }).expect(200)
    ).body as {
      affected: { accountId: string; losses: string[] }[];
    };
    expect(deleted.affected).toEqual([
      { accountId: target.id, losses: [PERSONAL] },
    ]);
    expect(await meAccess(target)).not.toContain(PERSONAL);

    const notFound = [
      get(`/access/roles/${ref}`, superA),
      post(`/access/roles/${ref}/preview`, superA, {
        ...draft,
        expectedVersion: 3,
      }),
      put(`/access/roles/${ref}`, superA, { ...draft, expectedVersion: 3 }),
      del(`/access/roles/${ref}`, superA, { confirmed: true }),
      post(`/access/accounts/${target.id}/roles`, superA, {
        roleRefs: [ref],
        confirmed: true,
      }),
      del(`/access/accounts/${target.id}/roles/${ref}`, superA, {
        confirmed: true,
      }),
    ];
    for (const pending of notFound) {
      expect(messageOf((await pending.expect(404)).body)).toContain(
        'ROLE_NOT_FOUND',
      );
    }
  });

  test('system roles are not deletable; nobody removes their own super admin', async () => {
    expect(
      messageOf(
        (
          await del('/access/roles/moderator', superA, {
            confirmed: true,
          }).expect(409)
        ).body,
      ),
    ).toContain('SYSTEM_ROLE_NOT_DELETABLE');
    expect(
      messageOf(
        (
          await del(`/access/accounts/${superA.id}/roles/super_admin`, superA, {
            confirmed: true,
          }).expect(409)
        ).body,
      ),
    ).toContain('CANNOT_REMOVE_OWN_SUPER_ADMIN');
  });

  test('two super admins removing each other never leave zero', async () => {
    // Review focus 1: the other holders step aside so superA and superB are the only two.
    const roleId = await superAdminRoleId();
    const others = await prisma.client.accountRole.findMany({
      where: { roleId, accountId: { notIn: [superA.id, superB.id] } },
    });
    await prisma.client.accountRole.deleteMany({
      where: { id: { in: others.map((row) => row.id) } },
    });
    try {
      const [a, b] = await Promise.all([
        del(`/access/accounts/${superB.id}/roles/super_admin`, superA, {
          confirmed: true,
        }),
        del(`/access/accounts/${superA.id}/roles/super_admin`, superB, {
          confirmed: true,
        }),
      ]);
      const statuses = [a.status, b.status];
      expect(statuses.filter((status) => status === 200)).toHaveLength(1);
      expect([403, 409]).toContain(statuses.find((status) => status !== 200));
      expect(await prisma.client.accountRole.count({ where: { roleId } })).toBe(
        1,
      );
    } finally {
      // R4: superA and superB are super admins again, and the other holders come back as they were.
      await prisma.client.accountRole.deleteMany({
        where: { roleId, accountId: { in: [superA.id, superB.id] } },
      });
      await grantRoleByKey(prisma, superA.id, 'super_admin');
      await grantRoleByKey(prisma, superB.id, 'super_admin');
      await prisma.client.accountRole.createMany({ data: others });
    }
  });

  // Review focus 3: malformed bodies answer 400 with a code, never 500 nor a TypeError text.
  const MALFORMED: readonly [Method, string, string, () => unknown][] = [
    [
      'put',
      '/access/roles/moderator',
      'PERMISSION_UNKNOWN',
      () => ({ ...moderatorDraft(), permissions: 'reports.review' }),
    ],
    [
      'put',
      '/access/roles/moderator',
      'PERMISSION_UNKNOWN',
      () => ({ ...moderatorDraft(), permissions: [1] }),
    ],
    [
      'put',
      '/access/roles/moderator',
      'ROLE_VERSION_INVALID',
      () => ({
        ...moderatorDraft(),
        expectedVersion: String(moderator.version),
      }),
    ],
    [
      'put',
      '/access/roles/moderator',
      'CONFIRMATION_REQUIRED',
      () => ({ ...moderatorDraftWithPersonalData(), confirmed: 'true' }),
    ],
    ['put', '/access/roles/moderator', 'ROLE_VERSION_INVALID', () => undefined],
    [
      'put',
      '/access/roles/moderator',
      'ROLE_NAME_TOO_SHORT',
      () => ({ expectedVersion: moderator.version }),
    ],
    [
      'post',
      '/access/roles/moderator/preview',
      'ROLE_VERSION_INVALID',
      () => undefined,
    ],
    [
      'post',
      '/access/roles/moderator/preview',
      'PERMISSION_UNKNOWN',
      () => ({ ...moderatorDraft(), permissions: { 0: 'reports.review' } }),
    ],
    [
      'post',
      `/access/accounts/${UUID}/roles`,
      'ROLES_REQUIRED',
      () => ({ roleRefs: 'moderator', confirmed: true }),
    ],
    [
      'post',
      `/access/accounts/${UUID}/roles`,
      'ROLES_REQUIRED',
      () => ({ roleRefs: [1], confirmed: true }),
    ],
    [
      'post',
      `/access/accounts/${UUID}/roles`,
      'ROLES_REQUIRED',
      () => undefined,
    ],
    [
      'put',
      '/access/club-moderator-defaults',
      'CLUB_MODERATOR_DEFAULT_INVALID',
      () => ({ enabled: null }),
    ],
    [
      'put',
      '/access/club-moderator-defaults',
      'CLUB_MODERATOR_DEFAULT_INVALID',
      () => ({ enabled: { 'club.members.invite': 'yes' } }),
    ],
    [
      'put',
      '/access/club-moderator-defaults',
      'CLUB_MODERATOR_DEFAULT_INVALID',
      () => undefined,
    ],
    ['post', '/access/roles', 'ROLE_NAME_TOO_SHORT', () => undefined],
    ['post', '/access/roles', 'ROLE_NAME_TOO_SHORT', () => []],
    [
      'post',
      '/access/roles',
      'ROLE_NAME_TOO_SHORT',
      () => ({ name: 42, description: 'Teste.' }),
    ],
    [
      'post',
      '/access/roles',
      'ROLE_DESCRIPTION_TOO_LONG',
      () => ({
        name: 'E2E longo',
        description: 'x'.repeat(ROLE_DESCRIPTION_MAX_LENGTH + 1),
      }),
    ],
  ];
  test.each(MALFORMED)(
    '%s %s with a malformed body answers 400 %s',
    async (method, path, code, body) => {
      const sent = body();
      const req = call(method, path, superA.token);
      const res = await (
        sent === undefined ? req : req.send(sent as object)
      ).expect(400);
      expect(messageOf(res.body)).toContain(code);
      expect(JSON.stringify(res.body)).not.toMatch(/TypeError|Cannot read/);
    },
  );

  test('a too long reason is refused', async () =>
    expect(
      messageOf(
        (
          await post(`/access/accounts/${target.id}/roles`, superA, {
            roleRefs: ['ops_admin'],
            confirmed: true,
            reason: 'x'.repeat(ACCESS_CHANGE_REASON_MAX_LENGTH + 1),
          }).expect(400)
        ).body,
      ),
    ).toContain('ACCESS_CHANGE_REASON_TOO_LONG'));

  test('people search and account look-up', async () => {
    const team = (
      await get(
        `/access/people?search=${encodeURIComponent(member.email)}`,
        superA,
      ).expect(200)
    ).body as { account: { id: string }; roles: { role: { ref: string } }[] }[];
    expect(team.map((entry) => entry.account.id)).toEqual([member.id]);
    expect(team[0].roles.map((entry) => entry.role.ref)).toEqual(['moderator']);
    const lookup = (
      await get(
        `/access/accounts/lookup?email=${encodeURIComponent(member.email.toUpperCase())}`,
        superA,
      ).expect(200)
    ).body as { account: { id: string }; roles: { ref: string }[] };
    expect(lookup.account.id).toBe(member.id);
    expect(lookup.roles.map((role) => role.ref)).toEqual(['moderator']);
    expect(
      messageOf(
        (
          await get(
            '/access/accounts/lookup?email=ninguem@exemplo.com',
            superA,
          ).expect(404)
        ).body,
      ),
    ).toContain('ACCOUNT_NOT_FOUND');
    expect(
      messageOf(
        (await get('/access/accounts/lookup', superA).expect(404)).body,
      ),
    ).toContain('ACCOUNT_NOT_FOUND');
  });

  test('club defaults: 8 delegable and 3 owner-only; owner-only refused', async () => {
    const body = (
      await get('/access/club-moderator-defaults', superA).expect(200)
    ).body as DefaultsBody;
    expect([body.delegable.length, body.ownerOnly.length]).toEqual([8, 3]);
    expect(
      messageOf(
        (
          await put('/access/club-moderator-defaults', superA, {
            enabled: { 'club.delete': true },
          }).expect(400)
        ).body,
      ),
    ).toContain('PERMISSION_NOT_DELEGABLE');
  });

  test('club defaults: a saved change is answered and read back (restored afterwards)', async () => {
    // R21.
    const before = (
      await get('/access/club-moderator-defaults', superA).expect(200)
    ).body as DefaultsBody;
    const flipped = before.delegable[0];
    const saved = (
      await put('/access/club-moderator-defaults', superA, {
        enabled: { [flipped.permission]: !flipped.enabled },
        reason: 'E2E padrões',
      }).expect(200)
    ).body as DefaultsBody;
    const expected = before.delegable.map((entry) =>
      entry.permission === flipped.permission
        ? { ...entry, enabled: !entry.enabled }
        : entry,
    );
    expect(saved).toEqual({ delegable: expected, ownerOnly: before.ownerOnly });
    expect(
      (await get('/access/club-moderator-defaults', superA).expect(200)).body,
    ).toEqual(saved);
  });

  test('every change is logged with its author and reason', async () => {
    const changes = await prisma.client.accessChange.findMany({
      where: { actorId: superA.id },
    });
    expect(changes.map((change) => change.action)).toEqual(
      expect.arrayContaining([
        'role.created',
        'role.updated',
        'role.deleted',
        'role.assigned',
        'role.unassigned',
        'club_moderator_default.updated',
      ]),
    );
    expect(
      changes
        .filter((change) => change.reason === 'E2E motivo')
        .map((change) => change.action),
    ).toEqual(['role.assigned']);
    expect(
      changes.some(
        (change) =>
          change.action === 'club_moderator_default.updated' &&
          change.reason === 'E2E padrões',
      ),
    ).toBe(true);
  });
});
