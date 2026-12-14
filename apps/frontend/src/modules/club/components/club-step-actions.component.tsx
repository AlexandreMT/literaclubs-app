'use client';

import Link from 'next/link';
import { Check, CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/class-name.util';
import { QUIET_LINK_CLASS } from '@/shared/template';

export type ClubStepActionsProps = {
  /** What sits left of the main button: "Rascunho salvo", a "Voltar" link, or "Cancelar" back to the review. */
  leading: { kind: 'saved' } | { kind: 'back'; href: string } | { kind: 'cancel'; onCancel: () => void } | null;
  primaryLabel: string;
  saving: boolean;
  /** A failed save: the error replaces the leading item and the main button retries. */
  failed: { message: string | null } | null;
  onRetry: () => void;
  disabled?: boolean;
};

/** The foot of a wizard step (`.ex-step-actions`): the main button is the form's submit. */
export function ClubStepActions({ leading, primaryLabel, saving, failed, onRetry, disabled }: ClubStepActionsProps) {
  const t = useTranslations('club.wizard');

  return (
    <div className="mt-8">
      <div className="flex items-center justify-between gap-4">
        {failed !== null ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-destructive">
            <CircleAlert className="size-3.5" aria-hidden />
            {t('saveFailed')}
          </span>
        ) : leading?.kind === 'saved' ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Check className="size-3.5 text-primary" strokeWidth={2.5} aria-hidden />
            {t('saved')}
          </span>
        ) : leading?.kind === 'back' ? (
          <Link href={leading.href} className={cn(QUIET_LINK_CLASS, 'rounded-sm text-sm')}>
            {t('back')}
          </Link>
        ) : leading?.kind === 'cancel' ? (
          <button type="button" onClick={leading.onCancel} className={cn(QUIET_LINK_CLASS, 'rounded-sm text-sm')}>
            {t('cancel')}
          </button>
        ) : (
          <span />
        )}

        {failed !== null ? (
          <Button type="button" size="tall" onClick={onRetry} disabled={saving}>
            {saving ? t('saving') : t('retry')}
          </Button>
        ) : (
          <Button type="submit" size="tall" disabled={saving || disabled}>
            {saving ? t('saving') : primaryLabel}
          </Button>
        )}
      </div>
      {failed?.message ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {failed.message}
        </p>
      ) : null}
    </div>
  );
}
