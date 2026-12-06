'use client';

import { useEffect, useId, useTransition } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { MyProfileDTO } from '@literaclubs/account';
import { v } from '@/shared/components/form/validator';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { PasswordInput } from '@/shared/components/ui/password-input.component';
import { getErrorMessage } from '@/shared/i18n';
import { emailChangeSchema, type EmailChangeFormData } from '../data/email-change.schema';
import { requestEmailChangeAction } from '../data/profile.actions';
import { setServerErrors } from '../data/profile-form.util';
import {
  PendingChangesNotice,
  ProfileSection,
  ProfileSectionActions,
  type ProfileSectionControls,
} from './profile-section.component';

type EmailChangeFormProps = ProfileSectionControls & {
  profile: MyProfileDTO;
  onEmailChangeSent: () => void;
};

const FIELD_BY_ERROR_CODE: Readonly<Record<string, FieldPath<EmailChangeFormData>>> = {
  INVALID_EMAIL: 'newEmail',
  EMAIL_UNCHANGED: 'newEmail',
  INVALID_CURRENT_PASSWORD: 'currentPassword',
};

/** "Alterando e-mail": mounted only while open. Asks for a link to the new address; nothing changes until it is used. */
export function EmailChangeForm({
  profile,
  pendingTarget,
  onClose,
  onDirtyChange,
  onKeepEditing,
  onEmailChangeSent,
}: EmailChangeFormProps) {
  const t = useTranslations('profile');
  const newEmailId = useId();
  const passwordId = useId();
  const [isSaving, startTransition] = useTransition();

  const form = useForm<EmailChangeFormData>({
    resolver: v.resolver(emailChangeSchema),
    mode: 'onTouched',
    defaultValues: { newEmail: '', currentPassword: '' },
  });
  const { register, formState } = form;
  const { errors, isDirty } = formState;

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    form.setFocus('newEmail');
  }, [form]);

  const onSubmit = form.handleSubmit(
    (data) => {
      startTransition(async () => {
        const result = await requestEmailChangeAction({
          newEmail: data.newEmail ?? '',
          currentPassword: data.currentPassword ?? '',
        });
        if (result.ok) {
          onEmailChangeSent();
          return;
        }
        onKeepEditing();
        const unmapped = setServerErrors(form, result.errors, FIELD_BY_ERROR_CODE);
        if (unmapped.length > 0) toast.error(getErrorMessage({ errors: unmapped }));
      });
    },
    () => onKeepEditing(),
  );

  const title = t('account.title');
  const pendingNotice =
    pendingTarget !== null ? (
      <PendingChangesNotice section={title} isSaving={isSaving} onSave={() => void onSubmit()} onDiscard={onClose} />
    ) : undefined;

  return (
    <ProfileSection
      id="email"
      title={title}
      isOpen
      editLabel={t('account.changingEmail')}
      pendingNotice={pendingNotice}
    >
      <form onSubmit={onSubmit} noValidate>
        <p className="mt-2 text-sm">{t('account.currentEmail', { email: profile.email })}</p>
        <div className="mt-4 grid gap-4">
          <FormField
            labelVariant="overline"
            id={newEmailId}
            label={t('account.newEmail')}
            error={errors.newEmail?.message}
          >
            {(control) => <Input {...control} type="email" autoComplete="email" {...register('newEmail')} />}
          </FormField>
          <FormField
            labelVariant="overline"
            id={passwordId}
            label={t('account.currentPassword')}
            hint={t('account.emailHint')}
            error={errors.currentPassword?.message}
          >
            {(control) => (
              <PasswordInput {...control} autoComplete="current-password" {...register('currentPassword')} />
            )}
          </FormField>
        </div>
        <ProfileSectionActions isSaving={isSaving} onCancel={onClose} submitLabel={t('account.sendConfirmation')} />
      </form>
    </ProfileSection>
  );
}
