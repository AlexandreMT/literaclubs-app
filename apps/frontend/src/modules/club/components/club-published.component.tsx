'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/class-name.util';
import { clubRoute } from '@/shared/routes.constant';
import { QUIET_LINK_CLASS } from '@/shared/template';
import { CLUB_COPIED_FEEDBACK_MS, CLUB_PUBLIC_HOST } from '../data/club.constant';

export type ClubPublishedProps = {
  name: string;
  slug: string;
};

/**
 * After publishing (`a-etapas.html`, "6 · Publicado"): the club is open, its link with "Copiar", and the next steps,
 * shown but disabled with "Em breve" until those features exist. "Ir para o clube" sits in the bar.
 */
export function ClubPublished({ name, slug }: ClubPublishedProps) {
  const t = useTranslations('club.published');
  const linkId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const link = `${CLUB_PUBLIC_HOST}${clubRoute(slug)}`;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), CLUB_COPIED_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Without clipboard access the link is selected, ready for the person to copy it.
      inputRef.current?.select();
    }
  };

  const nextSteps = [
    { key: 'firstReading', title: t('firstReading.title'), hint: t('firstReading.hint') },
    { key: 'invite', title: t('invite.title'), hint: t('invite.hint') },
  ];

  return (
    <div className="mx-auto max-w-6xl px-5">
      <div className="flex h-14 items-center justify-end">
        <Link href={clubRoute(slug)} className={cn(QUIET_LINK_CLASS, 'rounded-sm text-sm')}>
          {t('goToClub')}
        </Link>
      </div>

      <div className="mx-auto max-w-[30rem] pt-10 pb-16 text-center">
        <span className="inline-flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
          <BookOpen className="size-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-3xl">{t.rich('heading', { name, em: (chunks) => <em>{chunks}</em> })}</h1>
        <p className="mt-2 text-muted-foreground">{t('lead')}</p>

        <div className="mt-6 text-left">
          <label htmlFor={linkId} className="overline-label text-muted-foreground">
            {t('linkLabel')}
          </label>
          <div className="mt-2 flex">
            <Input
              ref={inputRef}
              id={linkId}
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
              className="rounded-r-none text-sm"
            />
            <Button type="button" onClick={() => void copy()} className="shrink-0 rounded-l-none">
              {copied ? t('copied') : t('copy')}
            </Button>
          </div>
        </div>

        <div className="mt-8 grid gap-2 text-left">
          {nextSteps.map((step) => (
            <button
              key={step.key}
              type="button"
              disabled
              className="surface-paper flex w-full items-center justify-between gap-4 rounded-sm px-5 py-4 text-left disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>
                <b className="block font-semibold">{step.title}</b>
                <span className="text-xs text-muted-foreground">{step.hint}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="rounded-sm bg-secondary px-2 py-1 text-xs text-secondary-foreground">{t('soon')}</span>
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
