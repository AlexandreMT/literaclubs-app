import type { AccountDirectoryQuery } from '@literaclubs/account';
import { Result, type UseCase } from '@literaclubs/shared';
import type { RoleQuery } from '../../role';
import type { RoleDetailDTO } from '../dto';
import { RoleDetailReader, RoleOrder } from '../service';

/** Every active role for the roles screen: system roles first, in their fixed order, then team roles by name. */
export class ListRoles implements UseCase<void, RoleDetailDTO[]> {
  private readonly details: RoleDetailReader;

  constructor(
    private readonly roles: RoleQuery,
    directory: AccountDirectoryQuery,
  ) {
    this.details = new RoleDetailReader(directory);
  }

  async execute(): Promise<Result<RoleDetailDTO[]>> {
    const records = await this.roles.list();
    if (records.isFailure) return Result.fail(records.errors!);
    const details = await this.details.detailsOf(records.instance);
    if (details.isFailure) return Result.fail(details.errors!);
    return Result.ok([...details.instance].sort(RoleOrder.compare));
  }
}
