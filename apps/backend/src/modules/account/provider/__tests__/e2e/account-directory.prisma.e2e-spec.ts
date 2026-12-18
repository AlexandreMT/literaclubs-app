import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { AccountDirectoryPrisma } from '../../account-directory.prisma';

interface Seeded {
  id: string;
  name: string;
  email: string;
}

// Needs Postgres running. Creates two accounts with unique e-mails and deletes only those.
describe('AccountDirectoryPrisma (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let directory: AccountDirectoryPrisma;
  let a: Seeded;
  let b: Seeded;
  const run = Date.now();

  const seed = async (name: string, label: string): Promise<Seeded> => {
    const account: Seeded = {
      id: randomUUID(),
      name,
      email: `e2e.${run}.directory.${label}@exemplo.com`,
    };
    await prisma.client.user.create({
      data: {
        id: account.id,
        email: account.email,
        profile: { create: { name: account.name } },
      },
    });
    return account;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [AccountDirectoryPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    directory = moduleRef.get(AccountDirectoryPrisma);
    a = await seed('Ana E2E Souza', 'a');
    b = await seed('Bruno E2E Lima', 'b');
  });

  afterAll(async () => {
    await prisma.client.user.deleteMany({
      where: { id: { in: [a.id, b.id] } },
    });
    await moduleRef.close();
  });

  test('findByIds answers both accounts with their names and locales', async () => {
    const found = (await directory.findByIds([a.id, b.id])).instance;
    expect(found.map((x) => x.name).sort()).toEqual([a.name, b.name].sort());
    expect(found[0].locale).toBe('en');
    expect(found[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  test('findByEmail ignores case and spaces, and answers null for an invalid e-mail', async () => {
    expect(
      (await directory.findByEmail(`  ${a.email.toUpperCase()} `)).instance?.id,
    ).toBe(a.id);
    expect((await directory.findByEmail('nao-e-email')).instance).toBeNull();
  });

  test('searchAmong only looks among the given ids', async () => {
    expect((await directory.searchAmong([b.id], 'e2e souza')).instance).toEqual(
      [],
    );
    expect(
      (await directory.searchAmong([a.id, b.id], 'E2E SOUZA')).instance.map(
        (x) => x.id,
      ),
    ).toEqual([a.id]);
    expect((await directory.searchAmong([], 'souza')).instance).toEqual([]);
  });

  test('a soft-deleted account disappears and stops counting', async () => {
    const before = (await directory.countActive()).instance;
    await prisma.client.user.update({
      where: { id: b.id },
      data: { deletedAt: new Date() },
    });
    expect((await directory.countActive()).instance).toBe(before - 1);
    expect((await directory.findByIds([b.id])).instance).toEqual([]);
  });
});
