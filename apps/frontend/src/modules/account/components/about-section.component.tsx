'use client';

import { useEffect, useId, useTransition } from 'react';
import { useForm, useWatch, type FieldPath } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { MyProfileDTO } from '@literaclubs/account';
import { v } from '@/shared/components/form/validator';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { getErrorMessage } from '@/shared/i18n';
import { aboutSchema, type AboutFormData } from '../data/about.schema';
import { updateAboutAction } from '../data/profile.actions';
import { setServerErrors } from '../data/profile-form.util';
import type { ProfileSectionControls } from './profile-page.component';
import {
  PendingChangesNotice,
  ProfileSection,
  ProfileSectionActions,
  ProfileSectionSummary,
} from './profile-section.component';

const FIELD_BY_ERROR_CODE: Readonly<Record<string, FieldPath<AboutFormData>>> = {
  NAME_TOO_SHORT: 'name',
  NAME_TOO_LONG: 'name',
  MUST_HAVE_FIRST_AND_LAST_NAME: 'name',
  BIO_TOO_SHORT: 'bio',
  BIO_TOO_LONG: 'bio',
};

type AboutSectionProps = ProfileSectionControls & { profile: MyProfileDTO };

/** "Sobre você": the display name and the bio. */
export function AboutSection(props: AboutSectionProps) {
  const t = useTranslations('profile');
  const { profile, openSection, onOpen } = props;

  if (openSection === 'about') return <AboutForm {...props} />;

  return (
    <ProfileSection
      id="about"
      title={t('about.title')}
      isOpen={false}
      onEdit={() => onOpen('about')}
      summary={<ProfileSectionSummary>{profile.bio ?? t('about.empty')}</ProfileSectionSummary>}
    />
  );
}

/** Mounted only while the section is open, so each opening starts from the saved profile. */
function AboutForm({ profile, pendingTarget, onClose, onDirtyChange, onKeepEditing, onSaved }: AboutSectionProps) {
  const t = useTranslations('profile');
  const nameId = useId();
  const bioId = useId();
  const [isSaving, startTransition] = useTransition();
  const title = t('about.title');

  const form = useForm<AboutFormData>({
    resolver: v.resolver(aboutSchema),
    mode: 'onTouched',
    defaultValues: { name: profile.name, bio: profile.bio ?? '' },
  });
  const { register, formState, control } = form;
  const { errors, isDirty } = formState;
  const bio = useWatch({ control, name: 'bio' }) ?? '';

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    form.setFocus('name');
  }, [form]);

  const onSubmit = form.handleSubmit(
    (data) => {
      startTransition(async () => {
        const result = await updateAboutAction({ name: data.name, bio: data.bio ?? '' });
        if (result.ok) {
          onSaved(result.data, title);
          return;
        }
        onKeepEditing();
        const unmapped = setServerErrors(form, result.errors, FIELD_BY_ERROR_CODE);
        if (unmapped.length > 0) toast.error(getErrorMessage({ errors: unmapped }));
      });
    },
    () => onKeepEditing(),
  );

  const pendingNotice =
    pendingTarget !== null ? (
      <PendingChangesNotice section={title} isSaving={isSaving} onSave={() => void onSubmit()} onDiscard={onClose} />
    ) : undefined;

  return (
    <ProfileSection id="about" title={title} isOpen pendingNotice={pendingNotice}>
      <form onSubmit={onSubmit} noValidate>
        <div className="mt-4 grid gap-4">
          <FormField labelVariant="overline" id={nameId} label={t('about.name')} error={errors.name?.message}>
            {(fieldControl) => <Input {...fieldControl} autoComplete="name" {...register('name')} />}
          </FormField>
          <FormField labelVariant="overline" id={bioId} label={t('about.bio')} error={errors.bio?.message}>
            {(fieldControl) => (
              <>
                <Textarea {...fieldControl} rows={4} {...register('bio')} />
                <p className="mt-1 text-right text-xs text-muted-foreground tabular-nums">
                  {t('about.count', { count: bio.length })}
                </p>
              </>
            )}
          </FormField>
        </div>
        <ProfileSectionActions isSaving={isSaving} onCancel={onClose} />
      </form>
    </ProfileSection>
  );
}
