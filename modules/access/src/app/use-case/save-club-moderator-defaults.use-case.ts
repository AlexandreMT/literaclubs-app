import { Result, type TransactionManager, type UseCase } from '@literaclubs/shared';
import { AccessChange, type AccessChangeRepository } from '../../access-change';
import {
  CLUB_MODERATOR_DEFAULTS_TARGET_ID,
  ClubModeratorDefaults,
  type ClubModeratorDefaultRepository,
} from '../../club-moderator-default';
import type { ClubModeratorDefaultsDTO } from '../dto';

export interface SaveClubModeratorDefaultsInput {
  actorId: string;
  /** A partial map from delegable club permission to its new switch. */
  enabled: unknown;
  reason?: unknown;
  now: Date;
}

/** Changes which delegable permissions a newly appointed club moderator gets, and logs the lists before and after. */
export class SaveClubModeratorDefaults implements UseCase<SaveClubModeratorDefaultsInput, ClubModeratorDefaultsDTO> {
  constructor(
    private readonly defaults: ClubModeratorDefaultRepository,
    private readonly changes: AccessChangeRepository,
    private readonly transactions: TransactionManager,
  ) {}

  async execute(input: SaveClubModeratorDefaultsInput): Promise<Result<ClubModeratorDefaultsDTO>> {
    const current = await this.defaults.load();
    if (current.isFailure) return Result.fail(current.errors!);
    const next = current.instance.with(input.enabled);
    if (next.isFailure) return Result.fail(next.errors!);
    const change = this.changeOf(current.instance, next.instance, input);
    if (change.isFailure) return Result.fail(change.errors!);

    const persisted = await this.persist(next.instance, change.instance, input);
    if (persisted.isFailure) return Result.fail(persisted.errors!);
    return this.toOutput(next.instance);
  }

  private changeOf(
    before: ClubModeratorDefaults,
    after: ClubModeratorDefaults,
    input: SaveClubModeratorDefaultsInput,
  ): Result<AccessChange> {
    return AccessChange.record({
      actorId: input.actorId,
      action: 'club_moderator_default.updated',
      targetId: CLUB_MODERATOR_DEFAULTS_TARGET_ID,
      changes: { before: { enabled: before.enabled() }, after: { enabled: after.enabled() } },
      reason: input.reason,
      now: input.now,
    });
  }

  // Every check ran above; a failure in here throws so the transaction rolls back.
  private persist(
    defaults: ClubModeratorDefaults,
    change: AccessChange,
    input: SaveClubModeratorDefaultsInput,
  ): Promise<Result<void>> {
    return Result.tryAsync(() =>
      this.transactions.runInTransaction(async (tx) => {
        (await this.defaults.save(defaults, input.actorId, input.now, tx)).validator.throwsIfFailed();
        (await this.changes.append(change, tx)).validator.throwsIfFailed();
      }),
    );
  }

  private toOutput(defaults: ClubModeratorDefaults): Result<ClubModeratorDefaultsDTO> {
    return Result.ok({ delegable: defaults.entries(), ownerOnly: ClubModeratorDefaults.ownerOnly() });
  }
}
