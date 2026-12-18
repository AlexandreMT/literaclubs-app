import { AccountRole } from '../../../../account-role';
import { LookUpAccount } from '../../look-up-account.use-case';
import {
  buildAccessScenario,
  CURATION_ROLE,
  JOANA,
  MARINA,
  MODERATOR_ROLE,
  NOW,
  PAULO,
  TOMAS,
  type AccessScenario,
} from '../mock/access-scenario.mock';

describe('LookUpAccount', () => {
  let world: AccessScenario;
  let lookUp: LookUpAccount;

  beforeEach(() => {
    world = buildAccessScenario();
    lookUp = new LookUpAccount(world.directory, world.accountRoles);
  });

  test('look-up by e-mail ignores case and lists current roles', async () => {
    const found = (await lookUp.execute({ email: 'JOANA@EXEMPLO.COM' })).instance;
    expect(found).toEqual({
      account: { id: JOANA, name: 'Joana', email: 'joana@exemplo.com', createdAt: NOW.toISOString(), locale: 'pt-BR' },
      roles: [{ ref: 'moderator', id: MODERATOR_ROLE, key: 'moderator', name: 'Moderação' }],
    });
  });

  test('an e-mail nobody has fails', async () => {
    expect((await lookUp.execute({ email: 'ninguem@exemplo.com' })).errors).toContain('ACCOUNT_NOT_FOUND');
  });

  test.each([[undefined], [null], [''], ['   '], [42], [{}]])('an e-mail that is not text fails: %p', async (email) => {
    expect((await lookUp.execute({ email })).errors).toContain('ACCOUNT_NOT_FOUND');
  });

  test('an account with no role is found with an empty list', async () => {
    const found = (await lookUp.execute({ email: 'paulo@exemplo.com' })).instance;
    expect([found.account.id, found.roles]).toEqual([PAULO, []]);
  });

  test('the roles of the account only, in screen order', async () => {
    const assignment = AccountRole.create({
      id: '00000000-0000-4000-8000-000000000399',
      accountId: MARINA,
      roleId: CURATION_ROLE,
      assignedAt: NOW,
      assignedBy: TOMAS,
    });
    world.accountRoles.items.set(assignment.id, assignment);
    const found = (await lookUp.execute({ email: 'marina@exemplo.com' })).instance;
    expect(found.roles.map((role) => role.ref)).toEqual(['ops_admin', CURATION_ROLE]);
  });

  test('a deleted role is not listed on the account', async () => {
    const curation = world.roles.items.get(CURATION_ROLE)!;
    world.roles.items.set(CURATION_ROLE, curation.softDelete(TOMAS, NOW).instance);
    const found = (await lookUp.execute({ email: 'luiza@exemplo.com' })).instance;
    expect(found.roles.map((role) => role.ref)).toEqual(['moderator']);
  });
});
