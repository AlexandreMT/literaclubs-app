---
trigger: glob
globs: '**/apps/backend/prisma/seed/**'
description: 'Seeds Read JSON, Pass Through the Entities, and Upsert'
---

<!-- Generated from .claude/rules/backend/seed-tasks.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Seeds Read JSON, Pass Through the Entities, and Upsert

Each kind of seed data is a JSON file `apps/backend/prisma/seed/data/<name>.json` with fixed ids, read by its own `<name>.seed.ts`, which exports one `seedXxx(prisma)` task added to `seedTasks` in `main.ts`. The task builds every row with the entity's `tryCreate` and stops listing all refused rows, so the seed obeys the same invariants as the app. It writes with `upsert` by id (a child replaced whole, like a password, is deleted and recreated in the same `$transaction`), so running `prisma db seed` twice leaves the same data. Rows hard-coded in `main.ts` with `create` fail on the second run and skip validation.

## Incorrect

The rows are inline in `main.ts`, skip the entity, and use `create`.

```ts
async function main() {
  await prisma.user.create({ data: { id: '1feee13b-...', email: 'ana.souza@exemplo.com' } });
  await prisma.profile.create({ data: { id: '1feee13b-...', name: 'Ana Souza' } });
}
```

## Correct

The data is in `data/users.json`; the task validates through the entities and upserts.

```ts
// users.seed.ts
export async function seedUsers(prisma: PrismaClient): Promise<void> {
  const seeds = toUserSeeds(loadUserSeedRows()); // User.tryCreate / Profile.tryCreate, throws on refused rows
  for (const { user, profile } of seeds) {
    await prisma.$transaction([
      prisma.user.upsert({
        where: { id: user.id },
        create: { id: user.id, email: user.email },
        update: { email: user.email },
      }),
      // prisma.profile.upsert(...) the same way, by profile.id
    ]);
  }
}

// main.ts
const seedTasks: SeedTask[] = [seedUsers];
```

## Reference (example paths)

- `apps/backend/prisma/seed/users.seed.ts`
- `apps/backend/prisma/seed/data/users.json`
- `apps/backend/prisma/seed/main.ts`
