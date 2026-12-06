'use client';

import { useState, useTransition, type BaseSyntheticEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { v } from '@/shared/components/form/validator';
import { getErrorMessage } from '@/shared/i18n';
import type { SignInSubmitAction } from './auth.actions';
import { signInSchema, type SignInFormData } from './sign-in.schema';

const INVALID_CREDENTIALS = 'INVALID_CREDENTIALS';

/** `submitAction` is the composed sign-in Server Action; it stores the session cookie and answers only the route. */
export function useSignIn(
  defaultEmail: string | undefined,
  submitAction: SignInSubmitAction,
): {
  form: UseFormReturn<SignInFormData>;
  onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
  isPending: boolean;
  rememberMe: boolean;
  setRememberMe: (value: boolean) => void;
  formError: string | null;
} {
  const t = useTranslations();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Outside the schema: `v` only validates value objects and the resolver returns just the schema fields.
  const [rememberMe, setRememberMe] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<SignInFormData>({
    resolver: v.resolver(signInSchema),
    mode: 'onTouched',
    shouldFocusError: true,
    defaultValues: { email: defaultEmail ?? '', password: '' },
  });

  const onSubmit = form.handleSubmit((data) => {
    setFormError(null);
    startTransition(async () => {
      const result = await submitAction({ email: data.email, password: data.password, rememberMe });

      if (result.ok) {
        toast.success(t('auth.signIn.welcome'));
        router.replace(result.redirectTo);
        return;
      }

      if (result.errors.includes(INVALID_CREDENTIALS)) {
        setFormError(getErrorMessage({ errors: [INVALID_CREDENTIALS] }));
        return;
      }

      toast.error(getErrorMessage({ errors: result.errors }));
    });
  });

  return { form, onSubmit, isPending, rememberMe, setRememberMe, formError };
}
