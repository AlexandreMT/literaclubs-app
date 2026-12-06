'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { Notice } from '@/shared/components/ui/notice.component';
import { PasswordInput } from '@/shared/components/ui/password-input.component';
import type { SignInSubmitAction } from '../data/auth.actions';
import { useSignIn } from '../data/use-sign-in';

type SignInFormProps = { defaultEmail?: string; signInAction: SignInSubmitAction };

export function SignInForm({ defaultEmail, signInAction }: SignInFormProps) {
  const t = useTranslations();
  const { form, onSubmit, isPending, rememberMe, setRememberMe, formError } = useSignIn(defaultEmail, signInAction);
  const { register, formState } = form;
  const { errors } = formState;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {formError ? (
        <Notice tone="error">
          <p>{formError}</p>
          <p>{t('auth.signIn.credentialsHint')}</p>
        </Notice>
      ) : null}
      <FormField
        id="sign-in-email"
        labelVariant="overline"
        label={t('auth.fields.email')}
        error={errors.email?.message}
      >
        {(control) => <Input {...control} type="email" autoComplete="email" {...register('email')} />}
      </FormField>
      <FormField
        id="sign-in-password"
        labelVariant="overline"
        label={t('auth.fields.password')}
        error={errors.password?.message}
      >
        {(control) => <PasswordInput {...control} autoComplete="current-password" {...register('password')} />}
      </FormField>
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={rememberMe}
          onChange={(event) => setRememberMe(event.target.checked)}
        />
        {t('auth.signIn.rememberMe')}
      </label>
      <Button type="submit" size="block" disabled={isPending}>
        {isPending ? t('auth.signIn.submitting') : t('auth.signIn.submit')}
      </Button>
    </form>
  );
}
