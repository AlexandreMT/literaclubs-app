import type { AccountDirectoryQuery, AccountSummaryDTO } from '@literaclubs/account';
import { Result, type UseCase } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import type { AccountLookupDTO } from '../dto';
import type { TeamQuery } from '../provider';
import { RoleOrder } from '../service';

export interface LookUpAccountInput {
  email: unknown;
}

/** Finds the account behind an e-mail and the roles it holds now, before someone gives it another one. */
export class LookUpAccount implements UseCase<LookUpAccountInput, AccountLookupDTO> {
  constructor(
    private readonly directory: AccountDirectoryQuery,
    private readonly team: TeamQuery,
  ) {}

  async execute(input: LookUpAccountInput): Promise<Result<AccountLookupDTO>> {
    const account = await this.findAccount(input.email);
    if (account.isFailure) return Result.fail(account.errors!);
    const held = await this.team.rolesOf(account.instance.id);
    if (held.isFailure) return Result.fail(held.errors!);
    const roles = held.instance.map((assignment) => assignment.role).sort(RoleOrder.compare);
    return Result.ok({ account: account.instance, roles });
  }

  private async findAccount(email: unknown): Promise<Result<AccountSummaryDTO>> {
    if (typeof email !== 'string' || email.trim() === '') return Result.fail(AccessErrors.ACCOUNT_NOT_FOUND);
    const found = await this.directory.findByEmail(email);
    if (found.isFailure) return Result.fail(found.errors!);
    return found.instance ? Result.ok(found.instance) : Result.fail(AccessErrors.ACCOUNT_NOT_FOUND);
  }
}
