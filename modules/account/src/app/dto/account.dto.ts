import type { AppLocaleCode } from '@literaclubs/shared';

export type AccountDTO = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  locale: AppLocaleCode;
};
