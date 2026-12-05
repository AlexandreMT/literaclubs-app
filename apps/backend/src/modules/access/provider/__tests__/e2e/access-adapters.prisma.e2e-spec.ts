import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { AccessErrors, AccountRole, Role } from '@literaclubs/access';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { AccessPrisma } from '../../access.prisma';
import { AccountRolePrisma } from '../../account-role.prisma';
import { RolePrisma } from '../../role.prisma';

// Needs Postgres with the catalog synced (any AppModule boot does it). Creates one team role and one assignment
// for a random account id, and deletes only those.
describe('access Prisma adapters (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let roles: RolePrisma;
  let accountRoles: AccountRolePrisma;
  let access: AccessPrisma;
  const accountId = randomUUID();
  const now = new Date();
  const role = Role.create({
    id: randomUUID(),
    key: null,
    name: 'E2E curadoria',
    description: 'Papel criado pelo teste dos adaptadores.',
    permissions: ['catalog.review', 'catalog.edit'],
    version: 1,
    updatedBy: null,
    createdAt: now,
    updatedAt: now,
  });

  const revised = (version: number): Role =>
    Role.create({
      ...role.props,
      permissions: ['catalog.review'],
      version,
    });

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [RolePrisma, AccountRolePrisma, AccessPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    roles = moduleRef.get(RolePrisma);
    accountRoles = moduleRef.get(AccountRolePrisma);
    access = moduleRef.get(AccessPrisma);

    expect((await roles.create(role)).isOk).toBe(true);
    const assignment = AccountRole.create({
      id: randomUUID(),
      accountId,
      roleId: role.id,
      assignedAt: now,
      assignedBy: null,
    });
    expect((await accountRoles.createUnlessHeld(assignment)).instance).toBe(
      true,
    );
  });

  afterAll(async () => {
    await prisma.client.role.deleteMany({ where: { id: role.id } });
    await moduleRef.close();
  });

  test('a stored role reads back as the entity, the record and the team entry', async () => {
    expect((await roles.findByRef(role.id)).instance?.permissions).toEqual([
      'catalog.review',
      'catalog.edit',
    ]);
    expect((await roles.findRecordByRef(role.id)).instance).toMatchObject({
      id: role.id,
      key: null,
      isSystem: false,
      holderIds: [accountId],
    });
    expect((await accountRoles.rolesOf(accountId)).instance).toEqual([
      expect.objectContaining({
        role: { ref: role.id, id: role.id, key: null, name: role.name },
      }),
    ]);
    expect((await access.platformPermissionsOf(accountId)).instance).toEqual([
      'catalog.review',
      'catalog.edit',
    ]);
  });

  const assignmentOf = (holderId: string): AccountRole =>
    AccountRole.create({
      id: randomUUID(),
      accountId: holderId,
      roleId: role.id,
      assignedAt: now,
      assignedBy: null,
    });

  const holdersOf = (holderId: string): Promise<number> =>
    prisma.client.accountRole.count({
      where: { accountId: holderId, roleId: role.id },
    });

  test('a second assignment of the same role is skipped, not a failure, and the transaction goes on', async () => {
    await prisma.runInTransaction(async (tx) => {
      const stored = await accountRoles.createUnlessHeld(
        assignmentOf(accountId),
        tx,
      );
      expect(stored.isOk).toBe(true);
      expect(stored.instance).toBe(false);
      // A unique violation would have aborted the transaction; the skip leaves it usable.
      expect((await accountRoles.findAll(tx)).isOk).toBe(true);
    });
    expect(await holdersOf(accountId)).toBe(1);
  });

  test('two assigns of the same role at once store one row and neither fails', async () => {
    const racer = randomUUID();
    const results = await Promise.all(
      [1, 2].map(() =>
        prisma.runInTransaction((tx) =>
          accountRoles.createUnlessHeld(assignmentOf(racer), tx),
        ),
      ),
    );
    expect(results.map((result) => result.errors)).toEqual([
      undefined,
      undefined,
    ]);
    // Exactly one of them stored the row.
    expect(results.filter((result) => result.instance === true)).toHaveLength(
      1,
    );
    expect(await holdersOf(racer)).toBe(1);
  });

  test('update writes only at the expected version and replaces the permissions', async () => {
    expect((await roles.update(revised(2), 7)).errors).toEqual([
      AccessErrors.ROLE_VERSION_CONFLICT,
    ]);
    expect((await roles.update(revised(2), 1)).isOk).toBe(true);
    expect((await roles.findByRef(role.id)).instance).toMatchObject({
      version: 2,
      permissions: ['catalog.review'],
    });
  });

  test('lockRole holds the role row until the transaction ends', async () => {
    const tryLockElsewhere = () =>
      prisma.client.$queryRaw<
        { id: string }[]
      >`SELECT id FROM role WHERE id = ${role.id} FOR UPDATE NOWAIT`;

    await prisma.runInTransaction(async (tx) => {
      expect((await accountRoles.lockRole(role.id, tx)).isOk).toBe(true);
      await expect(tryLockElsewhere()).rejects.toThrow();
    });
    await expect(tryLockElsewhere()).resolves.toHaveLength(1);
  });

  test('a soft-deleted role disappears from every read and cannot be written again', async () => {
    const current = (await roles.findByRef(role.id)).instance!;
    const deleted = current.softDelete(randomUUID(), new Date()).instance;
    expect((await roles.update(deleted, current.version)).isOk).toBe(true);

    expect((await roles.findByRef(role.id)).instance).toBeNull();
    expect((await roles.findRecordByRef(role.id)).instance).toBeNull();
    expect(
      (await roles.findActive()).instance.map((active) => active.id),
    ).not.toContain(role.id);
    expect(
      (await roles.list()).instance.map((record) => record.id),
    ).not.toContain(role.id);
    expect((await accountRoles.rolesOf(accountId)).instance).toEqual([]);
    expect(
      (await accountRoles.findAll()).instance.map((entry) => entry.roleId),
    ).not.toContain(role.id);
    expect((await access.platformPermissionsOf(accountId)).instance).toEqual(
      [],
    );
    expect((await roles.update(revised(9), deleted.version)).errors).toEqual([
      AccessErrors.ROLE_NOT_FOUND,
    ]);
  });
});
