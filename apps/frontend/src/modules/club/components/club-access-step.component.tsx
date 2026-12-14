'use client';

import { Controller, useWatch } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { CLUB_RULES_MAX_LENGTH } from '@literaclubs/club';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import type { ClubStepFieldsProps } from '../data/club-wizard-form.util';
import { CharacterCounter } from './character-counter.component';
import { ClubOptionCards } from './club-choice-fields.component';
import { ClubFieldError, ClubFieldLabel } from './club-field-label.component';

const VISIBILITIES = ['public', 'private'] as const;
const JOIN_POLICIES = ['open', 'approval', 'invite_only'] as const;

/** Step 4, "Quem entra": visibility, entry, an optional member limit and the rules. Joining is always free. */
export function ClubAccessStep({ form, idOf }: ClubStepFieldsProps) {
  const t = useTranslations('club');
  const { register, control, formState } = form;
  const rules = useWatch({ control, name: 'rules' });
  const errors = formState.errors;

  return (
    <>
      <Controller
        control={control}
        name="visibility"
        render={({ field }) => (
          <ClubOptionCards
            id={idOf('visibility')}
            name={idOf('visibility')}
            legend={t('fields.visibility.label')}
            options={VISIBILITIES.map((value) => ({
              value,
              label: t(`options.visibility.${value}.label`),
              hint: t(`options.visibility.${value}.hint`),
            }))}
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              form.clearErrors('visibility');
            }}
            error={errors.visibility?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="joinPolicy"
        render={({ field }) => (
          <ClubOptionCards
            id={idOf('joinPolicy')}
            name={idOf('joinPolicy')}
            legend={t('fields.joinPolicy.label')}
            options={JOIN_POLICIES.map((value) => ({
              value,
              label: t(`options.joinPolicy.${value}.label`),
              hint: t(`options.joinPolicy.${value}.hint`),
            }))}
            value={field.value}
            onChange={(value) => {
              field.onChange(value);
              form.clearErrors('joinPolicy');
            }}
            error={errors.joinPolicy?.message}
          />
        )}
      />

      <div>
        <ClubFieldLabel htmlFor={idOf('memberLimit')} optional>
          {t('fields.memberLimit.label')}
        </ClubFieldLabel>
        <Input
          id={idOf('memberLimit')}
          inputMode="numeric"
          autoComplete="off"
          className="mt-2 max-w-32"
          aria-invalid={errors.memberLimit !== undefined}
          {...register('memberLimit', { onChange: () => form.clearErrors('memberLimit') })}
        />
        <ClubFieldError message={errors.memberLimit?.message} />
        <p className="mt-1.5 text-xs text-muted-foreground">{t('fields.memberLimit.hint')}</p>
      </div>

      <div>
        <ClubFieldLabel htmlFor={idOf('rules')}>{t('fields.rules.label')}</ClubFieldLabel>
        <Textarea
          id={idOf('rules')}
          rows={4}
          className="mt-2"
          aria-invalid={errors.rules !== undefined}
          {...register('rules', { onChange: () => form.clearErrors('rules') })}
        />
        <ClubFieldError message={errors.rules?.message} />
        <CharacterCounter length={rules.length} max={CLUB_RULES_MAX_LENGTH} />
      </div>
    </>
  );
}
