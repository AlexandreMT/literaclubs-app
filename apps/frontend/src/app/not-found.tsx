import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/shared/components/ui/button';
import { StatePage } from '@/shared/template/state-page.component';

export default async function NotFound() {
  const t = await getTranslations();

  return (
    <StatePage title={t('notFound.title')} description={t('notFound.description')}>
      <Button asChild>
        <Link href="/">{t('notFound.home')}</Link>
      </Button>
    </StatePage>
  );
}
