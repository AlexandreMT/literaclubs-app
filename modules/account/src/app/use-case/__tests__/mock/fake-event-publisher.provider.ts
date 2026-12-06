import type { DomainEvent, DomainEventPublisher } from '@literaclubs/shared';

export class FakeEventPublisher implements DomainEventPublisher {
  published: DomainEvent[] = [];

  async publish(event: DomainEvent): Promise<void> {
    this.published.push(event);
  }

  async publishAll(events: readonly DomainEvent[]): Promise<void> {
    this.published.push(...events);
  }
}
