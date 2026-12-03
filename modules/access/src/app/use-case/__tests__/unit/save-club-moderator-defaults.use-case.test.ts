import { ClubModeratorDefaults } from '../../../../club-moderator-default';
import {
  SaveClubModeratorDefaults,
  type SaveClubModeratorDefaultsInput,
} from '../../save-club-moderator-defaults.use-case';
import { buildAccessScenario, HELENA, NOW, type AccessScenario } from '../mock/access-scenario.mock';

const CATALOG_DEFAULTS = [
  'club.members.approve',
  'club.members.invite',
  'club.content.moderate',
  'club.meetings.manage',
  'club.readings.manage',
  'club.announcements.post',
];

describe('SaveClubModeratorDefaults', () => {
  let world: AccessScenario;
  let save: SaveClubModeratorDefaults;
  const base: Omit<SaveClubModeratorDefaultsInput, 'enabled'> = { actorId: HELENA, now: NOW };

  beforeEach(() => {
    world = buildAccessScenario();
    save = new SaveClubModeratorDefaults(world.clubDefaults, world.changes, world.transactions);
  });

  const nothingSaved = () => {
    expect(world.clubDefaults.current.enabled()).toEqual(CATALOG_DEFAULTS);
    expect(world.clubDefaults.lastSave).toBeNull();
    expect(world.changes.items).toEqual([]);
  };

  test('enables a delegable permission and logs it', async () => {
    const out = (await save.execute({ ...base, enabled: { 'club.members.remove': true } })).instance;
    expect(out.delegable.find((d) => d.permission === 'club.members.remove')?.enabled).toBe(true);
    expect(out.ownerOnly).toEqual(['club.moderators.manage', 'club.transfer', 'club.delete']);
    expect(changesOf(world)).toEqual(['club_moderator_default.updated']);
  });

  test('answers every delegable permission, in catalog order, with what was stored', async () => {
    const out = (await save.execute({ ...base, enabled: { 'club.members.invite': false } })).instance;
    expect(out.delegable).toEqual(
      ClubModeratorDefaults.fromCatalog()
        .entries()
        .map((entry) => (entry.permission === 'club.members.invite' ? { ...entry, enabled: false } : entry)),
    );
    expect(world.clubDefaults.current.entries()).toEqual(out.delegable);
    expect(world.clubDefaults.lastSave).toEqual({ actorId: HELENA, at: NOW });
  });

  test('logs the enabled lists before and after, with the author and the reason', async () => {
    await save.execute({
      ...base,
      enabled: { 'club.members.remove': true, 'club.members.invite': false },
      reason: ' Teste. ',
    });
    expect(world.changes.items).toHaveLength(1);
    expect(world.changes.items[0]).toMatchObject({
      action: 'club_moderator_default.updated',
      actorId: HELENA,
      reason: 'Teste.',
      changes: {
        before: { enabled: CATALOG_DEFAULTS },
        after: { enabled: [...CATALOG_DEFAULTS.filter((key) => key !== 'club.members.invite'), 'club.members.remove'] },
      },
    });
  });

  test('an owner-only key is refused and nothing is saved', async () => {
    expect((await save.execute({ ...base, enabled: { 'club.delete': true } })).errors).toContain(
      'PERMISSION_NOT_DELEGABLE',
    );
    expect(world.changes.items).toEqual([]);
    nothingSaved();
  });

  test.each<[unknown, string]>([
    [null, 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [undefined, 'CLUB_MODERATOR_DEFAULT_INVALID'],
    ['club.members.remove', 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [['club.members.remove'], 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [{ 'club.members.remove': 'true' }, 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [{ 'club.members.remove': null }, 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [{ 'reports.review': true }, 'PERMISSION_UNKNOWN'],
    [{ nope: true }, 'PERMISSION_UNKNOWN'],
  ])('enabled %p fails with %s and saves nothing', async (enabled, code) => {
    expect((await save.execute({ ...base, enabled })).errors).toEqual([code]);
    nothingSaved();
  });

  test('a reason too long fails before anything is saved', async () => {
    const out = await save.execute({ ...base, enabled: { 'club.members.remove': true }, reason: 'x'.repeat(501) });
    expect(out.errors).toEqual(['ACCESS_CHANGE_REASON_TOO_LONG']);
    nothingSaved();
  });

  test('a failure after the first write rolls the save back', async () => {
    world.changes.failNextAppend();
    expect((await save.execute({ ...base, enabled: { 'club.members.remove': true } })).errors).toEqual([
      'APPEND_FAILED',
    ]);
    nothingSaved();
  });
});

const changesOf = (world: AccessScenario) => world.changes.items.map((change) => change.action);
