/**
 * The base layout of every transactional e-mail (direction A, "Carta", chosen on 2026-12-15 for LC-79):
 * the wordmark above a paper card with an overline, a title, the paragraphs and one button, and the footer
 * outside the card. Mockup: `.docs/mockups/emails/`. Table markup and inline styles, so that it renders in
 * Gmail, Outlook and Apple Mail; the brand colours are the hex of the theme tokens (e-mail reads no CSS variables).
 */

/** A template after its params are filled in: plain text, not yet escaped. */
export interface FilledMail {
  subject: string;
  preheader: string;
  overline: string;
  title: string;
  greeting?: string;
  paragraphs: string[];
  tone: 'default' | 'security';
  alert?: string;
  action?: { label: string; url: string };
  secondary?: { text: string; label: string; url: string };
  after?: string;
  footer: string;
}

/** The layout's own text (`notification/messages/<locale>.json`). */
export interface MailLayoutCopy {
  fallbackHint: string;
  automatic: string;
  supportPrompt: string;
  supportLabel: string;
  tagline: string;
}

export interface MailLayoutLinks {
  /** Shown in the footer only when set (`SUPPORT_URL`). */
  supportUrl?: string;
}

const COLOR = {
  background: '#f4eee1',
  card: '#faf6ed',
  ink: '#191614',
  muted: '#635b4f',
  border: '#dbd1c1',
  primary: '#3b5946',
  primaryForeground: '#f9f4e7',
  destructive: '#b12d29',
} as const;

const FONT_DISPLAY = "Fraunces, Georgia, 'Times New Roman', serif";
const FONT_BODY = 'Karla, Arial, Helvetica, sans-serif';
const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Karla:wght@400;600;700&display=swap';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escapes, and keeps "e-mail" from breaking at its hyphen. */
function html(value: string): string {
  return escapeHtml(value).replace(
    /\b([Ee]-mails?)\b/g,
    '<span style="white-space:nowrap">$1</span>',
  );
}

function wordmark(size: number): string {
  return `<span style="font-family:${FONT_DISPLAY};font-weight:600;font-size:${size}px;line-height:1;letter-spacing:-0.02em;color:${COLOR.ink};">Litera<span style="color:${COLOR.primary};">Clubs</span></span>`;
}

function paragraph(content: string, extra = ''): string {
  return `<p style="margin:0 0 16px;font-family:${FONT_BODY};font-size:16px;line-height:26px;color:${COLOR.ink};${extra}">${content}</p>`;
}

function link(label: string, url: string): string {
  return `<a href="${escapeHtml(url)}" style="color:${COLOR.primary};text-decoration:underline;font-weight:600;">${html(label)}</a>`;
}

