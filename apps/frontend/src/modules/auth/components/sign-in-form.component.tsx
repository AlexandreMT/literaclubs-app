'use client';

import { CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { FormField } from '@/shared/components/ui/form-field.component';
import { Input } from '@/shared/components/ui/input';
import { PasswordInput } from '@/shared/components/ui/password-input.component';
import { useSignIn } from '../data/use-sign-in';

type SignInFormProps = { defaultEmail?: string };

export function SignInForm({ defaultEmail }: SignInFormProps) {
  const t = useTranslations();
  const { form, onSubmit, isPending, rememberMe, setRememberMe, formError } = useSignIn(defaultEmail);
  const { register, formState } = form;
  const { errors } = formState;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? (
        <div
          role="alert"
          className="flex gap-3 rounded-sm border border-[color-mix(in_oklab,var(--destructive)_45%,var(--border))] bg-[color-mix(in_oklab,var(--destructive)_6%,var(--card))] px-4 py-3.5 text-sm leading-snug text-foreground"
        >
          <CircleAlert className="mt-0.5 size-[1.125rem] shrink-0 text-destructive" aria-hidden />
          <div>
            <p>{formError}</p>
            <p className="mt-1 text-muted-foreground">{t('auth.signIn.credentialsHint')}</p>
          </div>
        </div>
      ) : null}
      <FormField id="sign-in-email" label={t('auth.fields.email')} error={errors.email?.message}>
        {(control) => <Input {...control} type="email" autoComplete="email" {...register('email')} />}
      </FormField>
      <FormField id="sign-in-password" label={t('auth.fields.password')} error={errors.password?.message}>
        {(control) => <PasswordInput {...control} autoComplete="current-password" {...register('password')} />}
      </FormField>
      <div className="flex items-center gap-2">
        <Checkbox
          id="sign-in-remember-me"
          checked={rememberMe}
          onCheckedChange={(checked) => setRememberMe(checked === true)}
        />
        <label htmlFor="sign-in-remember-me" className="text-sm">
          {t('auth.signIn.rememberMe')}
        </label>
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? t('auth.signIn.submitting') : t('auth.signIn.submit')}
      </Button>
    </form>
  );
}
