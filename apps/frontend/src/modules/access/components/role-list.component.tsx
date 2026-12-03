import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import type { ActorDTO, RoleDetailDTO } from '@literaclubs/access';
import { isPlatformPermission, PLATFORM_PERMISSIONS } from '@literaclubs/shared';
import { NewRoleDialog } from './new-role-dialog.component';

// Same columns as the mockup's `.rl__cols`/`.rl__row`, from 720px up.
const ROW_COLUMNS = 'min-[720px]:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_11rem]';

/**
 * The roles screen list (C1): system roles first, then the ones the team created, each row leading to
 * the role's draft. With no team role, the second group shows its empty state with "Novo papel".
 */
export function RoleList({ roles }: { roles: readonly RoleDetailDTO[] }) {
  const t = useTranslations('access.roles.list');
  const systemRoles = roles.filter((role) => role.isSystem);
  const teamRoles = roles.filter((role) => !role.isSystem);

  return (
    <div className="mt-6 grid gap-8">
      <RoleGroup title={t('groups.system.title')} description={t('groups.system.description')} roles={systemRoles} />
      <RoleGroup title={t('groups.team.title')} description={t('groups.team.description')} roles={teamRoles} />
    </div>
  );
}

type RoleGroupProps = { title: string; description: string; roles: readonly RoleDetailDTO[] };

function RoleGroup({ title, description, roles }: RoleGroupProps) {
  const t = useTranslations('access.roles.list');

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-lg">{title}</h2>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {roles.length > 0 ? (
        <>
          <div className={`hidden gap-6 px-5 pb-2 min-[720px]:grid ${ROW_COLUMNS}`} aria-hidden>
            {(['role', 'permissions', 'people', 'lastChange'] as const).map((column) => (
              <span key={column} className="overline-label text-muted-foreground">
                {t(`columns.${column}`)}
              </span>
            ))}
          </div>
          <ul className="surface-paper rounded-sm">
            {roles.map((role) => (
              <li key={role.id} className="border-t first:border-t-0">
                <RoleRow role={role} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyTeamRoles />
      )}
    </section>
  );
}

function RoleRow({ role }: { role: RoleDetailDTO }) {
  const t = useTranslations('access.roles.list');
  const format = useFormatter();
  const permissions = new Set(role.permissions.filter(isPlatformPermission));
  const hasAll = PLATFORM_PERMISSIONS.every((permission) => permissions.has(permission));

  const permissionCount = hasAll ? t('permissions.all') : format.number(permissions.size);
  const permissionDetail = hasAll
    ? t('permissions.allDetail', { count: PLATFORM_PERMISSIONS.length })
    : permissions.size === 0
      ? t('permissions.none')
      : t('permissions.some', { count: permissions.size });

  return (
    <Link
      href={`/admin/roles/${encodeURIComponent(role.ref)}`}
      className={`grid gap-x-6 gap-y-2 px-5 py-4 transition-[opacity,background-color,color] duration-150 hover:bg-muted/45 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring min-[720px]:items-center ${ROW_COLUMNS}`}
    >
      <div>
        <p className="flex flex-wrap items-center gap-2 font-display text-lg leading-[1.3] font-semibold tracking-[-0.01em]">
          {role.name}
          {role.isSystem ? (
            <span className="inline-flex items-center rounded-sm border border-border px-1.5 py-0.5 font-sans text-[0.6875rem] leading-4 font-semibold tracking-[0.02em] whitespace-nowrap text-muted-foreground">
              {t('systemTag')}
            </span>
          ) : null}
          {role.key ? (
            <span className="font-mono text-[0.6875rem] font-normal tracking-normal text-muted-foreground">
              {role.key}
            </span>
          ) : null}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{role.description}</p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 min-[720px]:contents">
        <RoleNumber value={permissionCount} detail={permissionDetail} />
        <RoleNumber value={format.number(role.peopleCount)} detail={t('people', { count: role.peopleCount })} />
        <p className="text-xs text-muted-foreground">
          <time dateTime={role.updatedAt}>
            {format.dateTime(new Date(role.updatedAt), { day: 'numeric', month: 'short', year: 'numeric' })}
          </time>
          <br />
          {t.rich('changedBy', {
            name: actorName(role.updatedBy, t('system'), t('removedAccount')),
            b: (chunks) => <b className="font-medium text-foreground">{chunks}</b>,
          })}
        </p>
      </div>
    </Link>
  );
}

/** The column header names the number from 720px up; below it, the detail follows the number on the same line. */
function RoleNumber({ value, detail }: { value: string; detail: string }) {
  return (
    <p className="text-sm tabular-nums">
      <b className="font-semibold">{value}</b>
      <span className="ml-1 text-xs text-muted-foreground min-[720px]:hidden">{detail}</span>
    </p>
  );
}

/** `null` is the system (plan decision 12); a `null` name is an account the directory no longer knows. */
function actorName(actor: ActorDTO, system: string, removedAccount: string): string {
  if (actor === null) return system;
  return actor.name ?? removedAccount;
}

function EmptyTeamRoles() {
  const t = useTranslations('access.roles.list.emptyTeam');

  return (
    <div className="surface-paper rounded-sm px-6 py-8 text-center">
      <h3 className="text-lg">{t('title')}</h3>
      <p className="mx-auto mt-1.5 max-w-120 text-sm text-muted-foreground">{t('description')}</p>
      <div className="mt-4">
        <NewRoleDialog variant="outline" />
      </div>
    </div>
  );
}
