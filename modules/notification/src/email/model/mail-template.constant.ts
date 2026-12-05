export const MAIL_TEMPLATES = [
  'emailChangeConfirmation',
  'emailChangeNotice',
  'emailInUseNotice',
  'passwordChangedNotice',
] as const;

export type MailTemplate = (typeof MAIL_TEMPLATES)[number];

export function isMailTemplate(value: unknown): value is MailTemplate {
  return typeof value === 'string' && (MAIL_TEMPLATES as readonly string[]).includes(value);
}
