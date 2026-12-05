'use client';

import { useId, useRef, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import type { AccountLookupDTO, RoleDetailDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/modules/auth/data/auth.constant';
import { getErrorMessage } from '@/shared/i18n';
import { assignRolesAction, lookUpAccountAction } from '../data/access.actions';
import { assignmentEffect, firstNameOf, rolesByIds } from '../data/team.util';
import { ConfirmationCheck } from './confirmation-check.component';
import { PersonAvatar } from './person-avatar.component';
import { RolePicker } from './role-picker.component';

type Lookup =
  | { status: 'idle' }
  | { status: 'loading'; email: string }
  | { status: 'found'; email: string; found: AccountLookupDTO }
  | { status: 'error'; email: string; errors: string[] };

/**
 * "Atribuir papel" (P2): finds the account by its e-mail, offers the roles it can still get (`assignable`,
 * from the API) and says the effect before confirming. A role that brings a sensitive or critical
 * permission asks for the confirmation box, and only then the request carries `confirmed: true`.
 */
export function AssignRoleDialog({ roles }: { roles: readonly RoleDetailDTO[] }) {
  const t = useTranslations('access.assign');
  const format = useFormatter();
  const router = useRouter();
  const emailId = useId();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' });
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  // The guarded permissions the box was ticked for: choosing other roles asks again.
  const [confirmedFor, setConfirmedFor] = useState<string | null>(null);
  const [assignErrors, setAssignErrors] = useState<string[]>([]);
  const [isAssigning, startAssigning] = useTransition();
  // Only the answer to the latest lookup counts.
  const lookupSeq = useRef(0);

  const reset = () => {
    lookupSeq.current += 1;
    setEmail('');
    setLookup({ status: 'idle' });
    setChosenIds([]);
    setConfirmedFor(null);
    setAssignErrors([]);
  };

  const onOpenChange = (next: boolean) => {
    if (isAssigning) return;
    setOpen(next);
    if (!next) reset();
  };

  const lookUp = async () => {
    const wanted = email.trim();
    if (wanted === '' || ('email' in lookup && lookup.email === wanted && lookup.status !== 'error')) return;
    const seq = ++lookupSeq.current;
    setLookup({ status: 'loading', email: wanted });
    setChosenIds([]);
    setConfirmedFor(null);
    setAssignErrors([]);
    const result = await lookUpAccountAction(wanted).catch(() => null);
    if (seq !== lookupSeq.current) return;
    if (result === null) setLookup({ status: 'error', email: wanted, errors: [DEFAULT_API_ERROR] });
    else if (result.ok) setLookup({ status: 'found', email: wanted, found: result.data });
    else setLookup({ status: 'error', email: wanted, errors: result.errors });
  };

  // The card and the choices always belong to the e-mail in the field: editing it clears them.
  const onEmailChange = (value: string) => {
    setEmail(value);
    if (lookup.status === 'idle' || value.trim() === lookup.email) return;
    lookupSeq.current += 1;
    setLookup({ status: 'idle' });
    setChosenIds([]);
    setConfirmedFor(null);
    setAssignErrors([]);
  };

  // ACCOUNT_NOT_FOUND also answers a look-up by id; on the e-mail field it gets the field's own words.
  const lookupErrorOf = (errors: string[]) =>
    errors.includes('ACCOUNT_NOT_FOUND') ? t('notFound') : getErrorMessage({ errors });

  const onLookUp = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void lookUp();
  };

  const found = lookup.status === 'found' ? lookup.found : null;
  const current = found ? rolesByIds(roles, found.roles) : [];
  const heldIds = new Set(found?.roles.map((role) => role.id) ?? []);
  const options = roles.filter((role) => role.assignable && !heldIds.has(role.id));
  const chosen = options.filter((role) => chosenIds.includes(role.id));
  const effect = assignmentEffect(current, chosen);
  const guardedKey = effect.newGuarded.join(',');
  const needsConfirmation = effect.newGuarded.length > 0;
  const confirmed = needsConfirmation && confirmedFor === guardedKey;
  const canAssign = found !== null && chosen.length > 0 && (!needsConfirmation || confirmed) && !isAssigning;

  const toggle = (roleId: string, checked: boolean) =>
    setChosenIds((ids) => (checked ? [...ids, roleId] : ids.filter((id) => id !== roleId)));

  const onAssign = () => {
    if (!found || !canAssign) return;
    setAssignErrors([]);
    startAssigning(async () => {
      const roleRefs = chosen.map((role) => role.ref);
      const result = await assignRolesAction(
        found.account.id,
        needsConfirmation ? { roleRefs, confirmed: true } : { roleRefs },
      ).catch(() => null);
      if (result === null || !result.ok) {
        setAssignErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
        return;
      }
      toast(t('assigned', { name: found.account.name, roles: format.list(chosen.map((role) => role.name)) }));
      // Next keeps this page mounted (hidden) after leaving it: close and clear so coming back finds it fresh.
      setOpen(false);
      reset();
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" aria-hidden />
          {t('open')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2.5rem)] max-w-lg overflow-y-auto">
        <DialogTitle className="text-xl">{t('title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('description')}</DialogDescription>
        <form onSubmit={onLookUp} noValidate className="mt-4">
          <FormField
            id={emailId}
            labelVariant="overline"
            label={t('email')}
            hint={lookup.status === 'loading' ? t('looking') : t('emailHint')}
            error={lookup.status === 'error' ? lookupErrorOf(lookup.errors) : undefined}
          >
            {(control) => (
              <Input
                {...control}
                type="email"
                autoComplete="off"
                placeholder={t('emailPlaceholder')}
                value={email}
                onChange={(event) => onEmailChange(event.target.value)}
                onBlur={() => void lookUp()}
              />
            )}
          </FormField>
        </form>
        {found ? (
          <>
            <FoundAccount found={found} baseRole={roles.find((role) => !role.assignable)} />
            <p className="mt-5 overline-label text-muted-foreground">{t('roles')}</p>
            {options.length > 0 ? (
              <RolePicker options={options} chosenIds={chosenIds} onToggle={toggle} />
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                {t('nothingLeft', { name: firstNameOf(found.account.name) })}
              </p>
            )}
            {chosen.length > 0 ? (
              <p className="mt-3 text-sm text-foreground">
                {t('effect', {
                  panel: !effect.opensPanelAfter ? 'none' : effect.opensPanelBefore ? 'keeps' : 'starts',
                  name: firstNameOf(found.account.name),
                  count: effect.permissionCount,
                })}
                {effect.permissionCount > 0 ? ` ${t('personal', { count: effect.sensitiveCount })}` : null}
              </p>
            ) : null}
            {needsConfirmation ? (
              <GuardedConfirmation
                name={found.account.name}
                guarded={effect.newGuarded}
                checked={confirmed}
                disabled={isAssigning}
                onCheckedChange={(checked) => setConfirmedFor(checked ? guardedKey : null)}
              />
            ) : null}
          </>
        ) : null}
        {assignErrors.length > 0 ? (
          <Notice tone="error" className="mt-4">
            <p>{getErrorMessage({ errors: assignErrors })}</p>
          </Notice>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isAssigning}>
            {t('cancel')}
          </Button>
          <Button type="button" onClick={onAssign} disabled={!canAssign}>
            {isAssigning ? t('submitting') : t('submit', { count: chosen.length })}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The account behind the e-mail: since when it exists and which roles it holds today. With none, it has
 * only the base role every account has (the one the API never lets anyone assign).
 */
function FoundAccount({ found, baseRole }: { found: AccountLookupDTO; baseRole?: RoleDetailDTO }) {
  const t = useTranslations('access.assign');
  const format = useFormatter();
  const since = t('since', {
    date: format.dateTime(new Date(found.account.createdAt), { month: 'long', year: 'numeric' }),
  });
  const today =
    found.roles.length > 0
      ? t('holds', { roles: format.list(found.roles.map((role) => role.name)) })
      : baseRole
        ? t('onlyBase', { role: baseRole.name })
        : null;

  return (
    <div className="mt-3 flex items-center gap-3 rounded-sm border bg-background p-3">
      <PersonAvatar name={found.account.name} size="lg" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{found.account.name}</p>
        <p className="text-xs text-muted-foreground">{today ? `${since} · ${today}` : since}</p>
      </div>
    </div>
  );
}

type GuardedConfirmationProps = {
  name: string;
  guarded: readonly PlatformPermission[];
  checked: boolean;
  disabled: boolean;
  onCheckedChange(checked: boolean): void;
};

/** The `ack--wine` box of the review, for the sensitive or critical permissions the person gains. */
function GuardedConfirmation({ name, guarded, checked, disabled, onCheckedChange }: GuardedConfirmationProps) {
  const t = useTranslations('access');
  const format = useFormatter();
  const permissions = format.list(guarded.map((permission) => `“${t(`permissions.${permission}.name`)}”`));

  return (
    <ConfirmationCheck className="mt-3" checked={checked} disabled={disabled} onCheckedChange={onCheckedChange}>
      {t('assign.confirm', { name, permissions })}
    </ConfirmationCheck>
  );
}
