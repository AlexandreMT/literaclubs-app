'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AppLogo } from '@/shared/components/branding/app-logo.component';
import { Button } from '@/shared/components/ui/button';
import { LocaleSwitcher } from '@/shared/components/ui/locale-switcher.component';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/shared/components/ui/sheet';
import { cn } from '@/shared/lib/class-name.util';
import { SIGN_IN_ROUTE, SIGN_UP_ROUTE } from '@/shared/routes.constant';
import { FOCUS_CLASS, QUIET_LINK_CLASS, SITE_NAV_LINKS, SITE_ROUTES } from './site-navigation.constant';

type SiteHeaderProps = {
  isSignedIn: boolean;
  signOutAction: () => Promise<void>;
  adminPanelHref?: string;
};

export function SiteHeader({ isSignedIn, signOutAction, adminPanelHref }: SiteHeaderProps) {
  const t = useTranslations('siteHeader');
  const pathname = usePathname();

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const secondary = isSignedIn
    ? { href: SITE_ROUTES.profile, label: t('profile') }
    : { href: SIGN_IN_ROUTE, label: t('signIn') };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 lg:gap-8">
        <Link href="/" className={cn('shrink-0 cursor-pointer', FOCUS_CLASS)}>
          <AppLogo size="md" />
        </Link>

        <nav aria-label={t('navLabel')} className="hidden items-center gap-4 text-sm md:flex lg:gap-6">
          {SITE_NAV_LINKS.map((link) => {
            const current = isCurrent(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? 'page' : undefined}
                className={cn(QUIET_LINK_CLASS, 'whitespace-nowrap', current && 'text-foreground')}
              >
                {t(`nav.${link.labelKey}`)}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-3 text-sm">
          {isSignedIn && adminPanelHref && (
            <Link href={adminPanelHref} className={cn(QUIET_LINK_CLASS, 'hidden sm:inline')}>
              {t('adminPanel')}
            </Link>
          )}
          <Link href={secondary.href} className={cn(QUIET_LINK_CLASS, 'hidden sm:inline')}>
            {secondary.label}
          </Link>
          {isSignedIn ? (
            <>
              <Button asChild className="hidden sm:inline-flex">
                <Link href={SITE_ROUTES.library}>{t('library')}</Link>
              </Button>
              <form action={signOutAction} className="hidden sm:block">
                <button type="submit" className={QUIET_LINK_CLASS}>
                  {t('signOut')}
                </button>
              </form>
            </>
          ) : (
            <Button asChild>
              <Link href={SIGN_UP_ROUTE}>{t('signUp')}</Link>
            </Button>
          )}

          <LocaleSwitcher />

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t('openMenu')} className="md:hidden">
                <Menu aria-hidden className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" aria-describedby={undefined}>
              <SheetTitle>{t('menuTitle')}</SheetTitle>
              <div className="mt-6 flex flex-col gap-4">
                {SITE_NAV_LINKS.map((link) => (
                  <SheetClose asChild key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={isCurrent(link.href) ? 'page' : undefined}
                      className={cn(QUIET_LINK_CLASS, isCurrent(link.href) && 'text-foreground')}
                    >
                      {t(`nav.${link.labelKey}`)}
                    </Link>
                  </SheetClose>
                ))}
                {isSignedIn && adminPanelHref && (
                  <SheetClose asChild>
                    <Link href={adminPanelHref} className={QUIET_LINK_CLASS}>
                      {t('adminPanelFull')}
                    </Link>
                  </SheetClose>
                )}
                <SheetClose asChild>
                  <Link href={secondary.href} className={QUIET_LINK_CLASS}>
                    {secondary.label}
                  </Link>
                </SheetClose>
                {isSignedIn && (
                  <>
                    <SheetClose asChild>
                      <Link href={SITE_ROUTES.library} className={QUIET_LINK_CLASS}>
                        {t('library')}
                      </Link>
                    </SheetClose>
                    <form action={signOutAction}>
                      <button type="submit" className={QUIET_LINK_CLASS}>
                        {t('signOut')}
                      </button>
                    </form>
                  </>
                )}
                <div className="border-t border-border pt-4">
                  <LocaleSwitcher showLabel />
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
