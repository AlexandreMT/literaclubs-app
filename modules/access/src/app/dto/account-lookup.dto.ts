import type { AccountSummaryDTO } from '@literaclubs/account';
import type { RoleRefDTO } from '../../role';

export type AccountLookupDTO = { account: AccountSummaryDTO; roles: RoleRefDTO[] };
