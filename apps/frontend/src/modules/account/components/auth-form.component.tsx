import { useTranslations } from 'next-intl';
import { AppLogo } from '@/shared/components/branding/app-logo.component';
import { LinkTabs } from '@/shared/components/ui/link-tabs.component';
import type { SignInSubmitAction } from '../data/auth.actions';
import { SignInForm } from './sign-in-form.component';
import { SignUpForm } from './sign-up-form.component';

// Sign-in needs the Server Action the app composes (session + post-sign-in route); sign-up takes none.
type AuthFormProps = { mode: 'sign-in'; defaultEmail?: string; signInAction: SignInSubmitAction } | { mode: 'sign-up' };

export function AuthForm(props: AuthFormProps) {
  const { mode } = props;
  const t = useTranslations();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto w-full max-w-[26rem] px-4 pt-8 pb-14 md:pt-16 md:pb-20">
        <div className="flex flex-col items-center">
          <AppLogo size="lg" priority />
          <p className="mt-1 text-center font-display text-base italic text-muted-foreground">{t('auth.tagline')}</p>
        </div>

        <div className="surface-paper mt-7 rounded-sm px-6 pb-6">
          <LinkTabs
            ariaLabel={t('auth.tabsLabel')}
            items={[
              { href: '/sign-in', label: t('auth.tabs.signIn') },
              { href: '/sign-up', label: t('auth.tabs.signUp') },
            ]}
          />
          <div className="space-y-6 pt-6">
            {mode === 'sign-in' ? <h1 className="sr-only">{t('auth.tabs.signIn')}</h1> : null}
            {mode === 'sign-up' ? (
              <div>
                <h1 className="text-2xl">{t.rich('auth.signUp.title', { em: (chunks) => <em>{chunks}</em> })}</h1>
                <p className="mt-1.5 text-sm text-muted-foreground">{t('auth.signUp.description')}</p>
              </div>
            ) : null}
            {props.mode === 'sign-in' ? (
              <SignInForm defaultEmail={props.defaultEmail} signInAction={props.signInAction} />
            ) : (
              <SignUpForm />
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
