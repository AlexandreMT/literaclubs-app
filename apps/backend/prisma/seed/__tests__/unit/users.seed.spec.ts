import { StrongPassword } from '@literaclubs/shared';
import { SEED_PASSWORD, loadUserSeedRows, toUsers } from '../../users.seed';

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

  test('every row is a valid User, already normalized', () => {
    const users = toUsers(rows);
    expect(users.map((u) => u.email)).toEqual(rows.map((r) => r.email));
  });

  test('toUsers lists the rows that are refused', () => {
    expect(() =>
      toUsers([{ id: 'not-a-uuid', name: 'X', email: 'bad' }]),
    ).toThrow(/bad/);
  });

  test('SEED_PASSWORD is a strong password', () => {
    expect(StrongPassword.tryCreate(SEED_PASSWORD).isOk).toBe(true);
  });
});
