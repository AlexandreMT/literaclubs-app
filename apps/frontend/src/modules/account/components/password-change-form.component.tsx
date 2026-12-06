'use client';

import { useEffect, useId, useTransition } from 'react';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { MyProfileDTO } from '@literaclubs/account';
import { v } from '@/shared/components/form/validator';
import { FormField } from '@/shared/components/ui/form-field.component';
import { PasswordInput } from '@/shared/components/ui/password-input.component';
import { PasswordRequirements } from '@/shared/components/ui/password-requirements.component';
import { getErrorMessage } from '@/shared/i18n';
import { passwordChangeSchema, type PasswordChangeFormData } from '../data/password-change.schema';
import { changePasswordAction } from '../data/profile.actions';
import { setServerErrors } from '../data/profile-form.util';
import {
  PendingChangesNotice,
  ProfileSection,
  ProfileSectionActions,
  type ProfileSectionControls,
} from './profile-section.component';

type PasswordChangeFormProps = ProfileSectionControls & { profile: MyProfileDTO };

const FIELD_BY_ERROR_CODE: Readonly<Record<string, FieldPath<PasswordChangeFormData>>> = {
  INVALID_CURRENT_PASSWORD: 'currentPassword',
  WEAK_PASSWORD: 'newPassword',
  PASSWORD_UNCHANGED: 'newPassword',
  STRONG_PASSWORD_TOO_WEAK: 'newPassword',
  PASSWORD_WEAK: 'newPassword',
  PASSWORD_INVALID_FORMAT: 'newPassword',
};

/** "Alterando senha": mounted only while open. */
export function PasswordChangeForm({
  profile,
  pendingTarget,
  onClose,
  onDirtyChange,
  onKeepEditing,
  onSaved,
}: PasswordChangeFormProps) {
  const t = useTranslations('profile');
  const currentId = useId();
  const newId = useId();
  const rulesId = useId();
  const [isSaving, startTransition] = useTransition();

  const form = useForm<PasswordChangeFormData>({
    resolver: v.resolver(passwordChangeSchema),
    mode: 'onTouched',
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const { register, formState, control } = form;
  const { errors, isDirty } = formState;
  const newPassword = useWatch({ control, name: 'newPassword' }) ?? '';

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    form.setFocus('currentPassword');
  }, [form]);

  const onSubmit = form.handleSubmit(
    (data) => {
      startTransition(async () => {
        const result = await changePasswordAction({
          currentPassword: data.currentPassword ?? '',
          newPassword: data.newPassword ?? '',
        });
        if (result.ok) {
          // data is null when only the profile re-read failed: the change itself went through.
          const saved = result.data ?? { ...profile, passwordChangedAt: new Date().toISOString() };
          onSaved(saved, t('account.password'), t('account.passwordSaved'));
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
      id="password"
      title={title}
      isOpen
      editLabel={t('account.changingPassword')}
      pendingNotice={pendingNotice}
    >
      <form onSubmit={onSubmit} noValidate>
        <div className="mt-4 grid gap-4">
          <FormField
            labelVariant="overline"
            id={currentId}
            label={t('account.currentPassword')}
            error={errors.currentPassword?.message}
          >
            {(field) => <PasswordInput {...field} autoComplete="current-password" {...register('currentPassword')} />}
          </FormField>
          <FormField
            labelVariant="overline"
            id={newId}
            label={t('account.newPassword')}
            error={errors.newPassword?.message}
          >
            {(field) => (
              <>
                <PasswordInput
                  {...field}
                  aria-describedby={[field['aria-describedby'], rulesId].filter(Boolean).join(' ')}
                  autoComplete="new-password"
                  {...register('newPassword')}
                />
                <PasswordRequirements id={rulesId} value={newPassword} invalid={Boolean(errors.newPassword)} />
              </>
            )}
          </FormField>
        </div>
        <ProfileSectionActions isSaving={isSaving} onCancel={onClose} />
      </form>
    </ProfileSection>
  );
}
