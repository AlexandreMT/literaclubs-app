'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { StatePage } from '@/shared/template/state-page.component';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatePage title={t('errorPage.title')} description={t('errorPage.description')}>
      <Button asChild>
        <Link href="/">{t('errorPage.home')}</Link>
      </Button>
      <Button variant="outline" onClick={() => retry()}>
        {t('errorPage.retry')}
      </Button>
    </StatePage>
  );
}
