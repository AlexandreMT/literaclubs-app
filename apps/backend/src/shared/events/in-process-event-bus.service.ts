import { Injectable, Logger } from '@nestjs/common';
import type {
  DomainEvent,
  DomainEventHandler,
  DomainEventPublisher,
} from '@literaclubs/shared';
import { describeFailure } from '../errors/describe-failure';

@Injectable()
export class InProcessEventBus implements DomainEventPublisher {
  private readonly logger = new Logger(InProcessEventBus.name);
  private readonly handlers = new Map<string, DomainEventHandler[]>();

  subscribe<E extends DomainEvent>(
    eventName: E['name'],
    handler: DomainEventHandler<E>,
  ): void {
    const existing = this.handlers.get(eventName) ?? [];
    existing.push(handler as DomainEventHandler);
    this.handlers.set(eventName, existing);
  }

  async publish(event: DomainEvent): Promise<void> {
    const listeners = this.handlers.get(event.name);
    if (!listeners || listeners.length === 0) return;

    const results = await Promise.allSettled(
      listeners.map((listener) =>
        Promise.resolve().then(() => listener.handle(event)),
      ),
    );

    for (const outcome of results) {
      if (outcome.status === 'rejected') {
        // Never log event.payload or error.message (may contain recipient addresses or PII).
        this.logger.error(
          `Domain event handler failed for "${event.name}": ${describeFailure(outcome.reason)}`,
        );
      }
    }
  }

  async publishAll(events: readonly DomainEvent[]): Promise<void> {
    for (const event of events) {
      await this.publish(event);
    }
  }
}
