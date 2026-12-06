import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  checkModuleTableAccess,
  checkPrismaBoundaries,
  checkSchemaRelations,
  discoverModelOwners,
} from '../../check-prisma-boundaries.mjs';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../check-prisma-boundaries.mjs');

function makeTempRepo(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'prisma-boundaries-'));
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(root, relPath);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return root;
}

test('discovers model owners dynamically from *.model.prisma files, including future modules', () => {
  const root = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\nmodel EmailChange { id String @id }\n',
    'apps/backend/prisma/models/club.model.prisma': 'model ReadingClub { id String @id }\n',
  });

  const owners = discoverModelOwners(path.join(root, 'apps/backend/prisma/models'));
  assert.equal(owners.get('User'), 'account');
  assert.equal(owners.get('EmailChange'), 'account');
  assert.equal(owners.get('ReadingClub'), 'club');
});

test('Rule A flags cross-module @relation and inverse relation fields while allowing same-module relations', () => {
  const root = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': `
model User {
  id      String   @id
  profile Profile?
}

model Profile {
  id   String @id
  user User   @relation(fields: [id], references: [id])
}
`,
    'apps/backend/prisma/models/club.model.prisma': `
model ClubMember {
  id     String @id
  userId String
  user   User   @relation(fields: [userId], references: [id])
}
`,
  });

  const modelsDir = path.join(root, 'apps/backend/prisma/models');
  const owners = discoverModelOwners(modelsDir);
  const violations = checkSchemaRelations(modelsDir, owners, root);

  assert.equal(violations.length, 1);
  assert.equal(violations[0].rule, 'cross-module-relation');
  assert.equal(violations[0].file, 'apps/backend/prisma/models/club.model.prisma');
  assert.equal(violations[0].line, 5);
  assert.match(violations[0].message, /ClubMember.*User.*account/);
});

test('Rule B flags prisma.client.<foreign>, client.<foreign>, and tx.<foreign> in production code', () => {
  const root = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\nmodel EmailChange { id String @id }\n',
    'apps/backend/prisma/models/access.model.prisma': 'model Role { id String @id }\n',
    'apps/backend/src/modules/access/provider/bad.prisma.ts': `
export async function bad(prisma: any, client: any, tx: any) {
  await prisma.client.user.findUnique({ where: { id: '1' } });
  await client.emailChange.deleteMany({});
  await tx.user.update({ where: { id: '1' }, data: {} });
  // prisma.client.user.findMany({}) inside a comment is ignored
  await prisma.client.role.findMany({});
}
`,
    'apps/backend/src/modules/access/provider/__tests__/e2e/ok.e2e-spec.ts': `
export async function testHelper(prisma: any) {
  await prisma.client.user.deleteMany({});
}
`,
  });

  const owners = discoverModelOwners(path.join(root, 'apps/backend/prisma/models'));
  const violations = checkModuleTableAccess(path.join(root, 'apps/backend/src/modules'), owners, root);

  assert.equal(violations.length, 3);
  assert.deepEqual(
    violations.map((v) => ({ rule: v.rule, line: v.line })),
    [
      { rule: 'cross-module-table-access', line: 3 },
      { rule: 'cross-module-table-access', line: 4 },
      { rule: 'cross-module-table-access', line: 5 },
    ],
  );
});

test('Rule B ignores tests, own models, and block comments', () => {
  const root = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\n',
    'apps/backend/prisma/models/access.model.prisma': 'model Role { id String @id }\n',
    'apps/backend/src/modules/access/provider/good.prisma.ts': `
/* prisma.client.user.findMany() */
export async function ok(prisma: any, tx: any) {
  await prisma.client.role.findMany({});
  await tx.role.create({ data: { id: '1' } });
}
`,
  });

  assert.deepEqual(checkPrismaBoundaries(root), []);
});

test('CLI exits 0 when clean and 1 with file:line output on violations', () => {
  const cleanRoot = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\n',
    'apps/backend/src/modules/account/provider/user.prisma.ts': 'export const run = (tx: any) => tx.user.findMany();\n',
  });
  const ok = spawnSync('node', [CLI, cleanRoot], { encoding: 'utf8' });
  assert.equal(ok.status, 0);

  const dirtyRoot = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\n',
    'apps/backend/prisma/models/access.model.prisma': 'model Role { id String @id }\n',
    'apps/backend/src/modules/access/provider/leak.prisma.ts': 'export const run = (tx: any) => tx.user.findMany();\n',
  });
  const fail = spawnSync('node', [CLI, dirtyRoot], { encoding: 'utf8' });
  assert.equal(fail.status, 1);
  assert.match(fail.stdout, /apps\/backend\/src\/modules\/access\/provider\/leak\.prisma\.ts:1/);
  assert.match(fail.stdout, /cross-module-table-access/);
});

function accessViolationsFor(files) {
  const root = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\n',
    'apps/backend/prisma/models/access.model.prisma': 'model Role { id String @id }\n',
    ...files,
  });
  const owners = discoverModelOwners(path.join(root, 'apps/backend/prisma/models'));
  return checkModuleTableAccess(path.join(root, 'apps/backend/src/modules'), owners, root);
}

const ACCESS_PROVIDER = 'apps/backend/src/modules/access/provider/case.prisma.ts';

test('Rule B flags accessor-wrapped clients such as this.clientOf(tx).user.findMany()', () => {
  const violations = accessViolationsFor({
    [ACCESS_PROVIDER]: `export class RoleStore {
  async run(tx: any) {
    return this.clientOf(tx).user.findMany();
  }
}
`,
  });
  assert.deepEqual(
    violations.map((v) => ({ rule: v.rule, line: v.line })),
    [{ rule: 'cross-module-table-access', line: 3 }],
  );
});

test('Rule B flags a multi-line chain and reports the line of the foreign delegate', () => {
  const violations = accessViolationsFor({
    [ACCESS_PROVIDER]: `export async function run(prisma: any) {
  return prisma.client
    .user
    .findMany();
}
`,
  });
  assert.deepEqual(
    violations.map((v) => ({ rule: v.rule, line: v.line })),
    [{ rule: 'cross-module-table-access', line: 3 }],
  );
});

test('Rule B flags bracket access such as client["user"].findMany()', () => {
  const violations = accessViolationsFor({
    [ACCESS_PROVIDER]: `export const run = (client: any) => client['user'].findMany();\n`,
  });
  assert.deepEqual(
    violations.map((v) => ({ rule: v.rule, line: v.line })),
    [{ rule: 'cross-module-table-access', line: 1 }],
  );
});

test('Rule B flags a foreign delegate reached through $transaction callback', () => {
  const violations = accessViolationsFor({
    [ACCESS_PROVIDER]: `export const run = (prisma: any) => prisma.$transaction((t: any) => t.user.create({ data: {} }));\n`,
  });
  assert.deepEqual(
    violations.map((v) => ({ rule: v.rule, line: v.line })),
    [{ rule: 'cross-module-table-access', line: 1 }],
  );
});

test('Rule B flags a foreign delegate reached through an alias variable', () => {
  const violations = accessViolationsFor({
    [ACCESS_PROVIDER]: `export async function run(prisma: any) {
  const c = prisma.client;
  return c.user.findMany();
}
`,
  });
  assert.deepEqual(
    violations.map((v) => ({ rule: v.rule, line: v.line })),
    [{ rule: 'cross-module-table-access', line: 3 }],
  );
});

test('Rule B does not flag own-module delegates or non-Prisma chains like input.user.name', () => {
  const violations = accessViolationsFor({
    [ACCESS_PROVIDER]: `export class RoleStore {
  async run(tx: any, input: any) {
    const label = input.user.name;
    return this.clientOf(tx).role.findMany({ where: { name: label } });
  }
}
`,
  });
  assert.deepEqual(violations, []);
});

test('Rule B flags optional-chained delegate access from a foreign module', () => {
  const root = makeTempRepo({
    'apps/backend/prisma/models/account.model.prisma': 'model User { id String @id }\n',
    'apps/backend/prisma/models/access.model.prisma': 'model Role { id String @id }\n',
    'apps/backend/src/modules/access/provider/optional.prisma.ts': `
export async function bad(prisma: any) {
  await this.prisma.client?.user?.findMany();
  await prisma.client?.['user']?.findMany();
}
`,
  });

  const owners = discoverModelOwners(path.join(root, 'apps/backend/prisma/models'));
  const violations = checkModuleTableAccess(path.join(root, 'apps/backend/src/modules'), owners, root);

  assert.deepEqual(
    violations.map((v) => v.line),
    [3, 4],
  );
});
