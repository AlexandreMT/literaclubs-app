import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { AppLocale as AppLocaleVO, resolveAppLocale } from '@literaclubs/shared';
import { DEFAULT_LOCALE, DISPLAY_TIME_ZONE, LOCALE_COOKIE, type AppLocale } from './locales';
import { MESSAGES } from './messages';

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const cookieLocale = AppLocaleVO.tryCreate(cookieStore.get(LOCALE_COOKIE)?.value);

  let locale: AppLocale;
  if (cookieLocale.isOk) {
    locale = cookieLocale.instance.value;
  } else {
    const acceptLanguage = (await headers()).get('accept-language');
    locale = resolveAppLocale(acceptLanguage, DEFAULT_LOCALE);
  }

  return { locale, timeZone: DISPLAY_TIME_ZONE, messages: MESSAGES[locale] };
});
