import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { assertLocalSeedTarget } from './seed-target.guard';
import { seedAccess } from './access.seed';
import { seedCatalog } from './catalog.seed';
import { seedGenres } from './genre.seed';
import { seedLibrary } from './library.seed';
import { seedUsers } from './users.seed';

type SeedTask = (prisma: PrismaClient) => Promise<void>;

const seedTasks: SeedTask[] = [
  seedUsers,
  seedAccess,
  seedCatalog,
  seedGenres,
  seedLibrary,
];

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL ?? '',
});

const prisma = new PrismaClient({
  adapter,
});

async function main() {
  assertLocalSeedTarget(process.env);

  for (const task of seedTasks) {
    await task(prisma);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
