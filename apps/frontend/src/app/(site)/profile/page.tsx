import { getTranslations } from 'next-intl/server';
import { ProfilePage } from '@/modules/account';
import { fetchMyProfile } from '@/modules/account/data/profile-api.client';

// Personal data, read per request and never cached: navigations here are not instant.
export const instant = false;

/** Thrown when the API does not answer the profile; `app/error.tsx` shows the load error with "Tentar de novo". */
class ProfileUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The profile could not be read (status ${status})`);
    this.name = 'ProfileUnavailableError';
  }
}

/** `/profile`: signed-in only (the proxy sends visitors to /sign-in); the identity and the editable sections. */
export default async function ProfileRoute() {
  const [profile, t] = await Promise.all([fetchMyProfile(), getTranslations('profile')]);
  if (!profile.ok) throw new ProfileUnavailableError(profile.status);

  return (
    <div className="mx-auto max-w-3xl px-5 pt-8 pb-16 md:pt-12 md:pb-20">
      <p className="overline-label text-muted-foreground">{t('overline')}</p>
      <h1 className="mt-1 text-3xl">{t('title')}</h1>
      <ProfilePage profile={profile.data} />
    </div>
  );
}
