'use client';

import { useTransition, type BaseSyntheticEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { v } from '@/shared/components/form/validator';
import { getErrorMessage } from '@/shared/i18n';
import { signUpAction } from './auth.actions';
import { signUpSchema, type SignUpFormData } from './sign-up.schema';

const EMAIL_ERRORS = ['EMAIL_ALREADY_IN_USE', 'INVALID_EMAIL'];
const NAME_ERRORS = ['NAME_TOO_SHORT', 'NAME_TOO_LONG', 'MUST_HAVE_FIRST_AND_LAST_NAME'];
const PASSWORD_ERRORS = ['WEAK_PASSWORD'];

type SignUpField = keyof SignUpFormData;

const FIELD_BY_ERROR_CODE: Record<string, SignUpField> = {
  ...Object.fromEntries(EMAIL_ERRORS.map((code) => [code, 'email' as const])),
  ...Object.fromEntries(NAME_ERRORS.map((code) => [code, 'name' as const])),
  ...Object.fromEntries(PASSWORD_ERRORS.map((code) => [code, 'password' as const])),
};

export function useSignUp(): {
  form: UseFormReturn<SignUpFormData>;
  onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
  isPending: boolean;
} {
  const t = useTranslations();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const form = useForm<SignUpFormData>({
    resolver: v.resolver(signUpSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = form.handleSubmit((data) => {
    startTransition(async () => {
      const result = await signUpAction({ name: data.name, email: data.email, password: data.password });

      if (result.ok) {
        toast.success(t('auth.signUp.success'));
        router.push(`/sign-in?email=${encodeURIComponent(data.email)}`);
        return;
      }

      const unmapped: string[] = [];
      let focused = false;
      for (const code of result.errors) {
        const field = FIELD_BY_ERROR_CODE[code];
        if (!field) {
          unmapped.push(code);
          continue;
        }
        form.setError(
          field,
          { type: 'server', message: getErrorMessage({ errors: [code] }) },
          { shouldFocus: !focused },
        );
        focused = true;
      }

      if (unmapped.length > 0) toast.error(getErrorMessage({ errors: unmapped }));
    });
  });

  return { form, onSubmit, isPending };
}
