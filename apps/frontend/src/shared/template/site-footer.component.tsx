import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/shared/components/ui/locale-switcher.component';
import { LEGAL_LINKS, QUIET_LINK_CLASS } from './site-navigation.constant';

export function SiteFooter() {
  const t = useTranslations('siteFooter');

  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-10 text-sm text-muted-foreground">
        <p className="font-display text-base text-foreground">{t('brand')}</p>
        <p className="max-w-xl">{t('disclaimer')}</p>
        <nav aria-label={t('legalLabel')} className="mt-3 flex flex-wrap gap-4">
          {LEGAL_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className={QUIET_LINK_CLASS}>
              {t(`links.${link.labelKey}`)}
            </Link>
          ))}
        </nav>
        <LocaleSwitcher />
      </div>
    </footer>
  );
}
