import { useTranslations } from 'next-intl';

/** What `/admin` shows while none of the person's permissions has an area in the panel yet. */
export function AdminPanelEmptyState() {
  const t = useTranslations('admin.empty');

  return (
    <div className="surface-paper mx-auto max-w-2xl rounded-sm px-6 py-8 text-center">
      <h2 className="text-lg">{t('title')}</h2>
      <p className="mx-auto mt-1.5 max-w-120 text-sm text-muted-foreground">{t('description')}</p>
    </div>
  );
}
