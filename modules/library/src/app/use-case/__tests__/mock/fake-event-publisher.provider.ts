import type { DomainEvent, DomainEventPublisher } from '@literaclubs/shared';

export class FakeEventPublisher implements DomainEventPublisher {
  published: DomainEvent[] = [];
  shouldThrow = false;

  names(): string[] {
    return this.published.map((event) => event.name);
  }

  async publish(event: DomainEvent): Promise<void> {
    if (this.shouldThrow) {
      throw new Error('Event publisher failure');
    }
    this.published.push(event);
  }

  async publishAll(events: readonly DomainEvent[]): Promise<void> {
    if (this.shouldThrow) {
      throw new Error('Event publisher failure');
    }
    this.published.push(...events);
  }
}