/** A "bulletproof" button: a table cell with the colour, so Outlook draws it too. 48px tall. */
function button(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="lc-btn" style="border-collapse:separate;">
<tr><td bgcolor="${COLOR.primary}" style="background:${COLOR.primary};border-radius:2px;">
<a href="${escapeHtml(url)}" style="display:block;padding:14px 28px;font-family:${FONT_BODY};font-weight:600;font-size:16px;line-height:20px;color:${COLOR.primaryForeground};text-decoration:none;text-align:center;border-radius:2px;">${html(label)}</a>
</td></tr></table>`;
}

export function renderMailHtml(
  mail: FilledMail,
  copy: MailLayoutCopy,
  links: MailLayoutLinks,
): string {
  const security = mail.tone === 'security';
  const body = [
    `<p style="margin:0 0 10px;font-family:${FONT_BODY};font-size:11px;line-height:16px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${security ? COLOR.destructive : COLOR.muted};">${html(mail.overline)}</p>`,
    `<h1 class="lc-h1" style="margin:0 0 20px;font-family:${FONT_DISPLAY};font-weight:600;font-size:28px;line-height:34px;letter-spacing:-0.02em;color:${COLOR.ink};">${html(mail.title)}</h1>`,
    ...(mail.greeting ? [paragraph(html(mail.greeting))] : []),
    ...mail.paragraphs.map((p) => paragraph(html(p))),
    ...(mail.alert
      ? [
          paragraph(
            html(mail.alert),
            `padding:2px 0 2px 14px;border-left:3px solid ${COLOR.destructive};font-weight:600;`,
          ),
        ]
      : []),
    ...(mail.action
      ? [
          `<div style="margin:24px 0 0;">${button(mail.action.label, mail.action.url)}</div>`,
          `<p style="margin:16px 0 0;font-family:${FONT_BODY};font-size:13px;line-height:20px;color:${COLOR.muted};">${html(copy.fallbackHint)}<br><a href="${escapeHtml(mail.action.url)}" style="color:${COLOR.primary};word-break:break-all;text-decoration:underline;">${escapeHtml(mail.action.url)}</a></p>`,
        ]
      : []),
    ...(mail.secondary
      ? [
          paragraph(
            `${html(mail.secondary.text)} ${link(mail.secondary.label, mail.secondary.url)}`,
            `margin-top:${mail.action ? 20 : 4}px;font-size:15px;`,
          ),
        ]
      : []),
    ...(mail.after
      ? [
          `<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid ${COLOR.border};font-family:${FONT_BODY};font-size:14px;line-height:22px;color:${COLOR.muted};">${html(mail.after)}</p>`,
        ]
      : []),
  ].join('\n');

  const support = links.supportUrl
    ? ` ${html(copy.supportPrompt)} ${link(copy.supportLabel, links.supportUrl)}.`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(mail.subject)}</title>
<link rel="stylesheet" href="${FONTS_HREF}">
<style>
  body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
  @media (max-width: 480px) {
    .lc-px { padding-left: 12px !important; padding-right: 12px !important; }
    .lc-card { padding-left: 20px !important; padding-right: 20px !important; }
    .lc-btn { width: 100% !important; }
    .lc-h1 { font-size: 24px !important; line-height: 30px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${COLOR.background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(mail.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${COLOR.background};">
<tr><td align="center" class="lc-px" style="padding:28px 16px 36px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="padding:0 2px 18px;">${wordmark(24)}</td></tr>
<tr><td class="lc-card" style="background:${COLOR.card};border:1px solid ${COLOR.border};${security ? `border-top:3px solid ${COLOR.destructive};` : ''}border-radius:2px;padding:32px 40px 28px;">
${body}
</td></tr>
<tr><td style="padding:20px 2px 0;font-family:${FONT_BODY};font-size:12px;line-height:19px;color:${COLOR.muted};">
<p style="margin:0 0 6px;">${html(mail.footer)}</p>
<p style="margin:0 0 14px;">${html(copy.automatic)}${support}</p>
<p style="margin:0;">${wordmark(13)} <span style="color:${COLOR.muted};">· ${html(copy.tagline)}</span></p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

/** The plain-text part: the same content in the same order, with each link written out. */
export function renderMailText(
  mail: FilledMail,
  copy: MailLayoutCopy,
  links: MailLayoutLinks,
): string {
  const blocks = [
    'LiteraClubs',
    mail.title.toUpperCase(),
    ...(mail.greeting ? [mail.greeting] : []),
    ...mail.paragraphs,
    ...(mail.alert ? [mail.alert] : []),
    ...(mail.action ? [`${mail.action.label}: ${mail.action.url}`] : []),
    ...(mail.secondary
      ? [
          `${mail.secondary.text} ${mail.secondary.label}: ${mail.secondary.url}`,
        ]
      : []),
    ...(mail.after ? [mail.after] : []),
    [
      '--',
      mail.footer,
      copy.automatic,
      ...(links.supportUrl
        ? [`${copy.supportPrompt} ${copy.supportLabel}: ${links.supportUrl}`]
        : []),
    ].join('\n'),
  ];
  return blocks.join('\n\n');
}
