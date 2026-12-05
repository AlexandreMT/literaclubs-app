'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ChevronDown, LogOut, Menu, UserRound } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { LocaleSwitcher } from '@/shared/components/ui/locale-switcher.component';
import { Sheet, SheetContent } from '@/shared/components/ui/sheet';
import { Separator } from '@/shared/components/ui/separator';
import { useShell } from '@/shared/hooks/shell.hook';
import { cn } from '@/shared/lib/class-name.util';
import Image from 'next/image';

export type AdminShellMenuItem = {
  /** Message key of the item label, e.g. `shell.adminPanel`. */
  labelKey: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
};

type AdminShellProps = {
  /** Left out, the shell draws no sidebar and no menu toggle; `brand` then sits in the top bar. */
  sidebar?: ReactNode;
  /** The logo for the top bar, shown only when there is no sidebar to hold it. */
  brand?: ReactNode;
  children: ReactNode;
  logoIcon?: ReactNode;
  logoText?: ReactNode;
  logoHref?: string;
  userName?: string;
  userEmail?: string;
  userAvatarUrl?: string | null;
  profileHref?: string;
  /** Extra links in the user menu, before "Perfil". */
  extraMenuItems?: AdminShellMenuItem[];
  onLogout?: () => void;
};

export function AdminShell({
  sidebar,
  brand,
  children,
  logoHref = '/dashboard',
  userName: userNameProp,
  userEmail = 'user@example.com',
  userAvatarUrl,
  profileHref = '/profile',
  extraMenuItems = [],
  onLogout,
}: AdminShellProps) {
  const router = useRouter();
  const t = useTranslations();
  const userName = userNameProp ?? t('shell.defaultUserName');
  const { isSidebarOpen, isMobile, setSidebarOpen, toggleSidebar } = useShell();
  const collapsed = !isMobile && !isSidebarOpen;
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const resolvedAvatarUrl = userAvatarUrl && failedAvatarUrl !== userAvatarUrl ? userAvatarUrl : null;

  void logoHref;

  return (
    <div className="h-screen overflow-hidden bg-background text-foreground">
      <div className="flex h-full">
        {sidebar ? (
          <>
            <aside
              className={cn(
                'relative hidden h-screen shrink-0 overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex lg:flex-col',
                collapsed ? 'w-18' : 'w-84 xl:w-88',
              )}
            >
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto">{sidebar}</div>
              </div>
            </aside>

            <Sheet open={isMobile && isSidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetContent
                side="left"
                className="w-[22rem] max-w-[95vw] overflow-hidden border-sidebar-border p-0 text-sidebar-foreground"
              >
                <div className="relative flex h-full min-h-0 flex-col bg-sidebar">
                  <div className="min-h-0 flex-1 overflow-y-auto">{sidebar}</div>
                </div>
              </SheetContent>
            </Sheet>
          </>
        ) : null}

        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur-sm md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {sidebar ? (
                <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label={t('shell.toggleSidebar')}>
                  <Menu className="size-5" />
                </Button>
              ) : (
                brand
              )}
            </div>

            <div className="flex items-center gap-2">
              <LocaleSwitcher />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('shell.userMenu')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full p-1 transition-[opacity,background-color,color] duration-150 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {resolvedAvatarUrl ? (
                      <Image
                        src={resolvedAvatarUrl}
                        alt={t('shell.avatarAlt', { name: userName })}
                        className="size-8 rounded-full border border-border object-cover"
                        onError={() => setFailedAvatarUrl(userAvatarUrl ?? null)}
                        width={32}
                        height={32}
                      />
                    ) : (
                      <span className="flex size-8 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground">
                        <UserRound className="size-4" />
                      </span>
                    )}

                    <span className="hidden min-w-0 flex-col items-start text-left md:flex">
                      <span className="max-w-35 truncate text-sm leading-4">{userName}</span>
                      <span className="max-w-35 truncate text-xs text-muted-foreground">{userEmail}</span>
                    </span>
                    <ChevronDown className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <div className="px-2 py-2">
                    <p className="truncate text-sm font-medium">{userName}</p>
                    <p className="truncate text-xs text-muted-foreground">{userEmail}</p>
                  </div>
                  <Separator className="my-1" />
                  {extraMenuItems.map(({ labelKey, href, icon: Icon }) => (
                    <DropdownMenuItem key={href} onSelect={() => router.push(href)}>
                      <Icon className="size-4" />
                      {t(labelKey)}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuItem onSelect={() => router.push(profileHref)}>
                    <UserRound className="size-4" />
                    {t('shell.profile')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onLogout} variant="destructive">
                    <LogOut className="size-4" />
                    {t('shell.logout')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main className="relative min-h-0 flex-1 overflow-y-auto p-4 md:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
