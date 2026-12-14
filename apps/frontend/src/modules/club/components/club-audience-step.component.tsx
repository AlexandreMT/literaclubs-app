'use client';

import { Controller, useWatch } from 'react-hook-form';
import { useLocale, useTranslations } from 'next-intl';
import { CLUB_AUDIENCE_MAX_LENGTH, CLUB_CITY_MAX_LENGTH } from '@literaclubs/club';
import { fieldClassName, Input } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/class-name.util';
import { CLUB_COUNTRY_OPTIONS, CLUB_LANGUAGE_OPTIONS } from '../data/club.constant';
import { countryOptionsOf, languageOptionsOf } from '../data/club-option.util';
import type { ClubStepFieldsProps } from '../data/club-wizard-form.util';
import { ClubChoiceChips } from './club-choice-fields.component';
import { ClubFieldError, ClubFieldLabel } from './club-field-label.component';
import { ClubGenrePicker } from './club-genre-picker.component';

const CLUB_TYPES = ['general', 'thematic', 'academic', 'corporate'] as const;
const AGE_RANGES = ['all', '18_29', '30_59', '60_plus'] as const;

/** Step 2, "Para quem": type, genres, language and country, city, audience and age range. */
export function ClubAudienceStep({ form, idOf }: ClubStepFieldsProps) {
  const t = useTranslations('club');
  const locale = useLocale();
  const { register, control, formState } = form;
  const [primaryLanguage, countryCode] = useWatch({ control, name: ['primaryLanguage', 'countryCode'] });
  const errors = formState.errors;

  const languages = languageOptionsOf(CLUB_LANGUAGE_OPTIONS, primaryLanguage, locale);
  const countries = countryOptionsOf(CLUB_COUNTRY_OPTIONS, countryCode, locale);

  return (
    <>
      <Controller
        control={control}
        name="clubType"
        render={({ field }) => (
          <ClubChoiceChips
            id={idOf('clubType')}
            legend={t('fields.clubType.label')}
            options={CLUB_TYPES.map((value) => ({ value, label: t(`options.clubType.${value}`) }))}
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              form.clearErrors('clubType');
            }}
            error={errors.clubType?.message}
          />
        )}
      />

      <div>
        <ClubFieldLabel>{t('fields.genres.label')}</ClubFieldLabel>
        <Controller
          control={control}
          name="genres"
          render={({ field }) => (
            <ClubGenrePicker
              id={idOf('genres')}
              value={field.value}
              onChange={(value) => {
                field.onChange(value);
                form.clearErrors('genres');
              }}
              error={errors.genres?.message}
            />
          )}
        />
      </div>

      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <div>
          <ClubFieldLabel htmlFor={idOf('primaryLanguage')}>{t('fields.primaryLanguage.label')}</ClubFieldLabel>
          <select
            id={idOf('primaryLanguage')}
            className={cn(fieldClassName, 'mt-2 h-10 cursor-pointer')}
            aria-invalid={errors.primaryLanguage !== undefined}
            {...register('primaryLanguage', { onChange: () => form.clearErrors('primaryLanguage') })}
          >
            <option value="" disabled>
              {t('fields.primaryLanguage.placeholder')}
            </option>
            {languages.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ClubFieldError message={errors.primaryLanguage?.message} />
        </div>
        <div>
          <ClubFieldLabel htmlFor={idOf('countryCode')}>{t('fields.countryCode.label')}</ClubFieldLabel>
          <select
            id={idOf('countryCode')}
            className={cn(fieldClassName, 'mt-2 h-10 cursor-pointer')}
            aria-invalid={errors.countryCode !== undefined}
            {...register('countryCode', { onChange: () => form.clearErrors('countryCode') })}
          >
            <option value="" disabled>
              {t('fields.countryCode.placeholder')}
            </option>
            {countries.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ClubFieldError message={errors.countryCode?.message} />
        </div>
      </div>

      <div>
        <ClubFieldLabel htmlFor={idOf('city')} optional>
          {t('fields.city.label')}
        </ClubFieldLabel>
        <Input
          id={idOf('city')}
          className="mt-2"
          maxLength={CLUB_CITY_MAX_LENGTH}
          aria-invalid={errors.city !== undefined}
          {...register('city', { onChange: () => form.clearErrors('city') })}
        />
        <ClubFieldError message={errors.city?.message} />
      </div>

      <div>
        <ClubFieldLabel htmlFor={idOf('audience')} optional>
          {t('fields.audience.label')}
        </ClubFieldLabel>
        <Input
          id={idOf('audience')}
          className="mt-2"
          maxLength={CLUB_AUDIENCE_MAX_LENGTH}
          aria-invalid={errors.audience !== undefined}
          {...register('audience', { onChange: () => form.clearErrors('audience') })}
        />
        <ClubFieldError message={errors.audience?.message} />
      </div>

      <Controller
        control={control}
        name="ageRange"
        render={({ field }) => (
          <ClubChoiceChips
            id={idOf('ageRange')}
            legend={t('fields.ageRange.label')}
            options={AGE_RANGES.map((value) => ({ value, label: t(`options.ageRange.${value}`) }))}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </>
  );
}
