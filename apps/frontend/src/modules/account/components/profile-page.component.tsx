'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { MyProfileDTO } from '@literaclubs/account';
import { AccountSecuritySection } from './account-security-section.component';
import { AboutSection } from './about-section.component';
import { LocationSection } from './location-section.component';
import { ProfileIdentity } from './profile-identity.component';

export type ProfileSectionId = 'about' | 'location' | 'email' | 'password';

/** What an editable section receives from the page: one section open at a time, and the pending question. */
export type ProfileSectionControls = {
  openSection: ProfileSectionId | null;
  /** The section asked for while the open one has unsaved changes. */
  pendingTarget: ProfileSectionId | null;
  onOpen: (id: ProfileSectionId) => void;
  /** Cancelar or Descartar: closes without saving, then opens the pending section, if any. */
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** A save from the pending question failed: drop the question and show the form with its errors. */
  onKeepEditing: () => void;
  /** Saved: adopts the answered profile, toasts "“{section}” salvo." and opens the pending section, if any. */
  onSaved: (profile: MyProfileDTO, section: string, message?: string) => void;
};

type PageState = {
  source: MyProfileDTO;
  profile: MyProfileDTO;
  openSection: ProfileSectionId | null;
  dirty: boolean;
  pendingTarget: ProfileSectionId | null;
  /** One-shot: the e-mail change notice, shown until another section opens; never from the server. */
  emailChangeSent: boolean;
};

function initialState(profile: MyProfileDTO): PageState {
  return { source: profile, profile, openSection: null, dirty: false, pendingTarget: null, emailChangeSent: false };
}

function opened(state: PageState, id: ProfileSectionId | null): PageState {
  return { ...state, openSection: id, dirty: false, pendingTarget: null, emailChangeSent: false };
}

/** `/profile`: the identity card and the sections, each a summary that opens in place (`b-perfil.html`). */
export function ProfilePage({ profile }: { profile: MyProfileDTO }) {
  const t = useTranslations('profile');
  const [state, setState] = useState(() => initialState(profile));
  if (state.source !== profile) {
    // A newer server read (the page came back into view): adopt it during render.
    setState({ ...state, source: profile, profile });
  }

  // Next keeps a page left behind mounted inside a hidden <Activity>, which runs effect cleanups: the open
  // section, its draft and the one-shot e-mail notice are dropped on the way out, so coming back finds the summaries.
  useEffect(
    () => () => {
      setState((current) =>
        current.openSection === null && !current.emailChangeSent ? current : opened(current, null),
      );
    },
    [],
  );

  const onOpen = useCallback((id: ProfileSectionId) => {
    setState((current) => {
      if (current.openSection === id) return current;
      if (current.openSection !== null && current.dirty) return { ...current, pendingTarget: id };
      return opened(current, id);
    });
  }, []);

  const onClose = useCallback(() => {
    setState((current) => opened(current, current.pendingTarget));
  }, []);

  const onDirtyChange = useCallback((dirty: boolean) => {
    setState((current) => (current.dirty === dirty ? current : { ...current, dirty }));
  }, []);

  const onKeepEditing = useCallback(() => {
    setState((current) => (current.pendingTarget === null ? current : { ...current, pendingTarget: null }));
  }, []);

  const onEmailChangeSent = () => {
    // The notice belongs to the summary; if another section was asked for meanwhile, it opens instead and the
    // same client-only text goes to a toast, so the answer is never left without feedback.
    if (state.pendingTarget !== null) toast.success(t('account.emailChangeSent'));
    setState((current) => ({
      ...opened(current, current.pendingTarget),
      emailChangeSent: current.pendingTarget === null,
    }));
  };

  const onSaved = useCallback(
    (saved: MyProfileDTO, section: string, message?: string) => {
      setState((current) => ({ ...opened(current, current.pendingTarget), profile: saved }));
      toast.success(message ?? t('saved', { section }));
    },
    [t],
  );

  const controls: ProfileSectionControls = {
    openSection: state.openSection,
    pendingTarget: state.pendingTarget,
    onOpen,
    onClose,
    onDirtyChange,
    onKeepEditing,
    onSaved,
  };

  return (
    <>
      <ProfileIdentity profile={state.profile} />
      <AboutSection profile={state.profile} {...controls} />
      <LocationSection profile={state.profile} {...controls} />
      <AccountSecuritySection
        profile={state.profile}
        {...controls}
        emailChangeSent={state.emailChangeSent}
        onEmailChangeSent={onEmailChangeSent}
      />
    </>
  );
}
