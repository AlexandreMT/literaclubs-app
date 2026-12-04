'use client';

import { useId, type ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';
import { PERMISSION_CATALOG, type PermissionArea, type PlatformPermission } from '@literaclubs/shared';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { cn } from '@/shared/lib/class-name.util';
import { AccessTag, PermissionFlagTag } from './permission-flag-tag.component';

type PermissionGroupsProps = {
  /** The permissions ticked now (the draft). */
  permissions: readonly PlatformPermission[];
  /** The stored ones, to mark what the draft adds or removes. */
  original: readonly PlatformPermission[];
  /** Cannot be taken out of the role (from the server). */
  locked: readonly PlatformPermission[];
  /** Cannot be put into the role (from the server). */
  unavailable: readonly PlatformPermission[];
  /** Without it the list is read only. */
  onToggle?(permission: PlatformPermission): void;
  /** The "Efeito da mudança" column beside each permission. */
  margin?(permission: PlatformPermission): ReactNode;
};

type PlatformGroup = { area: PermissionArea; permissions: PlatformPermission[] };

/** The platform permissions by area, in screen order. Only catalog keys are drawn: unknown ones are skipped. */
const PLATFORM_GROUPS: PlatformGroup[] = PERMISSION_CATALOG.reduce<PlatformGroup[]>((groups, entry) => {
  if (entry.scope !== 'platform') return groups;
  const last = groups.at(-1);
  if (last?.area === entry.area) last.permissions.push(entry.key);
  else groups.push({ area: entry.area, permissions: [entry.key] });
  return groups;
}, []);

const MARGIN_COLUMNS = 'min-[720px]:grid-cols-[minmax(0,1fr)_15rem]';

/**
 * The permission list of a role (C2, C5, C6): one card per area with "{marcadas} de {total}", each row with
 * its flag, the lock, and either the added/removed tag or, with `margin`, the effect of the change beside it.
 */
export function PermissionGroups(props: PermissionGroupsProps) {
  const t = useTranslations('access');
  const format = useFormatter();
  const ticked = new Set(props.permissions);
  const unavailableAll = PLATFORM_GROUPS.every((group) =>
    group.permissions.every((permission) => props.unavailable.includes(permission)),
  );

  return (
    <div className="grid gap-4">
      {PLATFORM_GROUPS.map((group) => {
        const checked = group.permissions.filter((permission) => ticked.has(permission)).length;
        return (
          <section key={group.area} className="surface-paper rounded-sm">
            <div className={cn('grid border-b px-5 pt-4 pb-3', props.margin && MARGIN_COLUMNS)}>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-lg">{t(`areas.${group.area}`)}</h3>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {t('draft.groupCount', {
                    checked: format.number(checked),
                    total: format.number(group.permissions.length),
                  })}
                </p>
              </div>
              {props.margin ? (
                <span className="overline-label hidden pl-4 text-muted-foreground min-[720px]:block">
                  {t('draft.effectHeading')}
                </span>
              ) : null}
            </div>
            <ul>
              {group.permissions.map((permission) => (
                <PermissionRow
                  key={permission}
                  permission={permission}
                  checked={ticked.has(permission)}
                  change={changeOf(permission, ticked, props.original)}
                  locked={props.locked.includes(permission)}
                  unavailable={props.unavailable.includes(permission)}
                  showUnavailableNote={!unavailableAll}
                  onToggle={props.onToggle}
                  margin={props.margin}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

type Change = 'added' | 'removed' | null;

function changeOf(
  permission: PlatformPermission,
  ticked: ReadonlySet<PlatformPermission>,
  original: readonly PlatformPermission[],
): Change {
  const wasThere = original.includes(permission);
  if (ticked.has(permission) && !wasThere) return 'added';
  if (!ticked.has(permission) && wasThere) return 'removed';
  return null;
}

type PermissionRowProps = Pick<PermissionGroupsProps, 'onToggle' | 'margin'> & {
  permission: PlatformPermission;
  checked: boolean;
  change: Change;
  locked: boolean;
  unavailable: boolean;
  showUnavailableNote: boolean;
};

function PermissionRow({
  permission,
  checked,
  change,
  locked,
  unavailable,
  showUnavailableNote,
  onToggle,
  margin,
}: PermissionRowProps) {
  const t = useTranslations('access');
  // Unique per row: Next keeps a page left behind mounted (hidden), so an id made of the key would repeat.
  const id = useId();
  const disabled = !onToggle || locked || unavailable;

  return (
    <li
      className={cn(
        'relative border-t first:border-t-0',
        margin && `grid ${MARGIN_COLUMNS}`,
        change && "before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:content-['']",
        change === 'added' && 'bg-primary/5 before:bg-primary',
        change === 'removed' && 'bg-destructive/4 before:bg-destructive',
        !change && locked && 'bg-muted/40',
      )}
    >
      <div className="flex gap-3 px-5 py-3.5">
        <Checkbox
          id={id}
          className="mt-0.5"
          checked={checked}
          disabled={disabled}
          onCheckedChange={() => onToggle?.(permission)}
        />
        <div className="min-w-0 flex-1">
          <label
            htmlFor={id}
            className={cn(
              'flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm font-medium',
              disabled ? 'cursor-not-allowed' : 'cursor-pointer',
            )}
          >
            <span className={cn(change === 'removed' && 'line-through decoration-destructive/70')}>
              {t(`permissions.${permission}.name`)}
            </span>
            <PermissionFlagTag permission={permission} />
            {locked ? (
              <AccessTag tone="muted">
                <Lock className="size-3" aria-hidden />
                {t('draft.locked')}
              </AccessTag>
            ) : null}
            {!margin && change ? <AccessTag tone={change}>{t(`draft.${change}`)}</AccessTag> : null}
          </label>
          <p className="mt-0.5 text-xs leading-[1.125rem] text-muted-foreground">
            {t(`permissions.${permission}.description`)}
          </p>
          {locked ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs">
              <Lock className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span>{t('draft.lockedNote')}</span>
            </p>
          ) : null}
          {unavailable && showUnavailableNote ? (
            <p className="mt-1.5 text-xs text-muted-foreground">{t('draft.unavailableNote')}</p>
          ) : null}
        </div>
      </div>
      {margin ? (
        <div className="pr-5 pb-3.5 pl-12 text-xs leading-[1.125rem] text-muted-foreground empty:hidden min-[720px]:border-l min-[720px]:border-dashed min-[720px]:px-4 min-[720px]:py-3.5 min-[720px]:empty:block">
          {margin(permission)}
        </div>
      ) : null}
    </li>
  );
}
