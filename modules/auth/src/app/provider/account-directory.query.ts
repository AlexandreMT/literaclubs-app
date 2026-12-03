import { Result } from '@literaclubs/shared';
import { AccountSummaryDTO } from '../dto';

// The only way other modules read accounts (names, e-mails, counts). Soft-deleted accounts never appear.
export interface AccountDirectoryQuery {
  findByIds(ids: readonly string[]): Promise<Result<AccountSummaryDTO[]>>;
  // The e-mail is normalized with the Email VO; an invalid e-mail answers ok(null).
  findByEmail(email: string): Promise<Result<AccountSummaryDTO | null>>;
  // Name or e-mail contains the term (case-insensitive), looking only among the given ids.
  searchAmong(ids: readonly string[], term: string): Promise<Result<AccountSummaryDTO[]>>;
  countActive(): Promise<Result<number>>;
}
