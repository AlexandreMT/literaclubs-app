'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { MyProfileDTO } from '@literaclubs/account';
import { initialsOf, placeOf } from '../data/profile-display.util';

/** The top card: the default cover, the initials avatar over it, then the name and "Cidade, País". */
export function ProfileIdentity({ profile }: { profile: MyProfileDTO }) {
  const t = useTranslations('profile');
  const locale = useLocale();
  const place = placeOf(profile, locale);

  return (
    <div className="surface-paper relative mt-6 rounded-sm pb-4">
      <div role="img" aria-label={t('cover')} className="profile-cover h-28 rounded-t-sm" />
      {/* Only the avatar reaches over the cover; the name starts below it. */}
      <div className="relative z-[1] -mt-9 flex items-start gap-4 px-4">
        <span
          aria-hidden
          className="inline-flex size-18 shrink-0 items-center justify-center rounded-full bg-wine font-display text-xl font-semibold tracking-normal text-wine-foreground ring-4 ring-background"
        >
          {initialsOf(profile.name)}
        </span>
        <div className="min-w-0 pt-11">
          <p className="font-display text-lg">{profile.name}</p>
          {place ? <p className="text-xs text-muted-foreground">{place}</p> : null}
        </div>
      </div>
    </div>
  );
}
