'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Notice } from '@/shared/components/ui/notice.component';
import { Switch } from '@/shared/components/ui/switch';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { getErrorMessage } from '@/shared/i18n';
import { setGoalsEnabledAction } from '../data/goals.actions';

export type GoalsSettingsSectionProps = {
  enabled: boolean;
};

/**
 * "Metas de leitura" section in `/profile` (state 18 of `reading/estados-gerais.html`):
 * toggles annual reading goal visibility on `/library` and `/library/books`.
 */
export function GoalsSettingsSection({ enabled }: GoalsSettingsSectionProps) {
  const t = useTranslations('goals.settings');
  const router = useRouter();
  const headingId = useId();
  const descriptionId = useId();

  const [state, setState] = useState(() => ({ source: enabled, checked: enabled }));
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const savingRef = useRef(false);
  const requestSeqRef = useRef(0);

  if (state.source !== enabled) {
    setState({ source: enabled, checked: enabled });
  }

  // Next keeps pages mounted inside a hidden <Activity>; ignore stale in-flight answers on hide.
  useEffect(
    () => () => {
      requestSeqRef.current += 1;
      savingRef.current = false;
      setIsSaving(false);
      setErrors([]);
    },
    [],
  );

  const handleToggle = async (nextChecked: boolean) => {
    if (savingRef.current) return;

    const previousChecked = state.checked;
    const seq = ++requestSeqRef.current;
    savingRef.current = true;
    setIsSaving(true);
    setErrors([]);
    setState((current) => ({ ...current, checked: nextChecked }));

    const result = await Promise.resolve(setGoalsEnabledAction(nextChecked)).catch(() => null);
    if (seq !== requestSeqRef.current) return;

    savingRef.current = false;
    setIsSaving(false);

    if (result === null || !result.ok) {
      setState((current) => ({ ...current, checked: previousChecked }));
      setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
      return;
    }

    router.refresh();
  };

  return (
    <section aria-labelledby={headingId} className="surface-paper mt-4 rounded-sm p-5">
      <div className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {t('title')}
        </h2>
        <Switch
          checked={state.checked}
          disabled={isSaving}
          onCheckedChange={(checked) => void handleToggle(checked)}
          aria-labelledby={headingId}
          aria-describedby={descriptionId}
        />
      </div>
      <p id={descriptionId} className="mt-2 text-sm text-muted-foreground">
        {t('description')}
      </p>
      {errors.length > 0 ? (
        <Notice tone="error" className="mt-3">
          <p>{getErrorMessage({ errors })}</p>
        </Notice>
      ) : null}
    </section>
  );
}
