import type { AccountDirectoryQuery } from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import { RolePolicy, type RoleRecordDTO } from '../../role';
import type { RoleDetailDTO } from '../dto';
import { ActorLookup } from './actor-lookup.service';

/** Turns stored roles into what the screens show: the locks from the policy, the author named, the people counted. */
export class RoleDetailReader {
  constructor(private readonly directory: AccountDirectoryQuery) {}

  async detailsOf(records: readonly RoleRecordDTO[]): Promise<Result<RoleDetailDTO[]>> {
    const actors = await ActorLookup.load(
      this.directory,
      records.map((record) => record.updatedById),
    );
    if (actors.isFailure) return Result.fail(actors.errors!);
    const everyone = await this.everyoneCount(records);
    if (everyone.isFailure) return Result.fail(everyone.errors!);
    const active = await this.activeHolders(records);
    if (active.isFailure) return Result.fail(active.errors!);
    return Result.ok(
      records.map((record) => this.toDetail(record, actors.instance, everyone.instance, active.instance)),
    );
  }

  /**
   * The holders whose account is still active, asked of the directory as the team list does, so a role never counts
   * someone the team list leaves out (a removed account keeps its assignment row: access does not read auth's tables).
   */
  private async activeHolders(records: readonly RoleRecordDTO[]): Promise<Result<ReadonlySet<string>>> {
    const ids = [...new Set(records.flatMap((record) => record.holderIds))];
    const found = await this.directory.findByIds(ids);
    if (found.isFailure) return Result.fail(found.errors!);
    return Result.ok(new Set(found.instance.map((account) => account.id)));
  }

  /** Asked of the directory only when a role is held by every account, which no assignment row says. */
  private async everyoneCount(records: readonly RoleRecordDTO[]): Promise<Result<number>> {
    return records.some((record) => !RolePolicy.isAssignable(record.key)) ? this.directory.countActive() : Result.ok(0);
  }

  private toDetail(
    record: RoleRecordDTO,
    actors: ActorLookup,
    everyone: number,
    activeHolders: ReadonlySet<string>,
  ): RoleDetailDTO {
    const assignable = RolePolicy.isAssignable(record.key);
    return {
      ref: record.key ?? record.id,
      id: record.id,
      key: record.key,
      name: record.name,
      description: record.description,
      isSystem: record.isSystem,
      permissions: record.permissions,
      lockedPermissions: RolePolicy.lockedPermissions(record.key),
      unavailablePermissions: RolePolicy.unavailablePermissions(record.key),
      assignable,
      version: record.version,
      peopleCount: assignable ? record.holderIds.filter((id) => activeHolders.has(id)).length : everyone,
      updatedAt: record.updatedAt,
      updatedBy: actors.of(record.updatedById),
    };
  }
}
