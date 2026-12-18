import { Result } from '@literaclubs/shared';
import type { AccountDirectoryQuery, AccountSummaryDTO } from '@literaclubs/account';

/** Only `findByIds` answers; the views never search the directory. */
export class FakeAccountDirectoryQuery implements AccountDirectoryQuery {
  readonly accounts = new Map<string, AccountSummaryDTO>();

  add(id: string, name: string): void {
    this.accounts.set(id, {
      id,
      name,
      email: `${id.slice(0, 8)}@example.com`,
      createdAt: '2026-01-01T00:00:00.000Z',
      locale: 'pt-BR',
    });
  }

  async findByIds(ids: readonly string[]): Promise<Result<AccountSummaryDTO[]>> {
    return Result.ok(ids.flatMap((id) => this.accounts.get(id) ?? []));
  }

  async findByEmail(): Promise<Result<AccountSummaryDTO | null>> {
    return Result.ok(null);
  }

  async searchAmong(): Promise<Result<AccountSummaryDTO[]>> {
    return Result.ok([]);
  }

  async countActive(): Promise<Result<number>> {
    return Result.ok(this.accounts.size);
  }
}
