'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { RefreshCw } from 'lucide-react';
import { RolesPageHead } from '@/modules/access';
import { Button } from '@/shared/components/ui/button';
import { Notice } from '@/shared/components/ui/notice.component';

/** "Erro ao carregar": the rest of the panel stays; "Tentar de novo" fetches the list again. */
export default function RolesError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations('access.roles.loadError');

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <RolesPageHead current="roles" />
      <Notice tone="error" className="mt-6">
        <p>{t('title')}</p>
        <p>{t('description')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => retry()}>
            <RefreshCw className="size-3.5" aria-hidden />
            {t('retry')}
          </Button>
        </div>
      </Notice>
    </>
  );
}
