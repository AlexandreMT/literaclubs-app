'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ClubViewDTO } from '@literaclubs/club';
import { Button, buttonVariants } from '@/shared/components/ui/button';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { discardDraftAction } from '../data/club.actions';
import { CLUB_WIZARD_STEPS, clubWizardStepRoute, stepIndexOf } from '../data/club-wizard-route.util';

export type ClubDraftResumeProps = {
  draft: ClubViewDTO;
};

/**
 * `/clubs/new` with a draft open (`a-estados.html`, "Voltar à criação com um rascunho aberto"): one draft at a time,
 * so the person resumes it at the furthest step or discards it and starts over.
 */
export function ClubDraftResume({ draft }: ClubDraftResumeProps) {
  const t = useTranslations('club');
  const format = useFormatter();
  const router = useRouter();
  const [discarding, setDiscarding] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const date = format.dateTime(new Date(draft.updatedAt), { day: 'numeric', month: 'long' });
  const stoppedAt =
    draft.furthestStep === 'review'
      ? t('resume.stoppedAtReview', { date })
      : t('resume.stoppedAt', {
          number: stepIndexOf(draft.furthestStep) + 1,
          step: t(`steps.${clubStepOf(draft.furthestStep)}.title`),
          date,
        });

  const discard = async () => {
    if (discarding) return;
    setDiscarding(true);
    setErrors([]);
    const result = await discardDraftAction(draft.id).catch(() => null);
    setDiscarding(false);
    if (result?.ok) {
      router.push(clubWizardStepRoute('identity'));
      return;
    }
    setErrors(result?.errors ?? [DEFAULT_API_ERROR]);
  };

  return (
    <div className="mx-auto grid max-w-[34rem] gap-3 py-12 md:py-20">
      <Notice tone="wait" icon={Pencil}>
        <p>{t.rich('resume.title', { name: draft.name, b: (chunks) => <b>{chunks}</b> })}</p>
        <p>{stoppedAt}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={clubWizardStepRoute(clubStepOf(draft.furthestStep))} className={buttonVariants({ size: 'sm' })}>
            {t('resume.continue')}
          </Link>
          <Button type="button" variant="outline" size="sm" onClick={discard} disabled={discarding}>
            {discarding ? t('resume.discarding') : t('resume.discard')}
          </Button>
        </div>
      </Notice>
      {errors.length > 0 ? (
        <p role="alert" className="text-xs text-destructive">
          {getErrorMessage({ errors })}
        </p>
      ) : null}
    </div>
  );
}

function clubStepOf(step: string): (typeof CLUB_WIZARD_STEPS)[number] {
  return CLUB_WIZARD_STEPS[stepIndexOf(step)] ?? 'identity';
}
