import { AuthForm } from '@/modules/account';
import { signInAndResolveRouteAction } from './actions';

type SignInPageProps = { searchParams: Promise<{ email?: string | string[] }> };

// The prefilled e-mail comes from the query string, so this route renders per request.
export const instant = false;

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const { email } = await searchParams;
  return (
    <AuthForm
      mode="sign-in"
      defaultEmail={typeof email === 'string' ? email : undefined}
      signInAction={signInAndResolveRouteAction}
    />
  );
}
