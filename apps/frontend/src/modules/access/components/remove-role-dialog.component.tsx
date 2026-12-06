'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import type { RoleDetailDTO, RoleRefDTO, TeamMemberDTO } from '@literaclubs/access';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/modules/account/data/auth.constant';
import { getErrorMessage } from '@/shared/i18n';
import { unassignRoleAction } from '../data/access.actions';
import { firstNameOf, permissionsOfRoles, removalEffect } from '../data/team.util';

type RemoveRoleDialogProps = {
  account: TeamMemberDTO['account'];
  role: RoleRefDTO;
  /** The details of the roles the person holds now, from the roles already loaded. */
  held: readonly RoleDetailDTO[];
};

/**
 * The "x" on a role of someone on the team and its confirmation ("Remover um papel"): the dialog says
 * what the person loses, and its button sends `confirmed: true`. The API recomputes the effect and
 * applies the locks (own or last Super admin) on its own.
 */
export function RemoveRoleDialog({ account, role, held }: RemoveRoleDialogProps) {
  const t = useTranslations('access');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [isRemoving, startRemoving] = useTransition();

  const onOpenChange = (next: boolean) => {
    if (isRemoving) return;
    setOpen(next);
    setErrors([]);
  };

  const onRemove = () =>
    startRemoving(async () => {
      const result = await unassignRoleAction(account.id, role.ref, { confirmed: true }).catch(() => null);
      if (result === null || !result.ok) {
        setErrors(result === null ? [DEFAULT_API_ERROR] : result.errors);
        return;
      }
      toast(t('remove.removed', { role: role.name, name: account.name }));
      setOpen(false);
      router.refresh();
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        aria-label={t('team.remove', { role: role.name, name: account.name })}
        className="inline-flex cursor-pointer rounded-sm p-0.5 text-muted-foreground transition-[opacity,background-color,color] duration-150 hover:bg-ink/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <X className="size-3" aria-hidden />
      </DialogTrigger>
      <DialogContent role="alertdialog" className="max-w-lg">
        <DialogTitle className="text-xl">{t('remove.title', { role: role.name, name: account.name })}</DialogTitle>
        <DialogDescription className="mt-2">
          <RemovalLead name={firstNameOf(account.name)} role={role} held={held} />
        </DialogDescription>
        {errors.length > 0 ? (
          <Notice tone="error" className="mt-4">
            <p>{getErrorMessage({ errors })}</p>
          </Notice>
        ) : null}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isRemoving}>
            {t('remove.cancel')}
          </Button>
          <Button variant="destructive" onClick={onRemove} disabled={isRemoving}>
            {isRemoving ? t('remove.submitting') : t('remove.submit')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** "Joana perde as 6 permissões de Moderação e deixa de abrir o painel, porque não tem outro papel." */
function RemovalLead({ name, role, held }: { name: string; role: RoleRefDTO; held: readonly RoleDetailDTO[] }) {
  const t = useTranslations('access.remove');
  const removing = held.find((entry) => entry.id === role.id);
  if (!removing) return t('lead', { shape: 'unknown', name, role: role.name, count: 0, panel: 'other' });

  const { lost, opensPanelAfter } = removalEffect(held, removing);
  const total = permissionsOfRoles([removing]).length;
  const shape = total === 0 ? 'empty' : lost.length === total ? 'all' : lost.length === 0 ? 'kept' : 'some';
  return t('lead', {
    shape,
    name,
    role: role.name,
    count: lost.length,
    panel: !opensPanelAfter && lost.length > 0 ? 'stops' : 'other',
  });
}
