'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { TriangleAlert } from 'lucide-react';
import type { RoleDetailDTO } from '@literaclubs/access';
import { isPlatformPermission, type PlatformPermission } from '@literaclubs/shared';
import { Button } from '@/shared/components/ui/button';
import { Notice } from '@/shared/components/ui/notice.component';
import { conflictChangesOf } from '../data/role-review.util';
import { actorName } from './role-list.component';

type RoleConflictNoticeProps = {
  /** The version my draft started from. */
  original: RoleDetailDTO;
  /** The version stored now (`details[0]` of `ROLE_VERSION_CONFLICT`). */
  current: RoleDetailDTO;
  /** My changes, still in the draft. */
  changeCount: number;
  onRebase(): void;
  onDiscard(): void;
};

/**
 * Someone else saved the role while I edited (state sheet, "Conflito"): who and when, what they changed
 * between the version I read and the stored one, and the two ways on.
 */
export function RoleConflictNotice({ original, current, changeCount, onRebase, onDiscard }: RoleConflictNoticeProps) {
  const t = useTranslations('access');
  const format = useFormatter();
  const { added, removed, textChanged } = conflictChangesOf(original, current);
  // A key this build does not know yet shows as it came.
  const permissionName = (permission: PlatformPermission) =>
    isPlatformPermission(permission) ? t(`permissions.${permission}.name`) : permission;
  const quoted = (permissions: PlatformPermission[]) =>
    format.list(permissions.map((permission) => `“${permissionName(permission)}”`));

  const changes = [
    added.length > 0 ? t('conflict.added', { count: added.length, permissions: quoted(added) }) : null,
    removed.length > 0 ? t('conflict.removed', { count: removed.length, permissions: quoted(removed) }) : null,
    textChanged ? t('conflict.textChanged') : null,
  ].filter((part) => part !== null);

  return (
    <Notice tone="error" icon={TriangleAlert} className="mt-6">
      <p>
        {t.rich('conflict.title', {
          name: actorName(current.updatedBy, t('draft.system'), t('draft.removedAccount')),
          role: original.name,
          time: format.dateTime(new Date(current.updatedAt), { hour: '2-digit', minute: '2-digit' }),
          b: (chunks) => <b className="font-bold">{chunks}</b>,
        })}
      </p>
      <p>{[...changes, t('conflict.draftKept', { count: changeCount })].join(' ')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={onRebase}>
          {t('conflict.rebase')}
        </Button>
        <Button size="sm" variant="outline" onClick={onDiscard}>
          {t('conflict.discard')}
        </Button>
      </div>
    </Notice>
  );
}
