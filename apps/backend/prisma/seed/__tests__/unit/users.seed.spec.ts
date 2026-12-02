import { StrongPassword } from '@literaclubs/shared';
import { SEED_PASSWORD, loadUserSeedRows, toUserSeeds } from '../../users.seed';

const OWNER_NAME = 'Alexandre Moraes Matos';
const OWNER_EMAIL = 'alexandremrmatos@gmail.com';

describe('users seed data', () => {
  const rows = loadUserSeedRows();

  test('has 80 users with unique ids and emails', () => {
    expect(rows).toHaveLength(80);
    expect(new Set(rows.map((r) => r.id)).size).toBe(80);
    expect(new Set(rows.map((r) => r.email)).size).toBe(80);
  });

  test('starts with the owner', () => {
    expect(rows[0]).toMatchObject({ name: OWNER_NAME, email: OWNER_EMAIL });
  });

  test('every other email is @exemplo.com', () => {
    expect(rows.slice(1).every((r) => r.email.endsWith('@exemplo.com'))).toBe(
      true,
    );
  });

  test('every row is a valid user and profile, already normalized', () => {
    const seeds = toUserSeeds(rows);
    expect(seeds.map((s) => s.user.email)).toEqual(rows.map((r) => r.email));
    expect(seeds.map((s) => s.profile.name)).toEqual(rows.map((r) => r.name));
    expect(seeds.every((s) => s.profile.id === s.user.id)).toBe(true);
  });

  test('toUserSeeds lists the rows that are refused', () => {
    const bad = [
      { id: '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30', name: 'X', email: 'bad' },
    ];
    expect(() => toUserSeeds(bad)).toThrow(/bad: .*INVALID_EMAIL/);
    expect(() => toUserSeeds(bad)).toThrow(/NAME_TOO_SHORT/);
  });

  test('SEED_PASSWORD is a strong password', () => {
    expect(StrongPassword.tryCreate(SEED_PASSWORD).isOk).toBe(true);
  });
});
