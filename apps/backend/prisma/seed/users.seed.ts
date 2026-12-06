import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Password, Profile, User } from '@literaclubs/account';
import { Id } from '@literaclubs/shared';
import { PrismaClient } from '@prisma/client';
import { BcryptPasswordCrypto } from '../../src/modules/account/provider/bcrypt-password-crypto.provider';

export const SEED_PASSWORD = '#Senha123';

export type UserSeedRow = { id: string; name: string; email: string };

export function loadUserSeedRows(): UserSeedRow[] {
  const content = readFileSync(join(__dirname, 'data/users.json'), 'utf-8');
  return JSON.parse(content) as UserSeedRow[];
}

export type UserSeed = { user: User; profile: Profile };

export function toUserSeeds(rows: UserSeedRow[]): UserSeed[] {
  const seeds: UserSeed[] = [];
  const refused: string[] = [];

  for (const row of rows) {
    const user = User.tryCreate({ id: row.id, email: row.email });
    const profile = Profile.tryCreate({ id: row.id, name: row.name });
    const errors = [
      ...(user.isFailure ? user.errors : []),
      ...(profile.isFailure ? profile.errors : []),
    ];
    if (errors.length > 0) {
      refused.push(`${row.email}: ${errors.join(', ')}`);
    } else {
      seeds.push({ user: user.instance, profile: profile.instance });
    }
  }

  if (refused.length > 0) {
    throw new Error(`Invalid user seed rows:\n${refused.join('\n')}`);
  }
  return seeds;
}

export async function seedUsers(prisma: PrismaClient): Promise<void> {
  const seeds = toUserSeeds(loadUserSeedRows());

  const hashed = await new BcryptPasswordCrypto().hash(SEED_PASSWORD);
  if (hashed.isFailure) {
    throw new Error(
      `Could not hash the seed password: ${hashed.errors.join(', ')}`,
    );
  }

  for (const { user, profile } of seeds) {
    const password = Password.create({
      id: Id.createUUID(),
      userId: user.id,
      value: hashed.instance,
    });

    await prisma.$transaction([
      prisma.user.upsert({
        where: { id: user.id },
        create: { id: user.id, email: user.email },
        update: { email: user.email },
      }),
      prisma.profile.upsert({
        where: { id: profile.id },
        create: { id: profile.id, name: profile.name },
        update: { name: profile.name },
      }),
      prisma.password.deleteMany({ where: { userId: user.id } }),
      prisma.password.create({
        data: {
          id: password.id,
          userId: password.userId,
          value: password.value,
        },
      }),
    ]);
  }
}
