import { AccessChange, type AccessChangeAction, type AccessChangeDiff } from '../..';

const ACTOR = '00000000-0000-4000-8000-000000000001';
const TARGET = '00000000-0000-4000-8000-000000000010';
const now = new Date('2026-12-03T10:00:00.000Z');
const changes: AccessChangeDiff = { before: null, after: { name: 'Curadoria' } };
const base: {
  actorId: string | null;
  action: AccessChangeAction;
  targetId: string;
  changes: AccessChangeDiff;
  now: Date;
} = {
  actorId: ACTOR,
  action: 'role.created',
  targetId: TARGET,
  changes,
  now,
};

describe('AccessChange', () => {
  test('records who did what to which target, with a generated id', () => {
    const change = AccessChange.record(base).instance;
    expect([change.actorId, change.action, change.targetId, change.changes, change.createdAt]).toEqual([
      ACTOR,
      'role.created',
      TARGET,
      changes,
      now,
    ]);
    expect(change.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('the system actor is null', () =>
    expect(AccessChange.record({ ...base, actorId: null }).instance.actorId).toBeNull());

  test.each<[unknown, string | null]>([
    ['  ', null],
    [undefined, null],
    [42, null],
    [' Motivo ', 'Motivo'],
  ])('reason %p is stored as %p', (reason, stored) =>
    expect(AccessChange.record({ ...base, reason }).instance.reason).toBe(stored),
  );

  test('a reason above 500 characters is refused', () =>
    expect(AccessChange.record({ ...base, reason: 'x'.repeat(501) }).errors).toContain(
      'ACCESS_CHANGE_REASON_TOO_LONG',
    ));

  test('a reason of exactly 500 characters is kept', () =>
    expect(AccessChange.record({ ...base, reason: 'x'.repeat(500) }).isOk).toBe(true));

  test('refuses an unknown action', () =>
    expect(AccessChange.record({ ...base, action: 'role.exploded' as AccessChangeAction }).errors).toContain(
      'ACCESS_CHANGE_ACTION_INVALID',
    ));

  test('refuses an invalid target id', () =>
    expect(AccessChange.record({ ...base, targetId: 'x' }).isFailure).toBe(true));
});
