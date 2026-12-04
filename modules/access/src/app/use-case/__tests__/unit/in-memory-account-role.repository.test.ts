import { AccountRole } from '../../../../account-role';
import { InMemoryAccountRoleRepository } from '../mock/in-memory-account-role.repository';
import { InMemoryRoleRepository } from '../mock/in-memory-role.repository';

const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const ROLE = '00000000-0000-4000-8000-000000000010';
const now = new Date('2026-12-03T10:00:00.000Z');
const assignment = (id: string): AccountRole =>
  AccountRole.create({ id, accountId: ACCOUNT, roleId: ROLE, assignedAt: now, assignedBy: null });

describe('InMemoryAccountRoleRepository', () => {
  test('skips a second assignment of the same role to the same account, like the unique constraint', async () => {
    const repository = new InMemoryAccountRoleRepository(new InMemoryRoleRepository());
    expect((await repository.createUnlessHeld(assignment('00000000-0000-4000-8000-000000000021'))).instance).toBe(true);
    const duplicate = await repository.createUnlessHeld(assignment('00000000-0000-4000-8000-000000000022'));
    expect(duplicate.isOk).toBe(true);
    expect(duplicate.instance).toBe(false);
    expect(repository.items.size).toBe(1);
  });
});
