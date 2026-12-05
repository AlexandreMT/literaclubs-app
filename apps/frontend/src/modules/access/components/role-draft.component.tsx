'use client';

import { useId } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { getErrorMessage } from '@/shared/i18n';
import { permissionEffectOf } from '../data/role-draft.util';
import { useRolePreview, type RolePreview } from '../data/use-role-preview';
import { DeleteRoleSection } from './delete-role-dialog.component';
import { PermissionGroups } from './permission-groups.component';
import { AccessTag, FlagTag } from './permission-flag-tag.component';
import { useRoleDraft } from './role-draft-provider.component';
import { actorName } from './role-list.component';

/** API codes that belong to one field of the draft; any other code shows above the bar. */
function fieldOf(code: string): 'name' | 'description' | null {
  if (code.startsWith('ROLE_NAME_')) return 'name';
  if (code.startsWith('ROLE_DESCRIPTION_')) return 'description';
  return null;
}

/**
 * The role draft (C2, C5, C6): nothing is stored here. Each change writes its effect in the margin, read
 * from the API preview, and the bar leads to the review, where the change is applied.
 */
export function RoleDraftEditor() {
  const t = useTranslations('access.draft');
  const { original, draft, setName, setDescription, togglePermission } = useRoleDraft();
  const preview = useRolePreview();
  // Not fixed ids: Next keeps a role page left behind mounted (hidden) next to the one shown.
  const fieldId = useId();
  const errorOf = (field: 'name' | 'description') =>
    preview.errors.filter((code) => fieldOf(code) === field).map((code) => getErrorMessage(code))[0];
  const otherErrors = preview.errors.filter((code) => fieldOf(code) === null);
  const takesNoPermission = PLATFORM_PERMISSIONS.every((permission) =>
    original.unavailablePermissions.includes(permission),
  );

  return (
    <>
      <RoleDraftHead />
      <div className="mt-8 grid gap-4 min-[720px]:grid-cols-[1fr_1.6fr]">
        <FormField id={`${fieldId}-name`} labelVariant="overline" label={t('name')} error={errorOf('name')}>
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              value={draft.name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </FormField>
        <FormField
          id={`${fieldId}-description`}
          labelVariant="overline"
          label={t('description')}
          error={errorOf('description')}
          hint={
            original.isSystem && original.key
              ? t.rich('systemKeyHint', {
                  key: original.key,
                  code: (chunks) => <code className="font-mono">{chunks}</code>,
                })
              : undefined
          }
        >
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              value={draft.description}
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </FormField>
      </div>

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <h2 className="text-xl">{t('permissionsTitle')}</h2>
          <ul aria-label={t('marksLabel')} className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {(['sensitive', 'critical'] as const).map((flag) => (
              <li key={flag} className="inline-flex items-center gap-1.5">
                <FlagTag flag={flag} />
                {t(`marks.${flag}`)}
              </li>
            ))}
          </ul>
        </div>
        {takesNoPermission ? (
          <Notice className="mb-4">
            <p>{t('noPermissionsNotice')}</p>
          </Notice>
        ) : null}
        <PermissionGroups
          permissions={draft.permissions}
          original={original.permissions}
          locked={original.lockedPermissions}
          unavailable={original.unavailablePermissions}
          onToggle={takesNoPermission ? undefined : togglePermission}
          margin={(permission) => <EffectNote permission={permission} preview={preview} />}
        />
      </section>

      {otherErrors.length > 0 ? (
        <Notice tone="error" className="mt-6">
          <p>{getErrorMessage({ errors: otherErrors })}</p>
        </Notice>
      ) : null}
      {original.isSystem ? null : <DeleteRoleSection role={original} />}
      <DraftBar preview={preview} />
    </>
  );
}

function RoleDraftHead() {
  const t = useTranslations('access.draft');
  const format = useFormatter();
  const { original } = useRoleDraft();

  return (
    <>
      <nav aria-label={t('crumbsLabel')}>
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <li>
            <Link
              href="/admin/roles"
              className="rounded-sm transition-[opacity,background-color,color] duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {t('crumbsRoot')}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page">{original.name}</li>
        </ol>
      </nav>
      <h1 className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-3xl">
        {original.name}
        {original.isSystem ? <AccessTag tone="system">{t('systemTag')}</AccessTag> : null}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {t('meta', {
          count: original.peopleCount,
          date: format.dateTime(new Date(original.updatedAt), { day: 'numeric', month: 'short', year: 'numeric' }),
          name: actorName(original.updatedBy, t('system'), t('removedAccount')),
        })}
      </p>
    </>
  );
}

/** "Efeito da mudança" beside a changed permission (plan decision 7: generic sentences). */
function EffectNote({ permission, preview }: { permission: PlatformPermission; preview: RolePreview }) {
  const t = useTranslations('access');
  const format = useFormatter();
  const { added, removed } = useRoleDraft();
  if (!added.includes(permission) && !removed.includes(permission)) return null;

  const effect = preview.preview ? permissionEffectOf(preview.preview, permission) : null;
  if (!effect) return preview.status === 'loading' ? <p>{t('effect.calculating')}</p> : null;

  const name = t(`permissions.${permission}.name`);
  const tone =
    effect.change === 'removed' ? 'text-destructive' : effect.needsConfirmation ? 'text-wine' : 'text-primary';
  const covered = effect.coveredPeople.length > 0 && effect.coveringRoles.length > 0;

  return (
    <>
      <p className="text-foreground">
        {t.rich(`effect.${effect.change}`, {
          count: effect.people,
          permission: name,
          b: (chunks) => <b className={`font-bold ${tone}`}>{chunks}</b>,
        })}
      </p>
      {covered ? (
        <p className="mt-1">
          {t(effect.change === 'added' ? 'effect.alreadyHad' : 'effect.keeps', {
            count: effect.coveredPeople.length,
            names: format.list(effect.coveredPeople),
            roles: format.list(effect.coveringRoles),
          })}
        </p>
      ) : null}
      {effect.needsConfirmation ? <p className="mt-1">{t('effect.confirmation')}</p> : null}
    </>
  );
}

/** The fixed bar: what the draft changes, how many people it reaches, "Descartar" and "Revisar mudanças". */
function DraftBar({ preview }: { preview: RolePreview }) {
  const t = useTranslations('access.draft.bar');
  const { original, isDirty, added, removed, discard } = useRoleDraft();
  const changes = [
    added.length > 0 ? t('added', { count: added.length }) : null,
    removed.length > 0 ? t('removed', { count: removed.length }) : null,
  ].filter((part) => part !== null);

  return (
    <div
      role="status"
      className="sticky bottom-0 z-5 mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-sm bg-ink px-5 py-3.5 text-background shadow-lift"
    >
      {isDirty ? (
        <p className="text-sm">
          <b className="font-bold">
            {t('title', { changes: changes.length > 0 ? changes.join(', ') : t('textOnly') })}
          </b>{' '}
          <span className="text-background/70">
            {[peopleText(preview, t), t('nothingSaved')]
              .filter((part) => part !== null)
              .map((part) => `· ${part}`)
              .join(' ')}
          </span>
        </p>
      ) : (
        <p className="text-sm text-background/70">{t('clean')}</p>
      )}
      <div className="ml-auto flex gap-2">
        <Button variant="onDark" onClick={discard} disabled={!isDirty}>
          {t('discard')}
        </Button>
        {isDirty ? (
          <Button asChild variant="cta">
            <Link href={`/admin/roles/${encodeURIComponent(original.ref)}/review`}>
              {t('review')}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </Button>
        ) : (
          <Button variant="cta" disabled>
            {t('review')}
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

/** How many holders change access, from the preview; nothing when the preview failed. */
function peopleText(preview: RolePreview, t: ReturnType<typeof useTranslations<'access.draft.bar'>>): string | null {
  if (!preview.preview) return preview.status === 'loading' ? t('calculating') : null;
  const { peopleChanging: changing, peopleTotal: total } = preview.preview;
  if (total === 0) return t('noPeople');
  if (total === 1) return t('onePerson', { changing });
  return t('people', { changing, total });
}
