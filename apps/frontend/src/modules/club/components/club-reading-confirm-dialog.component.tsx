'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/components/ui/dialog';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import type { ClubReadingActionResult } from '../data/club-reading.actions';
import { clubReadingErrorMessage } from '../data/club-reading-error.util';
import { formatDocumentSize } from '../data/club-reading-schedule.util';
import { useReadingDates } from '../hooks/use-reading-dates';

export type ClubReadingConfirmDialogProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description: string;
  confirmLabel: string;
  pendingLabel: string;
  cancelLabel: string;
  /** `destructive` for a removal; `default` for a conclusion. */
  tone: 'default' | 'destructive';
  onConfirm(): Promise<ClubReadingActionResult<unknown>>;
  /** Called after a confirmed success, once the dialog has closed and reset. */
  onDone(): void;
};

/**
 * The question before an action that cannot be undone ("Remover etapa", "Concluir leitura", "Remover leitura").
 * A refusal stays in the dialog with the translated code; success closes and resets it, and so does leaving the
 * page (it may stay mounted and hidden).
 */
export function ClubReadingConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  tone,
  onConfirm,
  onDone,
}: ClubReadingConfirmDialogProps) {
  const locale = useLocale();
  const dates = useReadingDates();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sequenceRef = useRef(0);
  const onOpenChangeRef = useRef(onOpenChange);

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  useEffect(
    () => () => {
      sequenceRef.current += 1;
      onOpenChangeRef.current(false);
    },
    [],
  );

  const reset = () => {
    sequenceRef.current += 1;
    setPending(false);
    setError(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (pending) return;
    reset();
    onOpenChange(next);
  };

  const confirm = async () => {
    if (pending) return;
    const sequence = ++sequenceRef.current;
    setPending(true);
    setError(null);
    const result = await onConfirm().catch(() => null);
    if (sequence !== sequenceRef.current) return;
    if (result === null || !result.ok) {
      setPending(false);
      setError(
        clubReadingErrorMessage(result ?? { errors: [DEFAULT_API_ERROR], details: [] }, {
          date: dates.day,
          size: (bytes) => formatDocumentSize(bytes, locale),
        }),
      );
      return;
    }
    reset();
    onOpenChange(false);
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent role="alertdialog" className="max-w-md">
        <DialogTitle className="text-xl">{title}</DialogTitle>
        <DialogDescription className="mt-2">{description}</DialogDescription>
        {error !== null ? (
          <Notice tone="error" className="mt-4">
            <p>{error}</p>
          </Notice>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={tone === 'destructive' ? 'destructive' : 'default'}
            onClick={confirm}
            disabled={pending}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
