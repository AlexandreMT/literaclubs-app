'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Info, Lock } from 'lucide-react';
import type { ClubModeratorDefaultsDTO } from '@literaclubs/access';
import type { ClubPermission } from '@literaclubs/shared';
import { DEFAULT_API_ERROR } from '@/modules/account/data/auth.constant';
import { Button } from '@/shared/components/ui/button';
import { Notice } from '@/shared/components/ui/notice.component';
import { Switch } from '@/shared/components/ui/switch';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { saveClubModeratorDefaultsAction } from '../data/access.actions';
import { changedDefaults, enabledChangesOf, knownDefaults, type ClubDefaultsDraft } from '../data/club-defaults.util';
import { useLeaveGuard } from '../data/use-leave-guard';
import { LeaveDraftDialog } from './leave-draft-dialog.component';
import { AccessTag } from './permission-flag-tag.component';

const PAGE_PATH = '/admin/roles/club-moderators';

/** The defaults read from the server (`source`, to notice a refresh), the ones shown as saved, and the touched switches. */
type FormState = { source: ClubModeratorDefaultsDTO; saved: ClubModeratorDefaultsDTO; draft: ClubDefaultsDraft };

/**
 * "Moderação de clubes" (M1): the permissions a newly appointed club moderator starts with. The switches
 * change only the screen until "Salvar padrão"; the saved defaults reach future appointments only.
 */
