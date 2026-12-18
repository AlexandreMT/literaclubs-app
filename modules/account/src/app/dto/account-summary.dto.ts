import type { AppLocaleCode } from '@literaclubs/shared';

// What other modules read about an account through AccountDirectoryQuery; createdAt is ISO 8601 in UTC.
export type AccountSummaryDTO = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  locale: AppLocaleCode;
};
