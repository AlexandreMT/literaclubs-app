'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { v } from '@/shared/components/form/validator';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/components/ui/dialog';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { getErrorMessage } from '@/shared/i18n';
import { createRoleAction } from '../data/access.actions';
import { newRoleSchema, type NewRoleFormData } from '../data/new-role.schema';

const EMPTY_ROLE: NewRoleFormData = { name: '', description: '' };

/** API codes that belong to one field; any other code shows above the form. */
function fieldOf(code: string): keyof NewRoleFormData | null {
  if (code.startsWith('ROLE_NAME_')) return 'name';
  if (code.startsWith('ROLE_DESCRIPTION_')) return 'description';
  return null;
}

type NewRoleDialogProps = {
  /** `outline` is the button inside the "no team role" empty state; the page head uses the filled one. */
  variant?: 'default' | 'outline';
};

/**
 * "Novo papel": asks only the name and the description (plan decision 3). The role is created without
 * permissions, and success leads to its draft, where the permissions are chosen.
 */
export function NewRoleDialog({ variant = 'default' }: NewRoleDialogProps) {
  const t = useTranslations('access.roles.newRole');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<NewRoleFormData>({
    resolver: v.resolver(newRoleSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: EMPTY_ROLE,
  });
  const { register, formState, setError, reset } = form;
  const { errors } = formState;

  const onOpenChange = (next: boolean) => {
    if (isPending) return;
    setOpen(next);
    if (!next) {
      reset(EMPTY_ROLE);
      setFormError(null);
    }
  };

  const onSubmit = form.handleSubmit((data) => {
    setFormError(null);
    startTransition(async () => {
      const result = await createRoleAction({ name: data.name, description: data.description });

      if (result.ok) {
        // Next keeps the list mounted (hidden) after leaving it: close the dialog so coming back finds it closed.
        setOpen(false);
        reset(EMPTY_ROLE);
        router.push(`/admin/roles/${encodeURIComponent(result.data.ref)}`);
        return;
      }

      const unplaced: string[] = [];
      for (const code of result.errors) {
        const field = fieldOf(code);
        if (field) setError(field, { type: 'server', message: getErrorMessage(code) }, { shouldFocus: true });
        else unplaced.push(code);
      }
      if (unplaced.length > 0) setFormError(getErrorMessage({ errors: unplaced }));
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant={variant}>
          <Plus className="size-4" aria-hidden />
          {t('open')}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogTitle className="text-xl">{t('title')}</DialogTitle>
        <DialogDescription className="mt-2">{t('description')}</DialogDescription>
        <form onSubmit={onSubmit} noValidate className="mt-4 grid gap-4">
          {formError ? (
            <Notice tone="error">
              <p>{formError}</p>
            </Notice>
          ) : null}
          <FormField id="new-role-name" labelVariant="overline" label={t('name')} error={errors.name?.message}>
            {(control) => (
              <Input {...control} autoComplete="off" placeholder={t('namePlaceholder')} {...register('name')} />
            )}
          </FormField>
          <FormField
            id="new-role-description"
            labelVariant="overline"
            label={t('descriptionLabel')}
            error={errors.description?.message}
          >
            {(control) => (
              <Input
                {...control}
                autoComplete="off"
                placeholder={t('descriptionPlaceholder')}
                {...register('description')}
              />
            )}
          </FormField>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