export function ClubModeratorDefaultsForm({ defaults }: { defaults: ClubModeratorDefaultsDTO }) {
  const t = useTranslations('access.clubModerators');
  const router = useRouter();
  const [state, setState] = useState<FormState>(() => ({
    source: defaults,
    saved: knownDefaults(defaults),
    draft: {},
  }));
  const [errors, setErrors] = useState<string[]>([]);
  const [isSaving, startSaving] = useTransition();

  // A newer read (the refresh after saving) becomes the saved defaults; switches that still differ stay changed.
  if (state.source !== defaults) {
    const saved = knownDefaults(defaults);
    setState({ source: defaults, saved, draft: enabledChangesOf(saved, state.draft) });
  }

  const { saved, draft } = state;
  const changed = changedDefaults(saved, draft);
  const isDirty = changed.length > 0;
  const guard = useLeaveGuard(isDirty, PAGE_PATH);

  const toggle = (permission: ClubPermission, enabled: boolean) =>
    setState((current) => ({ ...current, draft: { ...current.draft, [permission]: enabled } }));

  // Next keeps a page left behind mounted (hidden): discarding on the way out keeps the changes from coming back.
  const discard = () => {
    setState((current) => ({ ...current, draft: {} }));
    setErrors([]);
  };

  const onSave = () => {
    if (!isDirty || isSaving) return;
    setErrors([]);
    const request = { enabled: enabledChangesOf(saved, draft) };
    startSaving(async () => {
      const result = await saveClubModeratorDefaultsAction(request).catch(() => null);
      if (result === null || !result.ok) {
        setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
        return;
      }
      toast(t('saved'));
      setState((current) => ({ ...current, saved: knownDefaults(result.data), draft: {} }));
      router.refresh();
    });
  };

  return (
    <>
      <p className="mt-6 max-w-168 text-sm text-muted-foreground">{t('intro')}</p>

      <DefaultsGroup title={t('delegable.title')} label={t('delegable.label')}>
        {saved.delegable.map(({ permission, enabled }) => (
          <DelegableRow
            key={permission}
            permission={permission}
            saved={enabled}
            enabled={draft[permission] ?? enabled}
            disabled={isSaving}
            onToggle={toggle}
          />
        ))}
      </DefaultsGroup>

      <DefaultsGroup
        title={t('ownerOnly.title')}
        label={t('ownerOnly.label')}
        footer={<p className="border-t border-dashed px-5 py-3.5 text-xs text-muted-foreground">{t('future')}</p>}
      >
        {saved.ownerOnly.map((permission) => (
          <OwnerOnlyRow key={permission} permission={permission} />
        ))}
      </DefaultsGroup>

      {errors.length > 0 ? (
        <Notice tone="error" className="mt-6">
          <p>{getErrorMessage({ errors })}</p>
        </Notice>
      ) : null}

      <div
        role="status"
        className="sticky bottom-0 z-5 mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-sm bg-ink px-5 py-3.5 text-background shadow-lift"
      >
        {isDirty ? (
          <p className="text-sm">
            <b className="font-bold">{t('bar.changed', { count: changed.length })}</b>{' '}
            <span className="text-background/70">· {t('bar.reach')}</span>
          </p>
        ) : (
          <p className="text-sm text-background/70">{t('bar.clean')}</p>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="onDark" onClick={discard} disabled={!isDirty || isSaving}>
            {t('bar.discard')}
          </Button>
          <Button variant="cta" onClick={onSave} disabled={!isDirty || isSaving}>
            {t('bar.save')}
          </Button>
        </div>
      </div>

      <LeaveDraftDialog
        open={guard.pendingHref !== null}
        title={t('leave.title')}
        description={t('leave.description', { count: changed.length })}
        onLeave={() => {
          discard();
          guard.confirmLeave();
        }}
        onStay={guard.cancelLeave}
      />
    </>
  );
}

function DefaultsGroup({
  title,
  label,
  footer,
  children,
}: {
  title: string;
  label: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="surface-paper mt-6 rounded-sm">
      <div className="flex items-baseline justify-between gap-4 border-b px-5 pt-4 pb-3">
        <h2 className="text-lg">{title}</h2>
        <span className="overline-label text-muted-foreground">{label}</span>
      </div>
      <ul>{children}</ul>
      {footer}
    </section>
  );
}

type DelegableRowProps = {
  permission: ClubPermission;
  saved: boolean;
  enabled: boolean;
  disabled: boolean;
  onToggle(permission: ClubPermission, enabled: boolean): void;
};

/** A delegable permission: its switch, "A pessoa dona pode conceder" when off, or the change and its reach. */
function DelegableRow({ permission, saved, enabled, disabled, onToggle }: DelegableRowProps) {
  const t = useTranslations('access');
  const name = t(`permissions.${permission}.name`);
  // Same marks as the role draft: a switch turned on is an addition, one turned off a removal.
  const change = enabled === saved ? undefined : enabled ? 'added' : 'removed';

  return (
    <li
      data-change={change}
      className={cn(
        'relative flex items-start justify-between gap-4 border-t px-5 py-3.5 first:border-t-0',
        change && "before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:content-['']",
        change === 'added' && 'bg-primary/5 before:bg-primary',
        change === 'removed' && 'bg-destructive/4 before:bg-destructive',
      )}
    >
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm font-medium">
          {name}
          {change ? (
            <AccessTag tone={change}>{t(enabled ? 'clubModerators.turnedOn' : 'clubModerators.turnedOff')}</AccessTag>
          ) : !enabled ? (
            <AccessTag tone="muted">{t('clubModerators.ownerCanGrant')}</AccessTag>
          ) : null}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t(`permissions.${permission}.description`)}</p>
        {change ? (
          <p className="mt-2.5 flex items-start gap-2 rounded-sm border-l-2 border-accent bg-card px-3 py-2 text-xs leading-[1.125rem]">
            <Info className="mt-px size-3.5 shrink-0 text-ink" aria-hidden />
            <span>{t('clubModerators.reach')}</span>
          </p>
        ) : null}
      </div>
      <Switch
        checked={enabled}
        disabled={disabled}
        onCheckedChange={(checked) => onToggle(permission, checked)}
        aria-label={t('clubModerators.switchLabel', { permission: name })}
      />
    </li>
  );
}

/** A permission only the club owner has: lock, name and a switch that stays off. */
function OwnerOnlyRow({ permission }: { permission: ClubPermission }) {
  const t = useTranslations('access');
  const name = t(`permissions.${permission}.name`);

  return (
    <li className="flex items-start justify-between gap-4 border-t px-5 py-3.5 text-muted-foreground first:border-t-0">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm font-medium text-foreground">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          {name}
        </p>
        <p className="mt-0.5 text-xs">{t(`permissions.${permission}.description`)}</p>
      </div>
      <Switch checked={false} disabled aria-label={t('clubModerators.lockedLabel', { permission: name })} />
    </li>
  );
}
