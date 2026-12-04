'use client';

import { useEffect, useEffectEvent, useId, useLayoutEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ChevronRight } from 'lucide-react';
import { ACCESS_CHANGE_REASON_MAX_LENGTH } from '@literaclubs/access';
import type { PersonEffectDTO, RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import { isPlatformPermission, type PlatformPermission } from '@literaclubs/shared';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Notice } from '@/shared/components/ui/notice.component';
import { Textarea } from '@/shared/components/ui/textarea';
import { DEFAULT_API_ERROR } from '@/modules/auth/data/auth.constant';
import { getErrorMessage } from '@/shared/i18n';
import { reviseRoleAction } from '../data/access.actions';
import { countChanges, rebaseDraft } from '../data/role-draft.util';
import {
  confirmationPartiesOf,
  initialsOf,
  lowerFirst,
  remainingHoldersOf,
  summarizePreview,
} from '../data/role-review.util';
import { conflictOf, useRolePreview } from '../data/use-role-preview';
import { ConfirmationCheck } from './confirmation-check.component';
import { PermissionFlagTag } from './permission-flag-tag.component';
import { RoleConflictNotice } from './role-conflict-notice.component';
import { useRoleDraft } from './role-draft-provider.component';

const CONFIRMATION_REQUIRED = 'CONFIRMATION_REQUIRED';

type Translate = ReturnType<typeof useTranslations<'access'>>;

/** A permission's name; a key this build does not know yet shows as it came instead of breaking the page. */
function permissionName(t: Translate, permission: PlatformPermission): string {
  return isPlatformPermission(permission) ? t(`permissions.${permission}.name`) : permission;
}

/**
 * The review of a role draft (C3, C4): what changes, for whom, the confirmation the API asks for and the
 * optional reason. Applying stores the draft on the version the person read; a conflict shows who changed
 * the role meanwhile and keeps the draft. Nothing to review sends the person back to the draft.
 */
