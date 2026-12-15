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
  /** A banner image above the card body (JPEG or PNG); `alt` shows while images are blocked. */
  cover?: { url: string; alt: string };
  footer: string;
}

/** The layout's own text (`notification/messages/<locale>.json`). */
export interface MailLayoutCopy {
  /** The `lang` of the document (`pt-BR`). */
  lang: string;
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
  secondary: '#ebe2d1',
  destructive: '#b12d29',
} as const;

/** Each repeat is invisible filler that keeps the body copy out of the inbox preview. */
const PREHEADER_FILLER_REPEAT = 100;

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
const URL_RUN_MAX = 20;

/**
 * The visible text of a URL with `<wbr>` soft-break opportunities after `/ ? & = . -` and inside any unbroken run
 * longer than `URL_RUN_MAX`, for clients that ignore `word-break` (Yahoo, Outlook Windows Mail). The pieces are
 * cut from the raw text and escaped one by one, so no entity (`&amp;`) is ever split.
 */
export function softBreakUrl(url: string): string {
  const pieces: string[] = [];
  for (const part of url.match(/[^/?&=.-]*[/?&=.-]?/g) ?? []) {
    for (let i = 0; i < part.length; i += URL_RUN_MAX) {
      pieces.push(part.slice(i, i + URL_RUN_MAX));
    }
  }
  return pieces
    .filter((piece) => piece.length > 0)
    .map(escapeHtml)
    .join('<wbr>');
}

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
  return `<p style="margin:0;font-family:${FONT_BODY};font-size:16px;line-height:26px;color:${COLOR.ink};word-break:break-word;${extra}">${content}</p>`;
}

function link(label: string, url: string): string {
  return `<a href="${escapeHtml(url)}" style="color:${COLOR.primary};text-decoration:underline;font-weight:600;">${html(label)}</a>`;
}

/**
 * A "bulletproof" button, 48px tall: VML for Outlook (Word renders the HTML there and ignores padding on links),
 * a padded table cell with a plain link for every other client.
 */
function button(label: string, url: string): string {
  const href = escapeHtml(url);
  return `<!--[if mso]>
<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:48px;v-text-anchor:middle;width:280px;" arcsize="4%" stroke="f" fillcolor="${COLOR.primary}">
<w:anchorlock/><center style="color:${COLOR.primaryForeground};font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${escapeHtml(label)}</center>
</v:roundrect>
<![endif]-->
<!--[if !mso]><!-->
<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="lc-btn" style="border-collapse:separate;">
<tr><td bgcolor="${COLOR.primary}" align="center" style="background:${COLOR.primary};color:${COLOR.primaryForeground};border-radius:2px;">
<a href="${href}" class="lc-btn-link" style="display:block;padding:14px 28px;font-family:${FONT_BODY};font-weight:600;font-size:16px;line-height:20px;color:${COLOR.primaryForeground};text-decoration:none;text-align:center;">${html(label)}</a>
</td></tr></table>
<!--<![endif]-->`;
}

/** A one-row table with a narrow coloured cell; `border-left` is not honoured by every client. */
function alertBox(content: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="3" bgcolor="${COLOR.destructive}" style="background:${COLOR.destructive};color:${COLOR.destructive};width:3px;font-size:0;line-height:0;"></td><td bgcolor="${COLOR.card}" style="background:${COLOR.card};color:${COLOR.ink};padding:2px 0 2px 14px;">${paragraph(content, 'font-weight:600;')}</td></tr></table>`;
}

/** The hidden inbox-preview text, padded so that the body copy does not follow it in the list. */
function preheader(text: string): string {
  return `<div style="display:none;mso-hide:all;font-size:1px;line-height:1px;max-height:0;max-width:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(text)}${'&#847;&zwnj;&nbsp;'.repeat(PREHEADER_FILLER_REPEAT)}</div>`;
}

/** The first card row: the cover, edge to edge. The alt text shows on the coloured cell while images are blocked. */
function coverRow(cover: { url: string; alt: string }): string {
  return `<tr><td bgcolor="${COLOR.secondary}" style="background:${COLOR.secondary};padding:0;font-family:${FONT_BODY};font-size:14px;line-height:20px;color:${COLOR.muted};"><img src="${escapeHtml(cover.url)}" width="600" alt="${escapeHtml(cover.alt)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>`;
}

interface Block {
  content: string;
  /** The padding under the block's cell: vertical spacing is by cell padding, never by margin. */
  gap: number;
}

