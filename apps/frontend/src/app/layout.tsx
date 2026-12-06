import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import { themeClassName } from '@/app/theme';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import { pickClientMessages } from '@/i18n/messages';
import { SessionUserProvider } from '@/modules/account';
import { getSessionUser } from '@/modules/account/data/session';
import { Toaster } from '@/shared/components/ui/toaster';
import './globals.css';

// The locale comes from the NEXT_LOCALE cookie, so routes render per request (blocking under Cache Components).
export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('metadata.title') };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const messages = pickClientMessages(await getMessages());

  return (
    <html lang={await getLocale()} className={themeClassName}>
      <body className="antialiased">
        <NextIntlClientProvider messages={messages} timeZone={DISPLAY_TIME_ZONE}>
          <SessionUserProvider user={user}>{children}</SessionUserProvider>
          <Toaster />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
