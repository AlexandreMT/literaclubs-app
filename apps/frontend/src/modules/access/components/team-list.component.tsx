'use client';

import { useEffect, useEffectEvent, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { Lock, Search } from 'lucide-react';
import type { RoleDetailDTO, TeamMemberDTO } from '@literaclubs/access';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/class-name.util';
import { rolesByIds } from '../data/team.util';
import { AssignRoleDialog } from './assign-role-dialog.component';
import { AccessTag } from './permission-flag-tag.component';
import { PersonAvatar } from './person-avatar.component';
import { RemoveRoleDialog } from './remove-role-dialog.component';
import { actorName } from './role-list.component';

const TEAM_PATH = '/admin/roles/people';
const SEARCH_DELAY_MS = 300;

/** The locks the API sends on an assignment; another value (a newer server) still hides the "x". */
const LOCK_MESSAGES = {
  CANNOT_REMOVE_OWN_SUPER_ADMIN: 'locks.CANNOT_REMOVE_OWN_SUPER_ADMIN',
  LAST_SUPER_ADMIN: 'locks.LAST_SUPER_ADMIN',
} as const;

type TeamListProps = {
  team: readonly TeamMemberDTO[];
  roles: readonly RoleDetailDTO[];
  /** The `?search=` the page was read with. */
  search: string;
  /** The signed-in person ("Você"); null when the session could not be read. */
  currentAccountId: string | null;
};

/**
 * "Pessoas da equipe" (P1): everyone who holds a role beyond the base one, each role with when and by whom
 * it was given. The search narrows the list through `?search=`, 300 ms after the person stops typing.
 */
export function TeamList({ team, roles, search, currentAccountId }: TeamListProps) {
  const t = useTranslations('access.team');
  const router = useRouter();
  const searchId = useId();
  const [value, setValue] = useState(search);
  // The term this list last asked the URL for, to tell its own navigation from one made elsewhere (a tab, Back).
  const [sent, setSent] = useState(search);
  const [shownSearch, setShownSearch] = useState(search);
  if (search !== shownSearch) {
    setShownSearch(search);
    if (search !== sent) {
      setSent(search);
      setValue(search);
    }
  }

  const show = (term: string) => {
    setSent(term);
    router.replace(term ? `${TEAM_PATH}?${new URLSearchParams({ search: term })}` : TEAM_PATH, { scroll: false });
  };

  const showLater = useEffectEvent(show);
  useEffect(() => {
    const term = value.trim();
    if (term === sent) return;
    const timer = setTimeout(() => showLater(term), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value, sent]);

  const clear = () => {
    setValue('');
    show('');
  };

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="relative max-w-96 min-w-56 flex-1">
          <label htmlFor={searchId} className="sr-only">
            {t('searchLabel')}
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            id={searchId}
            type="search"
            // The guide draws a plain field: no browser clear button ("Limpar busca" lives in the empty state).
            className="pl-9 [&::-webkit-search-cancel-button]:appearance-none"
            placeholder={t('searchLabel')}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </div>
        {/* With an empty search the empty state says it; the live count stays for screen readers only. */}
        <p
          className={cn('text-xs text-muted-foreground tabular-nums', team.length === 0 && search && 'sr-only')}
          role="status"
        >
          {t('count', { count: team.length })}
        </p>
      </div>
      {team.length > 0 ? (
        <ul className="surface-paper mt-4 rounded-sm">
          {team.map((member) => (
            <TeamMemberRow
              key={member.account.id}
              member={member}
              held={rolesByIds(
                roles,
                member.roles.map((assignment) => assignment.role),
              )}
              isMe={currentAccountId !== null && member.account.id === currentAccountId.toLowerCase()}
            />
          ))}
        </ul>
      ) : search ? (
        <EmptySearch search={search} roles={roles} onClear={clear} />
      ) : null}
    </>
  );
}

type TeamMemberRowProps = { member: TeamMemberDTO; held: readonly RoleDetailDTO[]; isMe: boolean };

function TeamMemberRow({ member, held, isMe }: TeamMemberRowProps) {
  const t = useTranslations('access.team');
  const format = useFormatter();
  const { account } = member;

  return (
    <li className="grid gap-x-6 gap-y-3 border-t px-5 py-4 first:border-t-0 min-[720px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] min-[720px]:items-start">
      <div className="flex min-w-0 gap-3">
        <PersonAvatar name={account.name} tone={isMe ? 'wine' : 'default'} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
            {account.name}
            {isMe ? <AccessTag tone="muted">{t('you')}</AccessTag> : null}
          </p>
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{account.email}</p>
        </div>
      </div>
      <ul className="grid gap-2" aria-label={t('rolesOf', { name: account.name })}>
        {member.roles.map(({ role, assignedAt, assignedBy, lock }) => {
          const lockMessage = lock !== null && lock in LOCK_MESSAGES ? LOCK_MESSAGES[lock] : null;
          return (
            <li key={role.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {lock !== null ? (
                <span className="inline-flex items-center gap-1 rounded-sm bg-secondary py-[0.1875rem] pr-1.5 pl-2 text-xs leading-4 text-secondary-foreground">
                  {role.name}
                  <Lock className="size-3 text-muted-foreground" aria-hidden />
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-sm bg-secondary py-[0.1875rem] pr-1 pl-2 text-xs leading-4 text-secondary-foreground">
                  {role.name}
                  <RemoveRoleDialog account={account} role={role} held={held} />
                </span>
              )}
              <span className="text-xs text-muted-foreground tabular-nums">
                {t('assigned', {
                  date: format.dateTime(new Date(assignedAt), { day: 'numeric', month: 'short', year: 'numeric' }),
                  name: actorName(assignedBy, t('system'), t('removedAccount')),
                })}
              </span>
              {lockMessage ? (
                <span className="flex basis-full items-start gap-1.5 text-xs text-muted-foreground">
                  <Lock className="mt-0.5 size-3 shrink-0" aria-hidden />
                  <span>{t(lockMessage, { role: role.name })}</span>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

type EmptySearchProps = { search: string; roles: readonly RoleDetailDTO[]; onClear(): void };

/** "Busca sem resultado": the search looks only at the team; another account gets a role through "Atribuir papel". */
function EmptySearch({ search, roles, onClear }: EmptySearchProps) {
  const t = useTranslations('access.team.emptySearch');

  return (
    <div className="surface-paper mt-4 rounded-sm px-5 py-8 text-center">
      <h2 className="text-lg">{t('title', { search })}</h2>
      <p className="mx-auto mt-1.5 max-w-120 text-sm text-muted-foreground">{t('description')}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={onClear}>
          {t('clear')}
        </Button>
        <AssignRoleDialog roles={roles} />
      </div>
    </div>
  );
}
