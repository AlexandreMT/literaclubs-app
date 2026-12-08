import { GoalSettings } from '../../../../index';

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-07T12:00:00Z');

describe('GoalSettings', () => {
  test('default settings have goals on', () => {
    const settings = GoalSettings.defaultFor(ID, NOW);
    expect(settings.goalsEnabled).toBe(true);
    expect(settings.id).toBe(ID);
    expect(settings.accountId).toBe(ID);
    expect(settings.updatedAt).toEqual(NOW);
  });

  test('tryCreate normalizes accountId and sets entity id to accountId', () => {
    const result = GoalSettings.tryCreate({
      accountId: ID.toUpperCase(),
      goalsEnabled: false,
      updatedAt: NOW,
    });

    expect(result.isOk).toBe(true);
    expect(result.instance.id).toBe(ID);
    expect(result.instance.accountId).toBe(ID);
    expect(result.instance.goalsEnabled).toBe(false);
    expect(result.instance.updatedAt).toEqual(NOW);
  });

  test('tryCreate fails when accountId is invalid or empty', () => {
    expect(
      GoalSettings.tryCreate({
        accountId: '',
        goalsEnabled: true,
        updatedAt: NOW,
      }).errors,
    ).toEqual(['INVALID_ID']);

    expect(
      GoalSettings.tryCreate({
        accountId: 'invalid-uuid',
        goalsEnabled: true,
        updatedAt: NOW,
      }).errors,
    ).toEqual(['INVALID_ID']);
  });

  test('setGoalsEnabled returns a cloned GoalSettings with updated flag and timestamp', () => {
    const initial = GoalSettings.defaultFor(ID, NOW);
    const later = new Date('2026-12-08T09:30:00Z');

    const disabled = initial.setGoalsEnabled(false, later);
    expect(disabled.isOk).toBe(true);
    expect(disabled.instance.id).toBe(ID);
    expect(disabled.instance.accountId).toBe(ID);
    expect(disabled.instance.goalsEnabled).toBe(false);
    expect(disabled.instance.updatedAt).toEqual(later);
    expect(initial.goalsEnabled).toBe(true);

    const reEnabled = disabled.instance.setGoalsEnabled(true, new Date('2026-12-09T09:30:00Z'));
    expect(reEnabled.isOk).toBe(true);
    expect(reEnabled.instance.goalsEnabled).toBe(true);
  });
});
