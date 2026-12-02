import { AuthForm } from '@/modules/auth/components/auth-form.component';

type SignInPageProps = { searchParams: Promise<{ email?: string | string[] }> };

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { email } = await searchParams;
  return <AuthForm mode="sign-in" defaultEmail={typeof email === 'string' ? email : undefined} />;
}
