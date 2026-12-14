import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

export type ClubFieldLabelProps = {
  htmlFor?: string;
  optional?: boolean;
  children: ReactNode;
};

/** A field's overline label (`.lc-field > .overline`), with "(opcional)" in plain case when the field is. */
export function ClubFieldLabel({ htmlFor, optional = false, children }: ClubFieldLabelProps) {
  const t = useTranslations('club.fields');
  const content = (
    <>
      {children}
      {optional ? <span className="font-normal tracking-normal normal-case"> {t('optional')}</span> : null}
    </>
  );
  return htmlFor ? (
    <label htmlFor={htmlFor} className="overline-label block text-muted-foreground">
      {content}
    </label>
  ) : (
    <span className="overline-label block text-muted-foreground">{content}</span>
  );
}

/** A field's error line (`.lc-error`). */
export function ClubFieldError({ id, message }: { id?: string; message?: string }) {
  return message ? (
    <p id={id} role="alert" className="mt-1.5 text-xs text-destructive">
      {message}
    </p>
  ) : null;
}
