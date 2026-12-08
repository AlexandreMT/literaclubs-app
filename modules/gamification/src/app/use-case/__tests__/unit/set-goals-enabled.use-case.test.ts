import { GoalSettings, SetGoalsEnabled } from '../../../../index';
import { InMemoryGoalSettingsRepository } from '../mock/in-memory-goal-settings.repository';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';

describe('SetGoalsEnabled', () => {
  let settings: InMemoryGoalSettingsRepository;
  let now: Date;
  let useCase: SetGoalsEnabled;

  beforeEach(() => {
    settings = new InMemoryGoalSettingsRepository();
    now = new Date('2026-12-07T12:00:00Z');
    useCase = new SetGoalsEnabled(settings, () => now);
  });

  test('creates default settings and disables goals when no settings record exists yet', async () => {
    const out = await useCase.execute({ accountId: ACCOUNT_ID, goalsEnabled: false });

    expect(out.isOk).toBe(true);
    const stored = (await settings.find(ACCOUNT_ID)).instance;
    expect(stored).not.toBeNull();
    expect(stored!.accountId).toBe(ACCOUNT_ID);
    expect(stored!.goalsEnabled).toBe(false);
    expect(stored!.updatedAt).toEqual(now);
  });

  test('updates existing settings when toggling goals back on', async () => {
    await settings.save(GoalSettings.create({ accountId: ACCOUNT_ID, goalsEnabled: false, updatedAt: now }));
    const later = new Date('2026-12-08T15:30:00Z');
    now = later;

    const out = await useCase.execute({ accountId: ACCOUNT_ID, goalsEnabled: true });

    expect(out.isOk).toBe(true);
    const stored = (await settings.find(ACCOUNT_ID)).instance;
    expect(stored!.goalsEnabled).toBe(true);
    expect(stored!.updatedAt).toEqual(later);
  });

  test('normalizes uppercase accountId', async () => {
    const out = await useCase.execute({ accountId: ACCOUNT_ID.toUpperCase(), goalsEnabled: false });

    expect(out.isOk).toBe(true);
    expect(settings.items.has(ACCOUNT_ID)).toBe(true);
  });

  test('rejects invalid or empty accountId before calling repository', async () => {
    expect((await useCase.execute({ accountId: 'bad-id', goalsEnabled: false })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: '', goalsEnabled: true })).errors).toEqual(['INVALID_ID']);
    expect(settings.findCalls).toEqual([]);
  });

  test('propagates repository find and save failures', async () => {
    settings.failOnFind = 'SETTINGS_FIND_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, goalsEnabled: false })).errors).toEqual([
      'SETTINGS_FIND_FAILED',
    ]);
    settings.failOnFind = undefined;

    settings.failOnSave = 'SETTINGS_SAVE_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, goalsEnabled: false })).errors).toEqual([
      'SETTINGS_SAVE_FAILED',
    ]);
  });
});
