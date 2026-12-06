'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { MyProfileDTO } from '@literaclubs/account';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';
import { EmailChangeForm } from './email-change-form.component';
import { PasswordChangeForm } from './password-change-form.component';
import type { ProfileSectionControls } from './profile-page.component';
import { ProfileSection, ProfileSectionSummary } from './profile-section.component';

export type AccountSecuritySectionProps = ProfileSectionControls & {
  profile: MyProfileDTO;
  /** One-shot, from page state only: the answer never tells whether the address has an account. */
  emailChangeSent: boolean;
  onEmailChangeSent: () => void;
};

/** "Conta e segurança": the e-mail and password rows, each opening its own form in place. */
export function AccountSecuritySection(props: AccountSecuritySectionProps) {
  const { profile, openSection, emailChangeSent, onOpen } = props;
  const t = useTranslations('profile');
  const format = useFormatter();

  if (openSection === 'email') return <EmailChangeForm {...props} />;
  if (openSection === 'password') return <PasswordChangeForm {...props} />;

  return (
    <ProfileSection
      id="email"
      title={t('account.title')}
      isOpen={false}
      summary={
        <div className="mt-2">
          {emailChangeSent ? <ProfileSectionSummary>{t('account.emailChangeSent')}</ProfileSectionSummary> : null}
          <AccountRow
            label={t('account.email')}
            changeLabel={t('account.changeEmail')}
            value={profile.email}
            onChange={() => onOpen('email')}
          />
          <AccountRow
            label={t('account.password')}
            changeLabel={t('account.changePassword')}
            value={t('account.passwordChangedOn', {
              date: format.dateTime(new Date(profile.passwordChangedAt), { dateStyle: 'medium' }),
            })}
            muted
            onChange={() => onOpen('password')}
          />
        </div>
      }
    />
  );
}

/** One `.ex-kv` row of `b-perfil.html`: a label, its value and "Alterar". */
function AccountRow({
  label,
  changeLabel,
  value,
  muted = false,
  onChange,
}: {
  label: string;
  changeLabel: string;
  value: string;
  muted?: boolean;
  onChange: () => void;
}) {
  const t = useTranslations('profile');

  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3.5 last:border-b-0 first-of-type:pt-2">
      <div>
        <p className="overline-label text-muted-foreground">{label}</p>
        <p className={cn('mt-1 text-sm', muted && 'text-muted-foreground')}>{value}</p>
      </div>
      <button
        type="button"
        aria-label={changeLabel}
        onClick={onChange}
        className={cn(
          'inline-flex cursor-pointer items-center gap-1.5 text-sm text-primary underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:opacity-90',
          FOCUS_CLASS,
        )}
      >
        {t('account.change')}
      </button>
    </div>
  );
}
