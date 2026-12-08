'use client';

import { useTranslations } from 'next-intl';
import type { AddBookChoice } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/class-name.util';

export type ShelfChoiceProps = {
  onChoose: (choice: AddBookChoice) => void;
  disabled?: boolean;
  pendingChoice?: AddBookChoice | null;
  bookTitle?: string;
  className?: string;
};

const SHELF_CHOICES: readonly AddBookChoice[] = ['to_read', 'reading', 'read', 'wishlist'];

/** Inline shelf selector shown when adding a catalog or external book (state 2 of `reading/estados-gerais.html`). */
export function ShelfChoice({
  onChoose,
  disabled = false,
  pendingChoice = null,
  bookTitle,
  className,
}: ShelfChoiceProps) {
  const t = useTranslations('library.add');

  return (
    <div className={cn('mt-3', className)}>
      <p className="overline-label text-muted-foreground">{t('shelfLabel')}</p>
      <div
        role="group"
        aria-label={bookTitle ? t('shelfGroupLabel', { title: bookTitle }) : t('shelfLabel')}
        className="mt-2.5 flex flex-wrap gap-1.5"
      >
        {SHELF_CHOICES.map((choice) => (
          <Button
            key={choice}
            type="button"
            size="sm"
            variant={choice === 'to_read' ? 'default' : 'outline'}
            disabled={disabled}
            aria-busy={pendingChoice === choice || undefined}
            onClick={() => onChoose(choice)}
          >
            {t(`choices.${choice}`)}
          </Button>
        ))}
      </div>
    </div>
  );
}
