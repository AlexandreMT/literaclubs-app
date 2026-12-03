import { ClubModeratorDefaults } from '../../../../club-moderator-default';
import { GetClubModeratorDefaults } from '../../get-club-moderator-defaults.use-case';
import { buildAccessScenario, type AccessScenario } from '../mock/access-scenario.mock';

describe('GetClubModeratorDefaults', () => {
  let world: AccessScenario;
  let getDefaults: GetClubModeratorDefaults;

  beforeEach(() => {
    world = buildAccessScenario();
    getDefaults = new GetClubModeratorDefaults(world.clubDefaults);
  });

  test('answers the delegable switches and the owner-only permissions', async () => {
    const out = (await getDefaults.execute()).instance;
    expect(out).toEqual({
      delegable: ClubModeratorDefaults.fromCatalog().entries(),
      ownerOnly: ClubModeratorDefaults.ownerOnly(),
    });
    expect(out.delegable.length).toBeGreaterThan(0);
    expect(out.ownerOnly.length).toBeGreaterThan(0);
  });

  test('answers the saved values, not the catalog ones', async () => {
    const first = ClubModeratorDefaults.fromCatalog().entries()[0];
    world.clubDefaults.current = world.clubDefaults.current.with({ [first.permission]: !first.enabled }).instance;
    const out = (await getDefaults.execute()).instance;
    expect(out.delegable[0]).toEqual({ permission: first.permission, enabled: !first.enabled });
  });
});
