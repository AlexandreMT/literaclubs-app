'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Languages } from 'lucide-react';
import { toast } from 'sonner';
import { setLocale } from '@/i18n/locale.actions';
import { LOCALES } from '@/i18n/locales';
import { Button } from '@/shared/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';

/** Language name written in that language itself (e.g. "English" for en). */
function languageName(locale: string): string {
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

type LocaleSwitcherProps = {
  className?: string;
  /** Always display the active language label (e.g. inside the mobile navigation drawer). */
  showLabel?: boolean;
};

/**
 * Language switcher. Renders nothing while the project has a single locale, so
 * adding a language (config-i18n) needs no component change.
 */
export function LocaleSwitcher({ className, showLabel = false }: LocaleSwitcherProps) {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (LOCALES.length < 2) return null;

  function handleSelect(locale: string) {
    if (locale === currentLocale) return;

    startTransition(async () => {
      const result = await setLocale(locale);
      if (result.ok) {
        router.refresh();
      } else {
        toast.error(getErrorMessage({ errors: result.errors }, { locale: currentLocale }));
      }
    });
  }

  const label = t('components.localeSwitcher.label');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={cn('gap-2', className)}
          disabled={isPending}
          aria-label={`${label}: ${languageName(currentLocale)}`}
        >
          <Languages className="size-4" />
          <span className={cn(!showLabel && 'hidden sm:inline')}>{languageName(currentLocale)}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {LOCALES.map((locale) => (
          <DropdownMenuCheckboxItem
            key={locale}
            lang={locale}
            checked={locale === currentLocale}
            onSelect={() => handleSelect(locale)}
          >
            {languageName(locale)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
