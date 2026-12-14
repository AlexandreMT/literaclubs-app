'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ClubStep } from '@literaclubs/club';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { clubWizardStepRoute, CLUB_WIZARD_STEPS, stepIndexOf } from '../data/club-wizard-route.util';

export type ClubStepRailProps = {
  current: `${ClubStep}`;
  /** The furthest step the draft reached; `null` for a club not yet started. */
  furthestStep: string | null;
};

/**
 * The wizard's steps: the side rail on desktop (`.a-rail`), where steps up to the furthest one reached are links
 * and later ones are disabled, and the bar stepper on mobile (`.ex-stepper`), where only Voltar and Continuar move.
 */
export function ClubStepRail({ current, furthestStep }: ClubStepRailProps) {
  const t = useTranslations('club');
  const currentIndex = stepIndexOf(current);
  const furthestIndex = Math.max(furthestStep === null ? 0 : stepIndexOf(furthestStep), currentIndex);
  const currentTitle = t(`steps.${current}.title`);

  return (
    <>
      <nav aria-label={t('wizard.railLabel')} className="hidden min-[900px]:block">
        <p className="overline-label text-muted-foreground">{t('wizard.overline')}</p>
        <ol className="mt-4 grid gap-1 text-sm">
          {CLUB_WIZARD_STEPS.map((step, index) => {
            const isCurrent = index === currentIndex;
            const isDone = !isCurrent && index < furthestIndex;
            const isReview = step === 'review';
            const marker = (
              <span
                aria-hidden
                className={cn(
                  'inline-flex size-6 shrink-0 items-center justify-center rounded-full border font-display text-xs',
                  isDone && 'border-primary bg-primary text-primary-foreground',
                  isCurrent && 'step-current border-accent text-foreground',
                  !isDone && !isCurrent && 'border-border',
                )}
              >
                {isDone || isReview ? <Check className="size-3" strokeWidth={3} /> : index + 1}
              </span>
            );
            const content = (
              <>
                {marker}
                <span>{t(`steps.${step}.title`)}</span>
              </>
            );
            const rowClass = cn(
              'flex items-center gap-2.5 rounded-sm py-1.5',
              isCurrent ? 'font-semibold text-foreground' : 'text-muted-foreground',
            );
            return (
              <li key={step}>
                {index <= furthestIndex ? (
                  <Link
                    href={clubWizardStepRoute(step)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={cn(
                      rowClass,
                      'cursor-pointer transition-[opacity,background-color,color] duration-150 hover:text-foreground',
                      FOCUS_CLASS,
                    )}
                  >
                    {content}
                  </Link>
                ) : (
                  <span aria-disabled="true" className={cn(rowClass, 'cursor-not-allowed opacity-60')}>
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="flex items-center gap-3 text-xs text-muted-foreground min-[900px]:hidden">
        <div aria-hidden className="grid grid-cols-[repeat(5,1.75rem)] gap-1">
          {CLUB_WIZARD_STEPS.map((step, index) => (
            <span
              key={step}
              className={cn(
                'h-1 rounded-full',
                index === currentIndex ? 'bg-accent' : index < currentIndex ? 'bg-primary' : 'bg-muted',
              )}
            />
          ))}
        </div>
        <span>
          {current === 'review' ? currentTitle : t('wizard.stepper', { number: currentIndex + 1, title: currentTitle })}
        </span>
      </div>
    </>
  );
}
