'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import type { RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import { isPlatformPermission } from '@literaclubs/shared';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { Notice } from '@/shared/components/ui/notice.component';
import { DEFAULT_API_ERROR } from '@/modules/account/data/auth.constant';
import { getErrorMessage } from '@/shared/i18n';
import { deleteRoleAction, previewRoleChangeAction } from '../data/access.actions';

type Effect =
  { status: 'loading' } | { status: 'ready'; preview: RoleChangePreviewDTO } | { status: 'error'; errors: string[] };

/**
 * "Apagar este papel" (C6) for a role the team created, with its confirmation (state sheet). The dialog
 * describes the effect from the preview of a draft without any permission, and its button sends
 * `confirmed: true`: the person already read who loses what.
 */
export function DeleteRoleSection({ role }: { role: RoleDetailDTO }) {
  const t = useTranslations('access.deleteRole');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [effect, setEffect] = useState<Effect>({ status: 'loading' });
  const [deleteErrors, setDeleteErrors] = useState<string[]>([]);
  const [isDeleting, startDeleting] = useTransition();

  const measure = async () => {
    setEffect({ status: 'loading' });
    const result = await previewRoleChangeAction(role.ref, {
      name: role.name,
      description: role.description,
      permissions: [],
      expectedVersion: role.version,
    }).catch(() => null);
    if (result === null) setEffect({ status: 'error', errors: [DEFAULT_API_ERROR] });
    else setEffect(result.ok ? { status: 'ready', preview: result.data } : { status: 'error', errors: result.errors });
  };

  const onOpenChange = (next: boolean) => {
    if (isDeleting) return;
    setOpen(next);
    setDeleteErrors([]);
    if (next) void measure();
  };

  const onDelete = () =>
    startDeleting(async () => {
      const result = await deleteRoleAction(role.ref, { confirmed: true });
      if (!result.ok) {
        setDeleteErrors(result.errors);
        return;
      }
      toast(t('deleted', { role: role.name }));
      setOpen(false);
      router.push('/admin/roles');
      router.refresh();
    });

  return (
    <section className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-sm border border-destructive/30 bg-card p-5">
      <div>
        <h2 className="font-sans text-base font-semibold tracking-normal">{t('sectionTitle')}</h2>
        <p className="text-sm text-muted-foreground">{t('sectionDescription', { count: role.peopleCount })}</p>
      </div>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="destructiveOutline">
            <Trash2 className="size-4" aria-hidden />
            {t('open')}
          </Button>
        </DialogTrigger>
        <DialogContent role="alertdialog" className="max-w-lg">
          <DialogTitle className="text-xl">{t('title', { role: role.name })}</DialogTitle>
          <DeleteEffect effect={effect} />
          {deleteErrors.length > 0 ? (
            <Notice tone="error" className="mt-4">
              <p>{getErrorMessage({ errors: deleteErrors })}</p>
            </Notice>
          ) : null}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isDeleting}>
              {t('cancel')}
            </Button>
            <Button variant="destructive" onClick={onDelete} disabled={effect.status !== 'ready' || isDeleting}>
              <Trash2 className="size-4" aria-hidden />
              {isDeleting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function DeleteEffect({ effect }: { effect: Effect }) {
  const t = useTranslations('access');
  const format = useFormatter();

  if (effect.status === 'loading') {
    return (
      <DialogDescription className="mt-2" role="status">
        {t('deleteRole.loading')}
      </DialogDescription>
    );
  }
  if (effect.status === 'error') {
    return (
      <>
        <DialogDescription className="sr-only">{t('deleteRole.irreversible')}</DialogDescription>
        <Notice tone="error" className="mt-4">
          <p>{getErrorMessage({ errors: effect.errors })}</p>
        </Notice>
      </>
    );
  }

  const { people, confirmation } = effect.preview;
  const names = format.list(people.map((person) => person.account.name));
  const stopsPanel = people.filter((person) => person.opensPanelBefore && !person.opensPanelAfter);
  const lostKeys = confirmation.lost.filter(isPlatformPermission);
  const lost = lostKeys.map((permission) => `“${t(`permissions.${permission}.name`)}”`);
  const losers = people.filter((person) => person.losses.some((permission) => lostKeys.includes(permission)));

  return (
    <DialogDescription asChild>
      <div className="mt-2 grid gap-1.5">
        <p>
          {t('deleteRole.people', { count: people.length, names })}{' '}
          {stopsPanel.length > 0
            ? t('deleteRole.stopsPanel', {
                count: stopsPanel.length,
                names: format.list(stopsPanel.map((person) => person.account.name)),
              })
            : null}
        </p>
        {losers.length > 0 && lost.length > 0 ? (
          <p>
            {t('deleteRole.sensitive', {
              count: losers.length,
              names: format.list(losers.map((person) => person.account.name)),
              permissions: format.list(lost),
            })}
          </p>
        ) : null}
        <p>{t('deleteRole.irreversible')}</p>
      </div>
    </DialogDescription>
  );
}
