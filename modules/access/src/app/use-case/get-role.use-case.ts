import type { AccountDirectoryQuery } from '@literaclubs/account';
import { Result, type UseCase } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import type { RoleQuery, RoleRecordDTO } from '../../role';
import type { RoleDetailDTO } from '../dto';
import { RoleDetailReader } from '../service';

export interface GetRoleInput {
  /** The key of a system role or the id of a team role. */
  roleRef: string;
}

/** One active role, by ref. A deleted role is not found. */
export class GetRole implements UseCase<GetRoleInput, RoleDetailDTO> {
  private readonly details: RoleDetailReader;

  constructor(
    private readonly roles: RoleQuery,
    directory: AccountDirectoryQuery,
  ) {
    this.details = new RoleDetailReader(directory);
  }

  async execute(input: GetRoleInput): Promise<Result<RoleDetailDTO>> {
    const record = await this.loadRecord(input.roleRef);
    if (record.isFailure) return Result.fail(record.errors!);
    const details = await this.details.detailsOf([record.instance]);
    if (details.isFailure) return Result.fail(details.errors!);
    return Result.ok(details.instance[0]);
  }

  private async loadRecord(ref: unknown): Promise<Result<RoleRecordDTO>> {
    // An empty ref is refused before the query, which could take it for "make up an id".
    if (typeof ref !== 'string' || ref.trim() === '') return Result.fail(AccessErrors.ROLE_NOT_FOUND);
    const found = await this.roles.findRecordByRef(ref.trim());
    if (found.isFailure) return Result.fail(found.errors!);
    return found.instance ? Result.ok(found.instance) : Result.fail(AccessErrors.ROLE_NOT_FOUND);
  }
}
