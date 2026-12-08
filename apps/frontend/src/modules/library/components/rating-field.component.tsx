'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Globe, Lock, Star } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { Visibility } from '@literaclubs/library';
import { Button } from '@/shared/components/ui/button';
import { FormErrorMessage } from '@/shared/components/ui/form-error-message';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { rateReadingAction } from '../data/library.actions';
import { RATING_VALUES, type VisibilityValue } from '../data/quote.schema';
import { VisibilityChoice } from './visibility-choice.component';

export type RatingFieldProps = {
  readingId: string;
  readingNumber: number;
  rating?: number;
  ratingVisibility?: `${Visibility}`;
};

/**
 * `"Sua nota nesta leitura"` block inside `ReadingBlock` (`a-livro.html` + state 8 of `a-estados.html`):
 * ink 1–5 star rating with clear button (`rating: null`) and `Popover`-backed `VisibilityChoice`
 * (`private` default / `public`), guarded against stale async responses and `<Activity>` hiding.
 */
export function RatingField({ readingId, readingNumber, rating, ratingVisibility = 'private' }: RatingFieldProps) {
  const t = useTranslations('library.rating');
  const tBook = useTranslations('library.book');
  const format = useFormatter();
  const router = useRouter();

  const sourceKey = `${readingId}:${rating ?? ''}:${ratingVisibility}`;
  const [state, setState] = useState<{
    sourceKey: string;
    rating: number | undefined;
    visibility: VisibilityValue;
  }>(() => ({
    sourceKey,
    rating,
    visibility: ratingVisibility,
  }));
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingRef = useRef(false);
  const requestSeqRef = useRef(0);

  if (state.sourceKey !== sourceKey) {
    setState({ sourceKey, rating, visibility: ratingVisibility });
    setVisibilityOpen(false);
    setError(null);
  }

  // Next keeps pages mounted inside a hidden <Activity>; close popovers and ignore stale responses on hide or reading switch.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      pendingRef.current = false;
      setIsSaving(false);
      setVisibilityOpen(false);
      setError(null);
    },
    [readingId],
  );

  const submitRating = async (nextRating: number | null, nextVisibility: VisibilityValue) => {
    if (pendingRef.current) return;

    const seq = ++requestSeqRef.current;
    pendingRef.current = true;
    setIsSaving(true);
    setError(null);

    const result = await Promise.resolve(
      rateReadingAction(readingId, { rating: nextRating, visibility: nextVisibility }),
    ).catch(() => null);

    if (seq !== requestSeqRef.current) return;

    pendingRef.current = false;
    setIsSaving(false);

    if (result === null || !result.ok) {
      setError(getErrorMessage(result === null ? { errors: [DEFAULT_API_ERROR] } : { errors: result.errors }));
      return;
    }

    setState((prev) => ({
      ...prev,
      rating: nextRating === null ? undefined : nextRating,
      visibility: nextVisibility,
    }));
    setVisibilityOpen(false);
    router.refresh();
  };

  const handleVisibilityChange = (nextVisibility: VisibilityValue) => {
    if (isSaving) return;
    if (nextVisibility === state.visibility) {
      setVisibilityOpen(false);
      return;
    }
    void submitRating(state.rating ?? null, nextVisibility);
  };

  const handleStarKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentValue: number) => {
    if (isSaving) return;
    const min = RATING_VALUES[0] ?? 1;
    const max = RATING_VALUES[RATING_VALUES.length - 1] ?? 5;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      void submitRating(Math.min(max, currentValue + 1), state.visibility);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      void submitRating(Math.max(min, currentValue - 1), state.visibility);
    }
  };

  const readingName = tBook('readingName', { number: readingNumber });

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="overline-label text-muted-foreground">{t('title')}</span>

        <Popover
          open={visibilityOpen}
          onOpenChange={(next) => {
            if (!next && isSaving) return;
            setVisibilityOpen(next);
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={isSaving}
              aria-label={t('visibilityLabel', { visibility: state.visibility })}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-sm py-0.5 text-xs text-muted-foreground transition-[opacity,background-color,color] duration-150 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60',
                FOCUS_CLASS,
              )}
            >
              {state.visibility === 'public' ? (
                <>
                  <Globe className="size-3.5 shrink-0" aria-hidden />
                  <span>{t('publicBadge')}</span>
                </>
              ) : (
                <>
                  <Lock className="size-3.5 shrink-0" aria-hidden />
                  <span>{t('privateBadge')}</span>
                </>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-3">
            <VisibilityChoice value={state.visibility} onChange={handleVisibilityChange} disabled={isSaving} compact />
          </PopoverContent>
        </Popover>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <div role="radiogroup" aria-label={t('groupLabel', { readingName })} className="inline-flex gap-0.5">
          {RATING_VALUES.map((star) => {
            const filled = state.rating !== undefined && star <= state.rating;
            return (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={filled}
                aria-label={format.number(star)}
                disabled={isSaving}
                onClick={() => void submitRating(star, state.visibility)}
                onKeyDown={(event) => handleStarKeyDown(event, star)}
                className={cn(
                  'inline-flex cursor-pointer rounded-sm p-0.5 transition-[opacity,background-color,color] duration-150 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60',
                  FOCUS_CLASS,
                  filled ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <Star
                  className={cn('size-[1.375rem] stroke-[1.5]', filled ? 'fill-current' : 'fill-none')}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>

        {state.rating !== undefined ? (
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={isSaving}
            onClick={() => void submitRating(null, state.visibility)}
            className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
          >
            {t('clear')}
          </Button>
        ) : null}
      </div>

      {state.rating === undefined ? <p className="mt-1.5 text-xs text-muted-foreground">{t('emptyHint')}</p> : null}

      {error ? <FormErrorMessage className="mt-1.5">{error}</FormErrorMessage> : null}
    </div>
  );
}
