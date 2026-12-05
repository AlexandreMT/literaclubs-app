import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  CatalogSyncPlanner,
  CLUB_MODERATOR_DEFAULTS_TARGET_ID,
} from '@literaclubs/access';
import { PERMISSION_CATALOG, PLATFORM_PERMISSIONS } from '@literaclubs/shared';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { syncPermissionCatalog } from '../../permission-catalog-sync.prisma';

const REMOVED_KEY = 'genres.manage';
const OBSOLETE_KEY = 'e2e.obsolete';
const OBSOLETE_CLUB_KEY = 'e2e.club_obsolete';
const DELEGABLE_KEY = PERMISSION_CATALOG.find(
  (definition) => definition.category === 'delegable',
)!.key;

// Boots AppModule, so the boot sync runs first. Every test puts back the shared catalog data it changes.
describe('syncPermissionCatalog (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let superAdminId: string;

  const sync = async () => {
    const result = await syncPermissionCatalog(prisma.client);
    expect(result.errors).toBeUndefined();
    return result.instance;
  };

  const superAdminKeys = async (): Promise<string[]> =>
    (
      await prisma.client.rolePermission.findMany({
        where: { roleId: superAdminId },
      })
    ).map((link) => link.permissionKey);

  const lastChangeOf = (targetId: string) =>
    prisma.client.accessChange.findFirst({
      where: { targetId },
      orderBy: { createdAt: 'desc' },
    });

  const holdersOf = async (key: string): Promise<string[]> =>
    (
      await prisma.client.rolePermission.findMany({
        where: { permissionKey: key },
      })
    ).map((link) => link.roleId);

  /** Syncs the key back, then leaves it on exactly the roles that held it before the test. */
  const restoreHolders = async (key: string, holders: readonly string[]) => {
    await sync();
    await prisma.client.rolePermission.deleteMany({
      where: { permissionKey: key, roleId: { notIn: [...holders] } },
    });
    await prisma.client.rolePermission.createMany({
      data: holders.map((roleId) => ({ roleId, permissionKey: key })),
      skipDuplicates: true,
    });
  };

  const insertRawPermission = async (key: string, roleId: string) => {
    await prisma.client.permission.create({
      data: {
        key,
        scope: 'platform',
        area: 'administration',
        flag: null,
        category: null,
      },
    });
    await prisma.client.rolePermission.create({
      data: { roleId, permissionKey: key },
    });
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    superAdminId = (
      await prisma.client.role.findUniqueOrThrow({
        where: { key: 'super_admin' },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  test('after boot there are the catalog keys and the four system roles', async () => {
    expect(await prisma.client.permission.count()).toBe(
      PERMISSION_CATALOG.length,
    );
    expect(PERMISSION_CATALOG).toHaveLength(27);
    const systemRoles = await prisma.client.role.findMany({
      where: { key: { not: null } },
    });
    expect(systemRoles.map((role) => role.key ?? '').sort()).toEqual([
      'moderator',
      'ops_admin',
      'super_admin',
      'user',
    ]);
  });

  test('a second sync right after boot has nothing to do', async () => {
    expect(CatalogSyncPlanner.isEmpty(await sync())).toBe(true);
  });

  test('a key missing from the table comes back and goes to the super admin', async () => {
    const holders = await holdersOf(REMOVED_KEY);
    const versionBefore = (
      await prisma.client.role.findUniqueOrThrow({
        where: { id: superAdminId },
      })
    ).version;
    try {
      await prisma.client.permission.delete({ where: { key: REMOVED_KEY } });

      const plan = await sync();

      expect(plan.insert.map((definition) => definition.key)).toEqual([
        REMOVED_KEY,
      ]);
      expect(plan.grantToSuperAdmin).toEqual([REMOVED_KEY]);
      expect(await superAdminKeys()).toContain(REMOVED_KEY);
      expect(
        (
          await prisma.client.role.findUniqueOrThrow({
            where: { id: superAdminId },
          })
        ).version,
      ).toBe(versionBefore + 1);
      expect(await lastChangeOf(superAdminId)).toMatchObject({
        action: 'catalog.synced',
        actorId: null,
      });
    } finally {
      await restoreHolders(REMOVED_KEY, holders);
    }
  });

  test('a key gone from the code disappears from the table and from the roles', async () => {
    try {
      await insertRawPermission(OBSOLETE_KEY, superAdminId);
      const before = await prisma.client.role.findUniqueOrThrow({
        where: { id: superAdminId },
      });

      expect((await sync()).remove).toEqual([OBSOLETE_KEY]);

      expect(await superAdminKeys()).not.toContain(OBSOLETE_KEY);
      expect(
        await prisma.client.permission.findUnique({
          where: { key: OBSOLETE_KEY },
        }),
      ).toBeNull();
      const after = await prisma.client.role.findUniqueOrThrow({
        where: { id: superAdminId },
      });
      expect(after.version).toBe(before.version + 1);
      const change = await lastChangeOf(superAdminId);
      expect(change).toMatchObject({
        action: 'catalog.synced',
        actorId: null,
        changes: {
          before: { version: before.version },
          after: { version: before.version + 1 },
        },
      });
      expect(JSON.stringify(change?.changes)).toContain(OBSOLETE_KEY);
    } finally {
      await prisma.client.permission.deleteMany({
        where: { key: OBSOLETE_KEY },
      });
    }
  });

  test('a delegable club key gone from the code takes its moderator default with it, and the log says so', async () => {
    try {
      await prisma.client.permission.create({
        data: {
          key: OBSOLETE_CLUB_KEY,
          scope: 'club',
          area: 'club',
          flag: null,
          category: 'delegable',
        },
      });
      await prisma.client.clubModeratorDefault.create({
        data: {
          permissionKey: OBSOLETE_CLUB_KEY,
          enabled: true,
          updatedBy: null,
        },
      });

      expect((await sync()).remove).toEqual([OBSOLETE_CLUB_KEY]);

      expect(
        await prisma.client.clubModeratorDefault.findUnique({
          where: { permissionKey: OBSOLETE_CLUB_KEY },
        }),
      ).toBeNull();
      const change = await lastChangeOf(CLUB_MODERATOR_DEFAULTS_TARGET_ID);
      expect(change).toMatchObject({
        action: 'catalog.synced',
        actorId: null,
        changes: {
          before: { defaults: { [OBSOLETE_CLUB_KEY]: true } },
          after: { defaults: {} },
        },
      });
    } finally {
      await prisma.client.permission.deleteMany({
        where: { key: OBSOLETE_CLUB_KEY },
      });
    }
  });

  test('an edited system role is not reset', async () => {
    const original = await prisma.client.role.findUniqueOrThrow({
      where: { key: 'moderator' },
    });
    try {
      await prisma.client.role.update({
        where: { key: 'moderator' },
        data: { description: 'e2e editado' },
      });

      await sync();

      expect(
        (await prisma.client.role.findUnique({ where: { key: 'moderator' } }))
          ?.description,
      ).toBe('e2e editado');
    } finally {
      await prisma.client.role.update({
        where: { key: 'moderator' },
        data: { description: original.description },
      });
    }
  });

  test('a delegable club key that comes back gets its moderator default, and a missing default is restored', async () => {
    const original = await prisma.client.clubModeratorDefault.findUniqueOrThrow(
      { where: { permissionKey: DELEGABLE_KEY } },
    );
    try {
      await prisma.client.permission.delete({ where: { key: DELEGABLE_KEY } });
      expect((await sync()).addModeratorDefaults).toEqual([
        { permission: DELEGABLE_KEY, enabled: expect.any(Boolean) },
      ]);
      expect(
        await prisma.client.clubModeratorDefault.findUnique({
          where: { permissionKey: DELEGABLE_KEY },
        }),
      ).toMatchObject({ updatedBy: null });
      expect(
        await lastChangeOf(CLUB_MODERATOR_DEFAULTS_TARGET_ID),
      ).toMatchObject({ action: 'catalog.synced', actorId: null });

      await prisma.client.clubModeratorDefault.delete({
        where: { permissionKey: DELEGABLE_KEY },
      });
      await sync();
      expect(
        await prisma.client.clubModeratorDefault.count({
          where: { permissionKey: DELEGABLE_KEY },
        }),
      ).toBe(1);
    } finally {
      await sync();
      await prisma.client.clubModeratorDefault.update({
        where: { permissionKey: DELEGABLE_KEY },
        data: { enabled: original.enabled, updatedBy: original.updatedBy },
      });
    }
  });

  test('two syncs at once neither fail nor duplicate', async () => {
    const holders = await holdersOf(REMOVED_KEY);
    try {
      await prisma.client.permission.delete({ where: { key: REMOVED_KEY } });

      const results = await Promise.all([
        syncPermissionCatalog(prisma.client),
        syncPermissionCatalog(prisma.client),
      ]);

      expect(results.map((result) => result.errors)).toEqual([
        undefined,
        undefined,
      ]);
      expect(
        results.map((result) => result.instance.grantToSuperAdmin).flat(),
      ).toEqual([REMOVED_KEY]);
      expect(
        (await superAdminKeys()).filter((key) => key === REMOVED_KEY),
      ).toHaveLength(1);
      expect(await prisma.client.permission.count()).toBe(
        PERMISSION_CATALOG.length,
      );
    } finally {
      await restoreHolders(REMOVED_KEY, holders);
    }
  });

  test('the super admin holds every platform key', async () => {
    expect((await superAdminKeys()).sort()).toEqual(
      [...PLATFORM_PERMISSIONS].sort(),
    );
  });
});