export function RoleReview() {
  const t = useTranslations('access');
  const router = useRouter();
  const { original, draft, isDirty, rebase, discard, markApplied } = useRoleDraft();
  const preview = useRolePreview();
  const { refresh } = preview;
  // The preview the confirmation was ticked on: a new measurement asks for it again.
  const [confirmedFor, setConfirmedFor] = useState<RoleChangePreviewDTO | null>(null);
  const [reason, setReason] = useState('');
  const [applyErrors, setApplyErrors] = useState<string[]>([]);
  const [applyConflict, setApplyConflict] = useState<RoleDetailDTO | null>(null);
  // The review that was applied, kept on screen while the list loads (the clean draft has no preview).
  const [appliedPreview, setAppliedPreview] = useState<RoleChangePreviewDTO | null>(null);
  const [isApplying, startApplying] = useTransition();
  const draftPath = `/admin/roles/${encodeURIComponent(original.ref)}`;

  // Next keeps this page mounted (hidden) after leaving it: the next visit starts without the old answers.
  useLayoutEffect(
    () => () => {
      setAppliedPreview(null);
      setConfirmedFor(null);
      setReason('');
      setApplyErrors([]);
      setApplyConflict(null);
    },
    [],
  );

  // Each time the review shows, the effect is measured again: someone may have changed the role meanwhile.
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Checked when the review shows, not whenever the draft turns clean: a reload lost the draft, or it was
  // discarded on the draft page. Leaving through the guard also discards it, and a redirect then would
  // cancel the navigation the person chose.
  const sendBackWhenNothingToReview = useEffectEvent(() => {
    if (!isDirty) router.replace(draftPath);
  });
  useEffect(() => {
    sendBackWhenNothingToReview();
  }, []);

  const conflict = applyConflict ?? preview.conflict;
  const current = preview.status === 'ready' ? preview.preview : null;
  const shown = preview.preview ?? appliedPreview;
  const summary = shown ? summarizePreview(shown) : null;
  // After applying, the box stays ticked while the list loads.
  const confirmed = confirmedFor !== null && confirmedFor === (current ?? appliedPreview);
  const errors = [...preview.errors, ...applyErrors];

  const loadNewVersion = (stored: RoleDetailDTO) => {
    setApplyConflict(null);
    setApplyErrors([]);
    rebase(stored);
    // The new version already holds my changes: nothing is left to review.
    if (countChanges(stored, rebaseDraft(original, draft, stored)) === 0) router.replace(draftPath);
  };

  const discardDraft = (stored: RoleDetailDTO) => {
    setApplyConflict(null);
    // The draft starts again from the version stored now, not from the one that conflicted.
    rebase(stored);
    discard();
    router.back();
  };

  const apply = () =>
    startApplying(async () => {
      if (!current || !summary) return;
      setApplyErrors([]);
      const trimmed = reason.trim();
      const result = await reviseRoleAction(original.ref, {
        name: draft.name,
        description: draft.description,
        permissions: draft.permissions,
        expectedVersion: original.version,
        ...(summary.needsConfirmation ? { confirmed: true } : {}),
        ...(trimmed ? { reason: trimmed } : {}),
      }).catch(() => null);

      if (result === null) {
        setApplyErrors([DEFAULT_API_ERROR]);
      } else if (!result.ok) {
        const stored = conflictOf(result.errors, result.details);
        if (stored) setApplyConflict(stored);
        else setApplyErrors(result.errors);
        // Someone's access changed after the preview: measure again so the confirmation names them.
        if (result.errors.includes(CONFIRMATION_REQUIRED)) refresh();
      } else {
        setAppliedPreview(current);
        toast(t('applied', { role: result.data.role.name, count: result.data.peopleChanging }));
        markApplied();
        router.push('/admin/roles');
        router.refresh();
      }
    });

  return (
    <>
      <ReviewHead draftPath={draftPath} />
      {conflict ? (
        <RoleConflictNotice
          original={original}
          current={conflict}
          changeCount={countChanges(original, draft)}
          onRebase={() => loadNewVersion(conflict)}
          onDiscard={() => discardDraft(conflict)}
        />
      ) : (
        <>
          {shown ? (
            <ReviewBody
              preview={shown}
              confirmed={confirmed}
              onConfirmedChange={(checked) => setConfirmedFor(checked ? current : null)}
              reason={reason}
              onReasonChange={setReason}
              disabled={isApplying || appliedPreview !== null}
            />
          ) : preview.status === 'loading' ? (
            <p role="status" className="mt-4 text-sm text-muted-foreground">
              {t('review.loading')}
            </p>
          ) : null}
          {errors.length > 0 ? (
            <Notice tone="error" className="mt-6">
              <p>{getErrorMessage({ errors })}</p>
            </Notice>
          ) : null}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
            <p className="text-sm text-muted-foreground">{t('review.auditNote')}</p>
            <div className="ml-auto flex gap-2">
              <Button variant="outline" onClick={() => router.back()} disabled={isApplying || appliedPreview !== null}>
                {t('review.back')}
              </Button>
              {summary ? (
                <Button
                  variant={summary.applyKind === 'applyAndRemove' ? 'destructive' : 'default'}
                  onClick={apply}
                  disabled={!current || (summary.needsConfirmation && !confirmed) || isApplying}
                >
                  {isApplying
                    ? t('review.applying')
                    : summary.applyKind === 'applyAndRemove'
                      ? t('review.applyAndRemove')
                      : t('review.apply', { count: countChanges(original, draft) })}
                </Button>
              ) : null}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Crumbs and title. Going back to the draft returns in history, so the draft's leave guard does not ask. */
function ReviewHead({ draftPath }: { draftPath: string }) {
  const t = useTranslations('access');
  const router = useRouter();
  const { original } = useRoleDraft();
  const crumbLink =
    'rounded-sm transition-[opacity,background-color,color] duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

  return (
    <>
      <nav aria-label={t('draft.crumbsLabel')}>
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <li>
            <Link href="/admin/roles" className={crumbLink}>
              {t('draft.crumbsRoot')}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <Link
              href={draftPath}
              className={crumbLink}
              onClick={(event) => {
                // A new tab or window opens the draft's address as usual.
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                router.back();
              }}
            >
              {original.name}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page">{t('review.crumb')}</li>
        </ol>
      </nav>
      <h1 className="mt-3 text-3xl">
        {t.rich('review.title', { role: original.name, em: (chunks) => <em>{chunks}</em> })}
      </h1>
    </>
  );
}

type ReviewBodyProps = {
  preview: RoleChangePreviewDTO;
  confirmed: boolean;
  onConfirmedChange(checked: boolean): void;
  reason: string;
  onReasonChange(reason: string): void;
  disabled: boolean;
};

function ReviewBody({ preview, confirmed, onConfirmedChange, reason, onReasonChange, disabled }: ReviewBodyProps) {
  const t = useTranslations('access');
  const format = useFormatter();
  const fieldId = useId();
  const { original } = useRoleDraft();
  const summary = summarizePreview(preview);

  return (
    <>
      <ReviewSentence preview={preview} />
      {remainingHoldersOf(preview).map((entry) => (
        <p key={entry.permission} className="mt-2 text-sm text-muted-foreground">
          {t('review.remaining', {
            count: entry.people,
            roles: format.list(entry.roles.map((role) => role.name)),
            permission: permissionName(t, entry.permission),
          })}
        </p>
      ))}
      <p className="mt-2 text-sm text-muted-foreground">{t('review.nothingSaved')}</p>

      {preview.permissionCounts.length > 0 ? <ChangesTable preview={preview} /> : null}
      <PeopleList preview={preview} />

      <section className="mt-8">
        {summary.needsConfirmation ? (
          <>
            <SectionHead title={t('review.confirm.title')} />
            <ConfirmationCheck
              tone={preview.confirmation.lost.length > 0 ? 'destructive' : 'wine'}
              checked={confirmed}
              onCheckedChange={onConfirmedChange}
              disabled={disabled}
            >
              <ConfirmationText preview={preview} roleName={original.name} />
            </ConfirmationCheck>
          </>
        ) : null}
        <FormField
          id={`${fieldId}-reason`}
          labelVariant="overline"
          label={t('review.reason.label')}
          hint={t('review.reason.hint')}
          className={summary.needsConfirmation ? 'mt-5' : undefined}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={2}
              className="min-h-16"
              maxLength={ACCESS_CHANGE_REASON_MAX_LENGTH}
              value={reason}
              disabled={disabled}
              onChange={(event) => onReasonChange(event.target.value)}
            />
          )}
        </FormField>
      </section>
    </>
  );
}

function SectionHead({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h2 className="text-xl">{title}</h2>
      {meta ? <span className="text-xs text-muted-foreground">{meta}</span> : null}
    </div>
  );
}

/** "3 permissões entram, 1 sai. 4 pessoas mudam de acesso." */
function ReviewSentence({ preview }: { preview: RoleChangePreviewDTO }) {
  const t = useTranslations('access.review.sentence');
  const added = preview.added.length;
  const removed = preview.removed.length;
  const shape = added > 0 && removed > 0 ? 'both' : added > 0 ? 'added' : removed > 0 ? 'removed' : 'none';

  return (
    <p className="mt-4 max-w-[40rem] font-display text-2xl leading-[1.3] tracking-[-0.01em]">
      {t.rich('layout', {
        shape,
        added: t('added', { count: added }),
        removed: added > 0 ? t('removedAfterAdded', { count: removed }) : t('removed', { count: removed }),
        people:
          shape === 'removed'
            ? t('peopleLose', { count: preview.peopleChanging })
            : t('people', { count: preview.peopleChanging }),
        add: (chunks) => <span className="text-primary">{chunks}</span>,
        rem: (chunks) => <span className="text-destructive">{chunks}</span>,
      })}
    </p>
  );
}

/** "O que muda": each permission in or out, the roles that give it today and how many have it before → after. */
function ChangesTable({ preview }: { preview: RoleChangePreviewDTO }) {
  const t = useTranslations('access');
  const format = useFormatter();
  const cell = 'border-t px-4 py-3 text-left align-top min-[720px]:px-5';
  const head = 'overline-label px-4 pt-3.5 pb-2 text-left text-muted-foreground min-[720px]:px-5';

  return (
    <section className="mt-8">
      <SectionHead title={t('review.changes.title')} meta={t('review.changes.meta')} />
      <div className="surface-paper overflow-hidden rounded-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={head}>{t('review.changes.permission')}</th>
              <th className={`${head} hidden min-[720px]:table-cell`}>{t('review.changes.grantedBy')}</th>
              <th className={head}>{t('review.changes.holders')}</th>
            </tr>
          </thead>
          <tbody>
            {preview.permissionCounts.map((count) => {
              const isAdded = count.change === 'added';
              return (
                <tr key={count.permission}>
                  <td className={cell}>
                    <span aria-hidden className={`mr-1.5 font-bold ${isAdded ? 'text-primary' : 'text-destructive'}`}>
                      {isAdded ? '+' : '−'}
                    </span>
                    <span className="sr-only">{t(`review.changes.${count.change}`)} </span>
                    <span>{permissionName(t, count.permission)}</span>
                    {isPlatformPermission(count.permission) ? (
                      <>
                        {' '}
                        <PermissionFlagTag permission={count.permission} />
                      </>
                    ) : null}
                  </td>
                  <td className={`${cell} hidden min-[720px]:table-cell`}>
                    {count.grantedBy.length > 0
                      ? format.list(count.grantedBy.map((role) => role.name))
                      : t('review.changes.noRole')}
                  </td>
                  <td className={`${cell} whitespace-nowrap tabular-nums`}>
                    {t.rich('review.changes.holdersChange', {
                      before: format.number(count.holdersBefore),
                      after: format.number(count.holdersAfter),
                      b: (chunks) => <b className={isAdded ? 'text-primary' : 'text-destructive'}>{chunks}</b>,
                    })}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** "Para cada pessoa": what each holder of the role gains and loses, or why nothing changes for them. */
function PeopleList({ preview }: { preview: RoleChangePreviewDTO }) {
  const t = useTranslations('access.review.people');
  const locale = useLocale();
  const { original } = useRoleDraft();

  return (
    <section className="mt-8">
      <SectionHead title={t('title')} meta={t('meta', { count: preview.peopleTotal, role: original.name })} />
      {preview.people.length > 0 ? (
        <ul className="surface-paper rounded-sm">
          {preview.people.map((person) => {
            const same = person.gains.length === 0 && person.losses.length === 0;
            return (
              <li
                key={person.account.id}
                className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-t px-5 py-3.5 first:border-t-0 ${same ? 'bg-muted/35' : ''}`}
              >
                <span
                  aria-hidden
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xs font-semibold text-secondary-foreground"
                >
                  {initialsOf(person.account.name, locale)}
                </span>
                <div>
                  <p className="text-sm font-semibold">{person.account.name}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    <PersonEffect person={person} preview={preview} />
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function PersonEffect({ person, preview }: { person: PersonEffectDTO; preview: RoleChangePreviewDTO }) {
  const t = useTranslations('access');
  const format = useFormatter();
  const locale = useLocale();
  const listOf = (permissions: PlatformPermission[]) =>
    format.list(permissions.map((permission) => lowerFirst(permissionName(t, permission), locale)));

  if (person.gains.length > 0 || person.losses.length > 0) {
    const shape =
      person.gains.length > 0 && person.losses.length > 0 ? 'both' : person.gains.length > 0 ? 'gains' : 'losses';
    return t.rich('review.people.effect', {
      shape,
      gains: listOf(person.gains),
      losses: listOf(person.losses),
      g: (chunks) => <span className="font-semibold text-primary">{chunks}</span>,
      l: (chunks) => <span className="font-semibold text-destructive">{chunks}</span>,
    });
  }
  if (person.coveredBy.length === 0) return t('review.people.unchanged');
  // With only removals the person keeps them through another role; otherwise they already had what enters.
  const key = preview.added.length > 0 ? 'review.people.alreadyHas' : 'review.people.keeps';
  return t(key, { count: person.coveredBy.length, roles: format.list(person.coveredBy.map((role) => role.name)) });
}

/** "Confirmo que {nomes} passam a ter / deixam de ter “{permissão}”." (plan decisions 4 and 7). */
function ConfirmationText({ preview, roleName }: { preview: RoleChangePreviewDTO; roleName: string }) {
  const t = useTranslations('access');
  const format = useFormatter();
  const { gained, lost } = confirmationPartiesOf(preview);
  const quoted = (permissions: PlatformPermission[]) =>
    format.list(permissions.map((permission) => `“${permissionName(t, permission)}”`));

  const clauses: string[] = [];
  if (gained.permissions.length > 0) {
    const permissions = quoted(gained.permissions);
    clauses.push(
      gained.people.length > 0
        ? t('review.confirm.gain', { count: gained.people.length, names: format.list(gained.people), permissions })
        : t('review.confirm.roleGains', { role: roleName, permissions }),
    );
  }
  if (lost.permissions.length > 0) {
    const permissions = quoted(lost.permissions);
    clauses.push(
      lost.people.length > 0
        ? t('review.confirm.lose', { count: lost.people.length, names: format.list(lost.people), permissions })
        : t('review.confirm.roleLoses', { role: roleName, permissions }),
    );
  }

  return <>{t('review.confirm.lead', { clauses: format.list(clauses) })}</>;
}
