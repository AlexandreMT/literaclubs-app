'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button, buttonVariants } from '@/shared/components/ui/button';
import { Notice } from '@/shared/components/ui/notice.component';
import { getErrorMessage } from '@/shared/i18n';
import { PROFILE_ROUTE, SIGN_IN_ROUTE } from '@/shared/routes.constant';
import { confirmEmailChangeAction } from '../data/profile.actions';

type Status =
  | { kind: 'idle' }
  | { kind: 'confirmed'; signedIn: boolean }
  | { kind: 'invalid' }
  | { kind: 'inUse'; message: string }
  | { kind: 'failed'; message: string };

const LINK_INVALID = 'EMAIL_CHANGE_LINK_INVALID';
const EMAIL_IN_USE = 'EMAIL_ALREADY_IN_USE';

/**
 * `/confirm-email`: the e-mail changes only when the person presses the button, never when the page loads
 * (link scanners open the GET). A missing token is the invalid state.
 */
export function ConfirmEmail({ token }: { token: string | null }) {
  const t = useTranslations('confirmEmail');
  const [status, setStatus] = useState<Status>(token === null ? { kind: 'invalid' } : { kind: 'idle' });
  const [isPending, startTransition] = useTransition();

  const confirm = () => {
    if (token === null) return;
    startTransition(async () => {
      const result = await confirmEmailChangeAction(token);
      if (result.ok) return setStatus({ kind: 'confirmed', signedIn: result.signedIn });
      if (result.errors.includes(LINK_INVALID)) return setStatus({ kind: 'invalid' });
      const message = getErrorMessage({ errors: result.errors });
      setStatus(result.errors.includes(EMAIL_IN_USE) ? { kind: 'inUse', message } : { kind: 'failed', message });
    });
  };

  const linkClass = buttonVariants({ size: 'block' });

  return (
    <div className="mx-auto max-w-md px-5 pt-12 pb-20">
      <div className="surface-paper rounded-sm p-6 text-center">
        {status.kind === 'confirmed' && (
          <>
            <p role="status" className="text-lg font-medium">
              {t('done')}
            </p>
            <Link href={status.signedIn ? PROFILE_ROUTE : SIGN_IN_ROUTE} className={`${linkClass} mt-4`}>
              {status.signedIn ? t('toProfile') : t('toSignIn')}
            </Link>
          </>
        )}
        {status.kind === 'invalid' && (
          <>
            <h1 className="text-xl">{t('invalidTitle')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t('invalidDescription')}</p>
            <Link href={PROFILE_ROUTE} className={`${linkClass} mt-4`}>
              {t('toProfile')}
            </Link>
          </>
        )}
        {status.kind === 'inUse' && (
          <>
            <Notice tone="error" className="text-left">
              <p>{status.message}</p>
            </Notice>
            <Link href={PROFILE_ROUTE} className={`${linkClass} mt-4`}>
              {t('toProfile')}
            </Link>
          </>
        )}
        {(status.kind === 'idle' || status.kind === 'failed') && (
          <>
            <h1 className="text-xl">{t('title')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t('description')}</p>
            {status.kind === 'failed' && (
              <Notice tone="error" className="mt-4 text-left">
                <p>{status.message}</p>
              </Notice>
            )}
            <Button type="button" size="block" className="mt-4" disabled={isPending} onClick={confirm}>
              {isPending ? t('submitting') : t('submit')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
