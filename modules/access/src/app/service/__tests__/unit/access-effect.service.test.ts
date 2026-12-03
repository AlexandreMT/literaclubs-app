import { sortByCatalog, type PlatformPermission } from '@literaclubs/shared';
import {
  BENEDITO,
  buildAccessScenario,
  CAIO,
  HELENA,
  JOANA,
  LUIZA,
  MARINA,
  MODERATOR_ROLE,
  OPS_ADMIN_ROLE,
  PAULO,
  ROSA,
  TOMAS,
} from '../../../use-case/__tests__/mock/access-scenario.mock';
import {
  AccessEffectCalculator,
  type AccessScenario,
  type AccountEffect,
  type RoleChange,
} from '../../access-effect.service';

function loadBefore(): AccessScenario {
  const world = buildAccessScenario();
  return {
    roles: [...world.roles.items.values()].map((role) => ({ roleId: role.id, permissions: role.permissions })),
    assignments: [...world.accountRoles.items.values()].map((entry) => ({
      accountId: entry.accountId,
      roleId: entry.roleId,
    })),
  };
}

function withRolePermissions(
  scenario: AccessScenario,
  roleId: string,
  change: (permissions: readonly PlatformPermission[]) => readonly PlatformPermission[],
): AccessScenario {
  return {
    ...scenario,
    roles: scenario.roles.map((role) =>
      role.roleId === roleId ? { ...role, permissions: change(role.permissions) } : role,
    ),
  };
}

const before = loadBefore();
const added: PlatformPermission[] = ['account.ban', 'account.view_personal', 'metrics.view'];
const removed: PlatformPermission[] = ['links.manage'];
const after = withRolePermissions(before, MODERATOR_ROLE, (permissions) => [
  ...permissions.filter((permission) => !removed.includes(permission) && !added.includes(permission)),
  ...added,
]);
const change: RoleChange = { added, removed };
const effects = AccessEffectCalculator.compare(before, after);

function effectOf(accountId: string): AccountEffect {
  const effect = effects.find((entry) => entry.accountId === accountId);
  if (!effect) throw new Error(`No effect for ${accountId}`);
  return effect;
}

describe('AccessEffectCalculator', () => {
  test('Joana gains three and loses one', () => {
    expect(effectOf(JOANA)).toMatchObject({
      gains: ['account.ban', 'account.view_personal', 'metrics.view'],
      losses: ['links.manage'],
    });
  });

  test('Caio changes nothing because ops_admin already covers it', () => {
    expect(effectOf(CAIO)).toMatchObject({ gains: [], losses: [] });
  });

  test('accounts without a role never appear in the comparison', () => {
    expect(effects.map((effect) => effect.accountId)).not.toContain(PAULO);
    expect(AccessEffectCalculator.permissionsOf(before, PAULO)).toEqual([]);
  });

  test('holders count distinct accounts across roles', () => {
    expect(AccessEffectCalculator.holdersOf(before, 'account.ban')).toBe(4); // Caio, Marina, Tomás, Helena
    expect(AccessEffectCalculator.holdersOf(after, 'account.ban')).toBe(8);
    expect(
      [JOANA, LUIZA, ROSA, BENEDITO, CAIO, MARINA, TOMAS, HELENA].every((id) =>
        AccessEffectCalculator.permissionsOf(after, id).includes('account.ban'),
      ),
    ).toBe(true);
  });

  test('gaining personal data asks for confirmation', () => {
    expect(AccessEffectCalculator.confirmationFor(effects, change)).toEqual({
      required: true,
      gained: ['account.view_personal'],
      lost: [],
    });
  });

  test('C4: losing data_requests.handle asks for confirmation; Tomás keeps it through super_admin', () => {
    const withoutOps = withRolePermissions(before, OPS_ADMIN_ROLE, (permissions) =>
      permissions.filter((permission) => permission !== 'data_requests.handle'),
    );
    const result = AccessEffectCalculator.compare(before, withoutOps);
    expect(
      result
        .filter((effect) => effect.losses.length)
        .map((effect) => effect.accountId)
        .sort(),
    ).toEqual([CAIO, MARINA].sort());
    expect(AccessEffectCalculator.confirmationFor(result)).toEqual({
      required: true,
      gained: [],
      lost: ['data_requests.handle'],
    });
    expect(result.find((effect) => effect.accountId === TOMAS)?.losses).toEqual([]);
  });

  test('adding a guarded permission to a role nobody has still asks for confirmation', () => {
    expect(AccessEffectCalculator.confirmationFor([], { added: ['audit.view'], removed: [] }).required).toBe(true);
  });

  test('removing a guarded permission from a role nobody has still asks for confirmation', () => {
    expect(AccessEffectCalculator.confirmationFor([], { added: [], removed: ['audit.view'] })).toEqual({
      required: true,
      gained: [],
      lost: ['audit.view'],
    });
  });

  test('compare lists accounts ordered by id, including one that only exists after', () => {
    const withNewHolder: AccessScenario = {
      ...before,
      assignments: [{ accountId: PAULO, roleId: MODERATOR_ROLE }, ...[...before.assignments].reverse()],
    };
    const result = AccessEffectCalculator.compare(
      { ...before, assignments: [...before.assignments].reverse() },
      withNewHolder,
    );
    const ids = result.map((effect) => effect.accountId);
    expect(ids).toEqual([JOANA, LUIZA, ROSA, BENEDITO, CAIO, MARINA, TOMAS, HELENA, PAULO]);
    expect(result[result.length - 1]).toMatchObject({ accountId: PAULO, before: [], losses: [] });
    expect(result[result.length - 1]?.gains.length).toBeGreaterThan(0);
  });

  test('permissions held through two roles are de-duplicated and in catalog order', () => {
    const { after: caioAfter } = effectOf(CAIO);
    expect(new Set(caioAfter).size).toBe(caioAfter.length);
    expect(caioAfter).toEqual(sortByCatalog(caioAfter));
    expect(caioAfter).toEqual(expect.arrayContaining(AccessEffectCalculator.permissionsOf(before, MARINA)));
  });

  test('non-guarded changes need no confirmation', () => {
    expect(
      AccessEffectCalculator.confirmationFor([], { added: ['metrics.view'], removed: ['links.manage'] }).required,
    ).toBe(false);
  });
});
