import type { AccountSummaryDTO } from '@literaclubs/auth';
import type { RoleRefDTO } from '../../role';

export type AccountLookupDTO = { account: AccountSummaryDTO; roles: RoleRefDTO[] };
