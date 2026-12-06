import { ConfirmEmail } from '@/modules/account/components/confirm-email.component';

type ConfirmEmailPageProps = { searchParams: Promise<{ token?: string | string[] }> };

// The token comes from the query string, so this route renders per request. Rendering never confirms: only the button does.
export const instant = false;

export default async function ConfirmEmailPage({ searchParams }: ConfirmEmailPageProps) {
  const { token } = await searchParams;
  return <ConfirmEmail token={typeof token === 'string' && token !== '' ? token : null} />;
}
