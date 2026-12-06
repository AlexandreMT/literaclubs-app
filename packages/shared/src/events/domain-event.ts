export interface DomainEvent<Name extends string = string, Payload = unknown> {
  readonly name: Name;
  readonly occurredAt: Date;
  readonly payload: Payload;
}

/**
 * Publishing is best-effort for side effects. Use cases await it after the state change is already
 * persisted, so implementations must never reject: handler failures are isolated and logged by the
 * publisher itself.
 */
export interface DomainEventPublisher {
  publish(event: DomainEvent): Promise<void>;
  publishAll(events: readonly DomainEvent[]): Promise<void>;
}

export interface DomainEventHandler<E extends DomainEvent = DomainEvent> {
  handle(event: E): Promise<void>;
}
