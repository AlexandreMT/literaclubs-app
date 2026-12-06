import { AuthForm } from '@/modules/account/components/auth-form.component';

type SignInPageProps = { searchParams: Promise<{ email?: string | string[] }> };

// The prefilled e-mail comes from the query string, so this route renders per request.
export const instant = false;

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { email } = await searchParams;
  return <AuthForm mode="sign-in" defaultEmail={typeof email === 'string' ? email : undefined} />;
}
