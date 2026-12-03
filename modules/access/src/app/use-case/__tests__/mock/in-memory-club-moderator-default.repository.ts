import { Result, type TransactionContext } from '@literaclubs/shared';
import { ClubModeratorDefaults, type ClubModeratorDefaultRepository } from '../../../../club-moderator-default';
import type { Snapshottable } from './in-memory-transaction.manager';

export class InMemoryClubModeratorDefaultRepository implements ClubModeratorDefaultRepository, Snapshottable {
  current: ClubModeratorDefaults = ClubModeratorDefaults.fromCatalog();
  lastSave: { actorId: string | null; at: Date } | null = null;

  async load(_tx?: TransactionContext): Promise<Result<ClubModeratorDefaults>> {
    return Result.ok(this.current);
  }

  async save(
    defaults: ClubModeratorDefaults,
    actorId: string | null,
    now: Date,
    _tx?: TransactionContext,
  ): Promise<Result<void>> {
    this.current = defaults;
    this.lastSave = { actorId, at: now };
    return Result.ok();
  }

  snapshot(): () => void {
    const saved = { current: this.current, lastSave: this.lastSave };
    return () => {
      this.current = saved.current;
      this.lastSave = saved.lastSave;
    };
  }
}
