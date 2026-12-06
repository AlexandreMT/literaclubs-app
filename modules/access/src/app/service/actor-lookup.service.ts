import type { AccountDirectoryQuery } from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import type { ActorDTO } from '../dto';

/** Names the people behind changes, from one read of the directory. */
export class ActorLookup {
  private constructor(private readonly names: ReadonlyMap<string, string>) {}

  static async load(directory: AccountDirectoryQuery, ids: readonly (string | null)[]): Promise<Result<ActorLookup>> {
    const people = [...new Set(ids.filter((id): id is string => id !== null))];
    if (people.length === 0) return Result.ok(new ActorLookup(new Map()));
    const accounts = await directory.findByIds(people);
    if (accounts.isFailure) return Result.fail(accounts.errors!);
    return Result.ok(new ActorLookup(new Map(accounts.instance.map((account) => [account.id, account.name]))));
  }

  /** `null` (the system) stays `null`; a person the directory does not know keeps the id and loses the name. */
  of(id: string | null): ActorDTO {
    return id === null ? null : { id, name: this.names.get(id) ?? null };
  }
}
