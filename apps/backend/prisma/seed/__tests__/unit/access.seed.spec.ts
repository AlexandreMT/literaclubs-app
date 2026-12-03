import { loadAccountRoleSeedRows, toAccountRoleSeeds } from '../../access.seed';

const VALID = '1feee13b-066c-483e-a98b-7fc99c5fbe79';

describe('access seed', () => {
  test('the seed gives super_admin to the first seed user', () =>
    expect(toAccountRoleSeeds(loadAccountRoleSeedRows())).toEqual([
      { accountId: VALID, roleKey: 'super_admin' },
    ]));

  test('lists every refused row', () =>
    expect(() =>
      toAccountRoleSeeds([
        { accountId: 'x', roleKey: 'super_admin' },
        { accountId: VALID, roleKey: 'admin' },
      ]),
    ).toThrow(/x[\s\S]*admin/));
});
