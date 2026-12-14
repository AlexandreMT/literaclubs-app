'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';

export type CharacterCounterProps = {
  length: number;
  max: number;
  className?: string;
};

/** "17/60" under a text field (`.ex-count`), the numbers in the locale ("112/1.000"). */
export function CharacterCounter({ length, max, className }: CharacterCounterProps) {
  const t = useTranslations('club.fields');
  const format = useFormatter();
  return (
    <p
      className={cn(
        'mt-1.5 shrink-0 text-right text-xs text-muted-foreground tabular-nums',
        length > max && 'text-destructive',
        className,
      )}
    >
      {t('counter', { count: format.number(length), max: format.number(max) })}
    </p>
  );
}
