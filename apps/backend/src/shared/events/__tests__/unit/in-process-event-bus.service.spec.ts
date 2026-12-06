import { Logger } from '@nestjs/common';
import type { DomainEvent } from '@literaclubs/shared';
import { InProcessEventBus } from '../../in-process-event-bus.service';

type PasswordChanged = DomainEvent<
  'account.password_changed',
  { userId: string; email: string }
>;
type OtherEvent = DomainEvent<'other.happened', { id: string }>;

describe('InProcessEventBus', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('dispatches an event to every subscribed handler for that event name only', async () => {
    const bus = new InProcessEventBus();
    const first = jest.fn().mockResolvedValue(undefined);
    const second = jest.fn().mockResolvedValue(undefined);
    const other = jest.fn().mockResolvedValue(undefined);

    bus.subscribe<PasswordChanged>('account.password_changed', {
      handle: first,
    });
    bus.subscribe<PasswordChanged>('account.password_changed', {
      handle: second,
    });
    bus.subscribe<OtherEvent>('other.happened', { handle: other });

    const event: PasswordChanged = {
      name: 'account.password_changed',
      occurredAt: new Date('2026-12-06T00:00:00.000Z'),
      payload: { userId: 'u-1', email: 'ana@exemplo.com' },
    };

    await bus.publish(event);

    expect(first).toHaveBeenCalledWith(event);
    expect(second).toHaveBeenCalledWith(event);
    expect(other).not.toHaveBeenCalled();
  });

  test('isolates handler failures, lets sibling handlers run, and logs without leaking payload PII', async () => {
    const bus = new InProcessEventBus();
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const failing = jest
      .fn()
      .mockRejectedValue(new TypeError('smtp rejected ana@exemplo.com'));
    const sibling = jest.fn().mockResolvedValue(undefined);

    bus.subscribe<PasswordChanged>('account.password_changed', {
      handle: failing,
    });
    bus.subscribe<PasswordChanged>('account.password_changed', {
      handle: sibling,
    });

    const event: PasswordChanged = {
      name: 'account.password_changed',
      occurredAt: new Date('2026-12-06T00:00:00.000Z'),
      payload: { userId: 'u-1', email: 'ana@exemplo.com' },
    };

    await expect(bus.publish(event)).resolves.toBeUndefined();
    expect(sibling).toHaveBeenCalledWith(event);
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).toContain('account.password_changed');
    expect(output).toContain('TypeError');
    expect(output).not.toContain('ana@exemplo.com');
  });

  test('publishAll dispatches events in order and succeeds when no handlers are subscribed', async () => {
    const bus = new InProcessEventBus();
    const seen: string[] = [];

    bus.subscribe<OtherEvent>('other.happened', {
      handle: async (event) => {
        seen.push(event.payload.id);
      },
    });

    await bus.publishAll([
      { name: 'unsubscribed.event', occurredAt: new Date(), payload: {} },
      {
        name: 'other.happened',
        occurredAt: new Date(),
        payload: { id: 'first' },
      },
      {
        name: 'other.happened',
        occurredAt: new Date(),
        payload: { id: 'second' },
      },
    ]);

    expect(seen).toEqual(['first', 'second']);
  });
});
