'use client';

import { useId, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { MyProfileDTO } from '@literaclubs/account';
import { Button } from '@/shared/components/ui/button';
import { Notice } from '@/shared/components/ui/notice.component';
import { cn } from '@/shared/lib/class-name.util';
import { FOCUS_CLASS } from '@/shared/template';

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

type ProfileSectionProps = {
  id: ProfileSectionId;
  title: string;
  isOpen: boolean;
  onEdit?: () => void;
  /** What the closed section shows under its title. */
  summary?: ReactNode;
  /** The open section's form. */
  children?: ReactNode;
  /** Shown beside the title while open, in place of "Editando". */
  editLabel?: string;
  /** The question about unsaved changes; while set, it takes the form's place (the form stays mounted). */
  pendingNotice?: ReactNode;
};

/** One profile section (`.b-sec` of `b-perfil.html`): a summary with "Editar", or the form opened in place. */
export function ProfileSection({
  id,
  title,
  isOpen,
  onEdit,
  summary,
  children,
  editLabel,
  pendingNotice,
}: ProfileSectionProps) {
  const t = useTranslations('profile');
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      data-section={id}
      className={cn('surface-paper mt-4 rounded-sm p-5', isOpen && 'section-open')}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={headingId} className="text-lg">
          {title}
        </h2>
        {isOpen ? (
          <span className="text-xs text-muted-foreground">{editLabel ?? t('editing')}</span>
        ) : onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 text-sm text-primary underline underline-offset-4 transition-[opacity,background-color,color] duration-150 hover:opacity-90',
              FOCUS_CLASS,
            )}
          >
            {t('edit')}
          </button>
        ) : null}
      </div>
      {isOpen ? (
        <>
          {pendingNotice}
          <div hidden={Boolean(pendingNotice)}>{children}</div>
        </>
      ) : (
        summary
      )}
    </section>
  );
}

/** The summary line under a closed section's title (`.b-sec__sum`). */
export function ProfileSectionSummary({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground">
      {children}
    </p>
  );
}

type PendingChangesNoticeProps = {
  section: string;
  isSaving: boolean;
  onSave: () => void;
  onDiscard: () => void;
};

/** "Salvar o que mudou em “…”?" in place, with no dialog (`b-estados.html`). */
export function PendingChangesNotice({ section, isSaving, onSave, onDiscard }: PendingChangesNoticeProps) {
  const t = useTranslations('profile');

  return (
    <Notice tone="wait" icon={CircleAlert} className="mt-4">
      <p>{t('pending.question', { section })}</p>
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" disabled={isSaving} onClick={onSave}>
          {isSaving ? t('saving') : t('pending.save')}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={isSaving} onClick={onDiscard}>
          {t('pending.discard')}
        </Button>
      </div>
    </Notice>
  );
}

/** Cancelar and Salvar at the foot of an open section (`.b-sec__actions`). */
export function ProfileSectionActions({
  isSaving,
  onCancel,
  submitLabel,
}: {
  isSaving: boolean;
  onCancel: () => void;
  /** The submit button's label when it is not "Salvar". */
  submitLabel?: string;
}) {
  const t = useTranslations('profile');

  return (
    <div className="mt-4 flex justify-end gap-2">
      <Button type="button" variant="outline" disabled={isSaving} onClick={onCancel}>
        {t('cancel')}
      </Button>
      <Button type="submit" disabled={isSaving}>
        {isSaving ? t('saving') : (submitLabel ?? t('save'))}
      </Button>
    </div>
  );
}
