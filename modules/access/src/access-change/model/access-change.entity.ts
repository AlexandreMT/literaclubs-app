import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import { isAccessChangeAction, type AccessChangeAction } from './access-change-action.enum';

export const ACCESS_CHANGE_REASON_MAX_LENGTH = 500;

export type AccessChangeDiff = { before: Record<string, unknown> | null; after: Record<string, unknown> | null };

export interface AccessChangeProps extends EntityProps {
  /** The person behind the change; null when the system made it. */
  actorId: string | null;
  action: AccessChangeAction;
  targetId: string;
  changes: AccessChangeDiff;
  reason: string | null;
}

export interface AccessChangeRecord {
  actorId: string | null;
  action: AccessChangeAction;
  targetId: string;
  changes: AccessChangeDiff;
  reason?: unknown;
  now: Date;
}

export class AccessChange extends Entity<AccessChange, AccessChangeProps> {
  private constructor(props: AccessChangeProps) {
    super(props);
  }

  static create(props: AccessChangeProps): AccessChange {
    const result = AccessChange.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: AccessChangeProps): Result<AccessChange> {
    const id = Id.tryCreate(props.id);
    const actorId = AccessChange.optionalId(props.actorId);
    const targetId = Id.tryCreate(props.targetId);
    const action = isAccessChangeAction(props.action)
      ? Result.ok(props.action)
      : Result.fail<AccessChangeAction>(AccessErrors.ACCESS_CHANGE_ACTION_INVALID);
    const reason =
      props.reason !== null && props.reason.length > ACCESS_CHANGE_REASON_MAX_LENGTH
        ? Result.fail<string | null>(AccessErrors.ACCESS_CHANGE_REASON_TOO_LONG)
        : Result.ok(props.reason);

    const combined = Result.combine([id, actorId, targetId, action, reason]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new AccessChange({
        ...props,
        id: id.instance.value,
        actorId: actorId.instance,
        targetId: targetId.instance.value,
        action: action.instance,
        reason: reason.instance,
      }),
    );
  }

  /** Business factory: a new log entry with a generated id and a normalized reason. */
  static record(input: AccessChangeRecord): Result<AccessChange> {
    return AccessChange.tryCreate({
      id: globalThis.crypto.randomUUID(),
      actorId: input.actorId,
      action: input.action,
      targetId: input.targetId,
      changes: input.changes,
      reason: AccessChange.normalizeReason(input.reason),
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  private static optionalId(value: string | null): Result<string | null> {
    if (value === null) return Result.ok<string | null>(null);
    const id = Id.tryCreate(value);
    return id.isFailure ? Result.fail(id.errors) : Result.ok<string | null>(id.instance.value);
  }

  /** Only strings count; trimmed, and an empty one means no reason. */
  private static normalizeReason(reason: unknown): string | null {
    if (typeof reason !== 'string') return null;
    const trimmed = reason.trim();
    return trimmed === '' ? null : trimmed;
  }

  get actorId(): string | null {
    return this.props.actorId;
  }

  get action(): AccessChangeAction {
    return this.props.action;
  }

  get targetId(): string {
    return this.props.targetId;
  }

  get changes(): AccessChangeDiff {
    return this.props.changes;
  }

  get reason(): string | null {
    return this.props.reason;
  }
}
