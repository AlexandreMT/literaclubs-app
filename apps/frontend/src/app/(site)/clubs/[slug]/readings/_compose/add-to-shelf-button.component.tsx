'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { addSearchResultAction } from '@/app/(site)/library/_compose/add-book.actions';
import { Button } from '@/shared/components/ui/button';
import { getMessage } from '@/shared/i18n';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';

/** Adds the reading's book to the person's "A ler" shelf, then reloads the page so the card shows its status. */
export function AddToShelfButton({ workId }: { workId: string }) {
  const t = useTranslations('club.reading.page.shelf');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function add() {
    setError(null);
    startTransition(async () => {
      const result = await addSearchResultAction({ row: { workId }, choice: 'to_read' });
      if (result.ok) {
        router.refresh();
        return;
      }
      setError(getMessage(result.errors[0] ?? DEFAULT_API_ERROR));
    });
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="mt-2" disabled={pending} onClick={add}>
        {t('add')}
      </Button>
      {error !== null ? (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}
