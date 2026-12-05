'use client';

import { useMemo } from 'react';
import { X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Combobox } from '@/shared/components/ui/combobox';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { MAX_PROFILE_LANGUAGES } from '../data/location.schema';
import { languageOptions } from '../data/profile-display.util';

type LanguagePickerProps = {
  value: string[];
  onChange: (codes: string[]) => void;
};

/**
 * The chosen languages as removable chips (`.lc-tag`), in the chosen order, plus "Adicionar língua", which suggests
 * by the names in the active locale. A chosen language is not offered again, and none is past the limit.
 */
export function LanguagePicker({ value, onChange }: LanguagePickerProps) {
  const t = useTranslations('profile.location');
  const locale = useLocale();
  const options = useMemo(() => languageOptions(locale), [locale]);
  const labelOf = useMemo(() => new Map(options.map((option) => [option.value, option.label])), [options]);
  const available = useMemo(() => options.filter((option) => !value.includes(option.value)), [options, value]);

  return (
    <div className="grid gap-2">
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((code) => {
            const label = labelOf.get(code) ?? code;
            return (
              <li
                key={code}
                className="inline-flex items-center gap-1 rounded-sm bg-secondary py-1 pr-1 pl-2 text-xs text-secondary-foreground"
              >
                {label}
                <button
                  type="button"
                  aria-label={t('removeLanguage', { language: label.toLocaleLowerCase(locale) })}
                  onClick={() => onChange(value.filter((chosen) => chosen !== code))}
                  className={cn(
                    'inline-flex cursor-pointer items-center justify-center rounded-sm p-0.5 text-muted-foreground transition-[opacity,background-color,color] duration-150 hover:text-foreground',
                    FOCUS_CLASS,
                  )}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <Combobox
        options={available}
        onChange={(code) => onChange([...value, code])}
        placeholder={t('addLanguage')}
        aria-label={t('addLanguage')}
        disabled={value.length >= MAX_PROFILE_LANGUAGES}
      />
    </div>
  );
}
