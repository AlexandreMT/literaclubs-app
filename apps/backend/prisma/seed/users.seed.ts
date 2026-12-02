import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Password, User } from '@literaclubs/auth';
import { PrismaClient } from '@prisma/client';
import { BcryptPasswordCrypto } from '../../src/modules/auth/provider/bcrypt-password-crypto.provider';

export const SEED_PASSWORD = '#Senha123';

export type UserSeedRow = { id: string; name: string; email: string };

export function loadUserSeedRows(): UserSeedRow[] {
  const content = readFileSync(join(__dirname, 'data/users.json'), 'utf-8');
  return JSON.parse(content) as UserSeedRow[];
}

export function toUsers(rows: UserSeedRow[]): User[] {
  const users: User[] = [];
  const refused: string[] = [];

  for (const row of rows) {
    const result = User.tryCreate(row);
    if (result.isFailure) {
      refused.push(`${row.email}: ${result.errors.join(', ')}`);
    } else {
      users.push(result.instance);
    }
  }

  if (refused.length > 0) {
    throw new Error(`Invalid user seed rows:\n${refused.join('\n')}`);
  }
  return users;
}

export async function seedUsers(prisma: PrismaClient): Promise<void> {
  const users = toUsers(loadUserSeedRows());

  const hashed = await new BcryptPasswordCrypto().hash(SEED_PASSWORD);
  if (hashed.isFailure) {
    throw new Error(
      `Could not hash the seed password: ${hashed.errors.join(', ')}`,
    );
  }

  for (const user of users) {
    const password = Password.create({ id: user.id, value: hashed.instance });

    await prisma.user.upsert({
      where: { id: user.id },
      create: { id: user.id, name: user.name, email: user.email },
      update: { name: user.name, email: user.email },
    });
    await prisma.password.upsert({
      where: { id: user.id },
      create: { id: password.id, value: password.value },
      update: { value: password.value },
    });
  }
}
