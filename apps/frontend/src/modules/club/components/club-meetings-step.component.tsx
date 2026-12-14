'use client';

import { Controller } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { fieldClassName } from '@/shared/components/ui/input';
import { cn } from '@/shared/lib/class-name.util';
import type { ClubStepFieldsProps } from '../data/club-wizard-form.util';
import { ClubOptionCards } from './club-choice-fields.component';
import { ClubFieldError, ClubFieldLabel } from './club-field-label.component';
import { ClubTimeZonePicker } from './club-time-zone-picker.component';

const FORMATS = ['in_person', 'online', 'hybrid'] as const;
const CADENCES = ['weekly', 'biweekly', 'monthly', 'no_fixed_date'] as const;

export type ClubMeetingsStepProps = ClubStepFieldsProps & {
  /** The zone came from the browser (the draft had none yet): the hint says so. */
  timeZoneDetected: boolean;
};

/** Step 3, "Encontros": format, cadence and time zone; the meeting dates come later, in the club's agenda. */
export function ClubMeetingsStep({ form, idOf, timeZoneDetected }: ClubMeetingsStepProps) {
  const t = useTranslations('club');
  const { register, control, formState } = form;
  const errors = formState.errors;

  return (
    <>
      <Controller
        control={control}
        name="format"
        render={({ field }) => (
          <ClubOptionCards
            id={idOf('format')}
            name={idOf('format')}
            legend={t('fields.format.label')}
            options={FORMATS.map((value) => ({
              value,
              label: t(`options.format.${value}.label`),
              hint: t(`options.format.${value}.hint`),
            }))}
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              form.clearErrors('format');
            }}
            error={errors.format?.message}
          />
        )}
      />

      <div>
        <ClubFieldLabel htmlFor={idOf('meetingCadence')}>{t('fields.meetingCadence.label')}</ClubFieldLabel>
        <select
          id={idOf('meetingCadence')}
          className={cn(fieldClassName, 'mt-2 h-10 cursor-pointer')}
          aria-invalid={errors.meetingCadence !== undefined}
          {...register('meetingCadence', { onChange: () => form.clearErrors('meetingCadence') })}
        >
          <option value="" disabled>
            {t('fields.meetingCadence.placeholder')}
          </option>
          {CADENCES.map((value) => (
            <option key={value} value={value}>
              {t(`options.meetingCadence.${value}`)}
            </option>
          ))}
        </select>
        <ClubFieldError message={errors.meetingCadence?.message} />
        <p className="mt-1.5 text-xs text-muted-foreground">{t('fields.meetingCadence.hint')}</p>
      </div>

      <div>
        <ClubFieldLabel htmlFor={idOf('timeZone')}>{t('fields.timeZone.label')}</ClubFieldLabel>
        <div className="mt-2">
          <Controller
            control={control}
            name="timeZone"
            render={({ field }) => (
              <ClubTimeZonePicker
                id={idOf('timeZone')}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  form.clearErrors('timeZone');
                }}
              />
            )}
          />
        </div>
        <ClubFieldError message={errors.timeZone?.message} />
        <p className="mt-1.5 text-xs text-muted-foreground">
          {timeZoneDetected ? t('fields.timeZone.detected') : t('fields.timeZone.hint')}
        </p>
      </div>
    </>
  );
}
