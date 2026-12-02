'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { PasswordInput } from '@/shared/components/ui/password-input.component';
import { PasswordRequirements } from '@/shared/components/ui/password-requirements.component';
import { useSignUp } from '../data/use-sign-up';

export function SignUpForm() {
  const t = useTranslations();
  const { form, onSubmit, isPending } = useSignUp();
  const { register, formState, watch } = form;
  const { errors } = formState;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormField id="sign-up-name" label={t('auth.fields.name')} error={errors.name?.message}>
        {(control) => <Input {...control} autoComplete="name" {...register('name')} />}
      </FormField>
      <FormField id="sign-up-email" label={t('auth.fields.email')} error={errors.email?.message}>
        {(control) => <Input {...control} type="email" autoComplete="email" {...register('email')} />}
      </FormField>
      <FormField id="sign-up-password" label={t('auth.fields.password')} error={errors.password?.message}>
        {(control) => (
          <>
            <PasswordInput {...control} autoComplete="new-password" {...register('password')} />
            <PasswordRequirements value={watch('password') ?? ''} />
          </>
        )}
      </FormField>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? t('auth.signUp.submitting') : t('auth.signUp.submit')}
      </Button>
    </form>
  );
}
