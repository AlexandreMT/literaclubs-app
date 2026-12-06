import { Result } from '@literaclubs/shared';
import type { AccountDirectoryQuery, AccountSummaryDTO } from '@literaclubs/account';

export class FakeAccountDirectoryQuery implements AccountDirectoryQuery {
  readonly accounts = new Map<string, AccountSummaryDTO>();
  /** Test helper: overrides the count of active accounts, which the scenario's few people could not stand in for. */
  activeCount: number | null = null;

  add(account: AccountSummaryDTO): void {
    this.accounts.set(account.id, account);
  }

  async findByIds(ids: readonly string[]): Promise<Result<AccountSummaryDTO[]>> {
    return Result.ok(ids.flatMap((id) => this.accounts.get(id) ?? []));
  }

  async findByEmail(email: string): Promise<Result<AccountSummaryDTO | null>> {
    const wanted = email.trim().toLowerCase();
    return Result.ok([...this.accounts.values()].find((account) => account.email === wanted) ?? null);
  }

  async searchAmong(ids: readonly string[], term: string): Promise<Result<AccountSummaryDTO[]>> {
    const needle = term.toLowerCase();
    const matches = ids
      .flatMap((id) => this.accounts.get(id) ?? [])
      .filter((account) => account.name.toLowerCase().includes(needle) || account.email.toLowerCase().includes(needle));
    return Result.ok(matches);
  }

  async countActive(): Promise<Result<number>> {
    return Result.ok(this.activeCount ?? this.accounts.size);
  }
}
