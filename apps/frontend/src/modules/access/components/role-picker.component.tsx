'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import type { RoleDetailDTO } from '@literaclubs/access';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { hasEveryPermission, permissionsOfRoles, sensitiveCountOf } from '../data/team.util';

export type RolePickerProps = {
  options: readonly RoleDetailDTO[];
  chosenIds: readonly string[];
  onToggle(roleId: string, checked: boolean): void;
};

/** The mockup's `.k-pick`: one row per role, the whole row as the checkbox's label. */
export function RolePicker({ options, chosenIds, onToggle }: RolePickerProps) {
  const idPrefix = useId();

  return (
    <ul className="mt-2 rounded-sm border">
      {options.map((role) => {
        const id = `${idPrefix}-${role.id}`;
        return (
          <li key={role.id} className="border-t first:border-t-0">
            <label htmlFor={id} className="flex cursor-pointer gap-3 px-3 py-2.5 text-sm">
              <Checkbox
                id={id}
                className="mt-0.5"
                checked={chosenIds.includes(role.id)}
                onCheckedChange={(state) => onToggle(role.id, state === true)}
              />
              <span>
                {role.name}
                <RoleSummary role={role} />
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** "Todas as permissões, inclusive esta área", or "{n} permissões, {k} com dados pessoais". */
function RoleSummary({ role }: { role: RoleDetailDTO }) {
  const t = useTranslations('access.assign');
  const permissions = permissionsOfRoles([role]);
  const sensitive = sensitiveCountOf(permissions);
  const text = hasEveryPermission(role)
    ? t('allPermissions')
    : `${t('permissions', { count: permissions.length })}${sensitive > 0 ? t('sensitive', { count: sensitive }) : ''}`;

  return <span className="block text-xs text-muted-foreground">{text}</span>;
}
