import { useTranslations } from 'next-intl';
import { AppLogo } from '@/shared/components/branding/app-logo.component';
import { Card } from '@/shared/components/ui/card';
import { LinkTabs } from '@/shared/components/ui/link-tabs.component';
import { SignInForm } from './sign-in-form.component';
import { SignUpForm } from './sign-up-form.component';

type AuthFormProps = { mode: 'sign-in' | 'sign-up'; defaultEmail?: string };

export function AuthForm({ mode, defaultEmail }: AuthFormProps) {
  const t = useTranslations();
  const key = mode === 'sign-in' ? 'auth.signIn' : 'auth.signUp';

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10 text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,color-mix(in_oklab,var(--primary)_16%,transparent),transparent_45%)]" />

      <div className="relative flex w-full max-w-md flex-col items-center gap-2">
        <AppLogo size="lg" priority />
        <p className="mb-4 text-sm text-muted-foreground">{t('auth.tagline')}</p>

        <Card className="w-full border-border bg-card/80 p-6 backdrop-blur-xl sm:p-8">
          <div className="space-y-6">
            <LinkTabs
              ariaLabel={t('auth.tabsLabel')}
              items={[
                { href: '/sign-in', label: t('auth.tabs.signIn') },
                { href: '/sign-up', label: t('auth.tabs.signUp') },
              ]}
            />
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold">{t(`${key}.title`)}</h1>
              <p className="text-sm text-muted-foreground">{t(`${key}.description`)}</p>
            </div>
            {mode === 'sign-in' ? <SignInForm defaultEmail={defaultEmail} /> : <SignUpForm />}
          </div>
        </Card>
      </div>
    </main>
  );
}