export function renderMailHtml(
  mail: FilledMail,
  copy: MailLayoutCopy,
  links: MailLayoutLinks,
): string {
  const security = mail.tone === 'security';
  const blocks: Block[] = [];
  const add = (content: string, gap = 16): void => {
    blocks.push({ content, gap });
  };
  const setGapBefore = (gap: number): void => {
    if (blocks.length > 0) blocks[blocks.length - 1].gap = gap;
  };

  add(
    `<p style="margin:0;font-family:${FONT_BODY};font-size:11px;line-height:16px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:${security ? COLOR.destructive : COLOR.muted};">${html(mail.overline)}</p>`,
    10,
  );
  add(
    `<h1 class="lc-h1" style="margin:0;font-family:${FONT_DISPLAY};font-weight:600;font-size:28px;line-height:34px;letter-spacing:-0.02em;color:${COLOR.ink};word-break:break-word;">${html(mail.title)}</h1>`,
    20,
  );
  if (mail.greeting) add(paragraph(html(mail.greeting)));
  for (const p of mail.paragraphs) add(paragraph(html(p)));
  if (mail.alert) add(alertBox(mail.alert));
  if (mail.action) {
    setGapBefore(24);
    add(button(mail.action.label, mail.action.url), 16);
    add(
      `<p style="margin:0;font-family:${FONT_BODY};font-size:13px;line-height:20px;color:${COLOR.muted};word-break:break-word;">${html(copy.fallbackHint)}<br><a href="${escapeHtml(mail.action.url)}" style="color:${COLOR.primary};word-break:break-all;text-decoration:underline;">${softBreakUrl(mail.action.url)}</a></p>`,
    );
  }
  if (mail.secondary) {
    if (mail.action) setGapBefore(20);
    add(
      paragraph(
        `${html(mail.secondary.text)} ${link(mail.secondary.label, mail.secondary.url)}`,
        'font-size:15px;',
      ),
    );
  }
  if (mail.after) {
    setGapBefore(24);
    add(
      `<p style="margin:0;padding-top:16px;border-top:1px solid ${COLOR.border};font-family:${FONT_BODY};font-size:14px;line-height:22px;color:${COLOR.muted};word-break:break-word;">${html(mail.after)}</p>`,
    );
  }
  const body = blocks
    .map(
      (block, index) =>
        `<tr><td style="padding:0 0 ${index === blocks.length - 1 ? 0 : block.gap}px;">${block.content}</td></tr>`,
    )
    .join('\n');

  const support = links.supportUrl
    ? ` ${html(copy.supportPrompt)} ${link(copy.supportLabel, links.supportUrl)}.`
    : '';
  const footerText = `font-family:${FONT_BODY};font-size:12px;line-height:19px;color:${COLOR.muted};`;
  const cardBorder = `border:1px solid ${COLOR.border};${security ? `border-top:3px solid ${COLOR.destructive};` : ''}`;

  return `<!doctype html>
<html lang="${escapeHtml(copy.lang)}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<!--[if mso]><style>h1 { font-family: Georgia, serif !important; } body, table, td, p, a, span { font-family: Arial, sans-serif !important; }</style><![endif]-->
<title>${escapeHtml(mail.subject)}</title>
<link rel="stylesheet" href="${FONTS_HREF}">
<style>
  :root { color-scheme: light only; supported-color-schemes: light only; }
  body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
  @media (max-width: 480px) {
    .lc-px { padding-left: 12px !important; padding-right: 12px !important; }
    .lc-card { padding-left: 20px !important; padding-right: 20px !important; }
    .lc-btn { width: 100% !important; }
    .lc-h1 { font-size: 24px !important; line-height: 30px !important; }
  }
</style>
</head>
<body bgcolor="${COLOR.background}" style="margin:0;padding:0;background:${COLOR.background};">
${preheader(mail.preheader)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.background}" style="background:${COLOR.background};">
<tr><td align="center" bgcolor="${COLOR.background}" class="lc-px" style="background:${COLOR.background};color:${COLOR.ink};padding:28px 16px 36px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>
<![endif]-->
<table role="presentation" width="100%" align="center" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td style="padding:0 2px 18px;text-align:left;">${wordmark(24)}</td></tr>
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.card}" style="background:${COLOR.card};${cardBorder}border-radius:2px;border-collapse:separate;">
${mail.cover ? `${coverRow(mail.cover)}\n` : ''}<tr><td class="lc-card" bgcolor="${COLOR.card}" style="background:${COLOR.card};color:${COLOR.ink};padding:32px 40px 28px;text-align:left;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${body}
</table>
</td></tr>
</table>
</td></tr>
<tr><td style="padding:20px 2px 0;text-align:left;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="padding:0 0 6px;${footerText}">${html(mail.footer)}</td></tr>
<tr><td style="padding:0 0 14px;${footerText}">${html(copy.automatic)}${support}</td></tr>
<tr><td style="padding:0;${footerText}">${wordmark(13)} <span style="color:${COLOR.muted};">· ${html(copy.tagline)}</span></td></tr>
</table>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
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
    ...(mail.cover ? [`[${mail.cover.alt}]`] : []),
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
