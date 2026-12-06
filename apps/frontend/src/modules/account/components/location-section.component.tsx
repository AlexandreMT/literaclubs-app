'use client';

import { useEffect, useId, useMemo, useTransition } from 'react';
import { Controller, useForm, type FieldPath } from 'react-hook-form';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { MyProfileDTO } from '@literaclubs/account';
import { v } from '@/shared/components/form/validator';
import { FormErrorMessage } from '@/shared/components/ui/form-error-message';
import { FormField } from '@/shared/components/ui/form-field.component';
import { fieldClassName, Input } from '@/shared/components/ui/input';
import { getErrorMessage } from '@/shared/i18n';
import { cn } from '@/shared/lib/class-name.util';
import { locationSchema, type LocationFormData } from '../data/location.schema';
import { updateLocationAction } from '../data/profile.actions';
import { countryOptions, languagesListOf, placeOf } from '../data/profile-display.util';
import { setServerErrors } from '../data/profile-form.util';
import { LanguagePicker } from './language-picker.component';
import type { ProfileSectionControls } from './profile-page.component';
import {
  PendingChangesNotice,
  ProfileSection,
  ProfileSectionActions,
  ProfileSectionSummary,
} from './profile-section.component';

const FIELD_BY_ERROR_CODE: Readonly<Record<string, FieldPath<LocationFormData>>> = {
  INVALID_COUNTRY_CODE: 'countryCode',
  CITY_TOO_SHORT: 'city',
  CITY_TOO_LONG: 'city',
  INVALID_LANGUAGE_CODE: 'languages',
  TOO_MANY_LANGUAGES: 'languages',
};

type LocationSectionProps = ProfileSectionControls & { profile: MyProfileDTO };

/** "Onde e em que línguas": country, city and the languages the person reads in. */
export function LocationSection(props: LocationSectionProps) {
  const t = useTranslations('profile');
  const locale = useLocale();
  const { profile, openSection, onOpen } = props;

  if (openSection === 'location') return <LocationForm {...props} />;

  const place = placeOf(profile, locale);
  const languages = profile.languages.length > 0 ? languagesListOf(profile.languages, locale) : null;

  return (
    <ProfileSection
      id="location"
      title={t('location.title')}
      isOpen={false}
      onEdit={() => onOpen('location')}
      summary={
        <ProfileSectionSummary>
          {place === null && languages === null ? t('location.empty') : null}
          {place !== null ? <strong>{place}</strong> : null}
          {place !== null && languages !== null ? ' · ' : null}
          {languages !== null ? t('location.readsIn', { languages }) : null}
        </ProfileSectionSummary>
      }
    />
  );
}

/** Mounted only while the section is open, so each opening starts from the saved profile. */
function LocationForm({
  profile,
  pendingTarget,
  onClose,
  onDirtyChange,
  onKeepEditing,
  onSaved,
}: LocationSectionProps) {
  const t = useTranslations('profile');
  const locale = useLocale();
  const countryId = useId();
  const cityId = useId();
  const languagesLabelId = useId();
  const languagesErrorId = useId();
  const [isSaving, startTransition] = useTransition();
  const countries = useMemo(() => countryOptions(locale), [locale]);
  const title = t('location.title');

  const form = useForm<LocationFormData>({
    resolver: v.resolver(locationSchema),
    mode: 'onTouched',
    defaultValues: {
      countryCode: profile.countryCode ?? '',
      city: profile.city ?? '',
      languages: profile.languages,
    },
  });
  const { register, formState, control } = form;
  const { errors, isDirty } = formState;

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    form.setFocus('countryCode');
  }, [form]);

  const onSubmit = form.handleSubmit(
    (data) => {
      startTransition(async () => {
        const result = await updateLocationAction({
          countryCode: data.countryCode ?? '',
          city: data.city ?? '',
          languages: data.languages ?? [],
        });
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
    <ProfileSection id="location" title={title} isOpen pendingNotice={pendingNotice}>
      <form onSubmit={onSubmit} noValidate>
        <div className="mt-4 grid gap-4">
          <FormField
            labelVariant="overline"
            id={countryId}
            label={t('location.country')}
            error={errors.countryCode?.message}
          >
            {(fieldControl) => (
              <select
                {...fieldControl}
                autoComplete="country"
                className={cn(fieldClassName, 'h-10 cursor-pointer')}
                {...register('countryCode')}
              >
                <option value="">{t('location.noCountry')}</option>
                {countries.map((country) => (
                  <option key={country.value} value={country.value}>
                    {country.label}
                  </option>
                ))}
              </select>
            )}
          </FormField>
          <FormField labelVariant="overline" id={cityId} label={t('location.city')} error={errors.city?.message}>
            {(fieldControl) => <Input {...fieldControl} autoComplete="address-level2" {...register('city')} />}
          </FormField>
          <div
            role="group"
            aria-labelledby={languagesLabelId}
            aria-describedby={errors.languages ? languagesErrorId : undefined}
          >
            <span id={languagesLabelId} className="mb-3 block overline-label leading-[1.2] text-muted-foreground">
              {t('location.languages')}
            </span>
            <Controller
              name="languages"
              control={control}
              render={({ field }) => <LanguagePicker value={field.value ?? []} onChange={field.onChange} />}
            />
            {errors.languages?.message ? (
              <FormErrorMessage className="mt-1.5">
                <span id={languagesErrorId}>{errors.languages.message}</span>
              </FormErrorMessage>
            ) : null}
          </div>
        </div>
        <ProfileSectionActions isSaving={isSaving} onCancel={onClose} />
      </form>
    </ProfileSection>
  );
}
