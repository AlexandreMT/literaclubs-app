import layoutCopy from '../../../messages/pt-BR.json';
import {
  type FilledMail,
  renderMailHtml,
  renderMailText,
} from '../../mail-layout.provider';

const LAYOUT_COPY = layoutCopy;

const FULL: FilledMail = {
  subject: 'Assunto',
  preheader: 'Prévia',
  overline: 'Segurança',
  title: 'Sua senha foi alterada',
  greeting: 'Olá, Ana.',
  paragraphs: ['Primeiro parágrafo.', 'Segundo parágrafo.'],
  tone: 'security',
  alert: 'Não foi você? Troque a senha.',
  action: { label: 'Confirmar', url: 'https://app.test/x' },
  secondary: {
    text: 'Precisa de ajuda?',
    label: 'Entrar',
    url: 'https://app.test/sign-in',
  },
  after: 'Se não foi você, ignore.',
  footer: 'Você recebeu este e-mail porque tem uma conta.',
};

const html = renderMailHtml(
  FULL,
  { ...LAYOUT_COPY, lang: 'pt-BR' },
  { supportUrl: 'https://app.test/help' },
);

describe('renderMailHtml', () => {
  test('declares the document, the Office settings, the mso fonts and light-only colour scheme', () => {
    expect(html).toMatch(
      /<html lang="pt-BR" xmlns="http:\/\/www\.w3\.org\/1999\/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">/,
    );
    expect(html).toContain('<o:PixelsPerInch>96</o:PixelsPerInch>');
    expect(html).toMatch(
      /<!--\[if mso\]><style>[^<]*Georgia[^<]*Arial[^<]*<\/style><!\[endif\]-->/,
    );
    expect(html).toContain('<meta name="color-scheme" content="light only">');
    expect(html).toContain(
      '<meta name="supported-color-schemes" content="light only">',
    );
    expect(html).toContain(
      ':root { color-scheme: light only; supported-color-schemes: light only; }',
    );
  });

  test('takes the language from the copy', () => {
    expect(renderMailHtml(FULL, { ...LAYOUT_COPY, lang: 'en' }, {})).toContain(
      '<html lang="en"',
    );
  });

  test('wraps the 600px container in a ghost table for Outlook', () => {
    expect(html).toMatch(
      /<!--\[if mso\]><table role="presentation" width="600" align="center"[^>]*><tr><td>\s*<!\[endif\]-->/,
    );
    expect(html).toContain('max-width:600px');
  });

  test('draws the button as VML for Outlook and a padded cell with a plain link for the rest', () => {
    expect(html).toMatch(
      /<v:roundrect[^>]*href="https:\/\/app\.test\/x"[^>]*style="height:48px;[^"]*"[^>]*fillcolor="#3b5946"/,
    );
    expect(html).toContain('<w:anchorlock/>');
    expect(html).toMatch(
      /<!--\[if !mso\]><!-->[\s\S]*class="lc-btn"[\s\S]*<!--<!\[endif\]-->/,
    );
    expect(html).toMatch(/<td[^>]*bgcolor="#3b5946"/);
    const buttonLink = html.match(/<a [^>]*class="lc-btn-link"[^>]*>/)![0];
    expect(buttonLink).toContain('display:block;');
    expect(buttonLink).toContain('padding:14px 28px;');
  });

  test('hides the preheader and pads it with filler', () => {
    expect(html).toMatch(
      /<div style="display:none;[^"]*mso-hide:all;[^"]*font-size:1px;[^"]*line-height:1px;[^"]*max-height:0;[^"]*opacity:0;[^"]*">Prévia(&#847;&zwnj;&nbsp;){100}<\/div>/,
    );
  });

  test('draws the alert as a one-row table with a narrow coloured cell, not a border-left', () => {
    expect(html).not.toContain('border-left');
    expect(html).toMatch(/<td width="3" bgcolor="#b12d29"[^>]*><\/td>/);
  });

  test('spaces blocks by cell padding: every inline margin is margin:0', () => {
    const inlineStyles = html.match(/style="[^"]*"/g)!.join(' ');
    expect(
      inlineStyles.match(/margin:[^;"]+/g)!.every((m) => m === 'margin:0'),
    ).toBe(true);
  });

  test('every cell with a background has bgcolor and an explicit color', () => {
    for (const td of html.match(/<td[^>]*>/g)!) {
      if (/background:/.test(td)) {
        expect(td).toMatch(/bgcolor="#[0-9a-f]{6}"/);
        expect(td).toMatch(/style="[^"]*color:#[0-9a-f]{6};/);
      }
    }
  });

  test('wraps long unbroken values in the title', () => {
    expect(html).toMatch(/<h1[^>]*style="[^"]*word-break:break-word;/);
  });
});

describe('cover', () => {
  const withCover: FilledMail = {
    ...FULL,
    cover: {
      url: 'https://app.test/c.jpg?a=1&b="2"',
      alt: 'Capa do clube <Leituras>',
    },
  };

  test('is the first card row, with escaped src and alt', () => {
    const coverHtml = renderMailHtml(
      withCover,
      { ...LAYOUT_COPY, lang: 'pt-BR' },
      {},
    );
    expect(coverHtml).toMatch(
      /<td bgcolor="#ebe2d1"[^>]*><img src="https:\/\/app\.test\/c\.jpg\?a=1&amp;b=&quot;2&quot;" width="600" alt="Capa do clube &lt;Leituras&gt;" style="display:block;width:100%;max-width:600px;height:auto;border:0;"/,
    );
  });

  test('is absent without a cover', () => {
    expect(
      renderMailHtml(FULL, { ...LAYOUT_COPY, lang: 'pt-BR' }, {}),
    ).not.toContain('<img');
  });

  test('shows as [alt] right after the title in text', () => {
    const text = renderMailText(
      withCover,
      { ...LAYOUT_COPY, lang: 'pt-BR' },
      {},
    );
    expect(text).toContain('[Capa do clube <Leituras>]');
    expect(text).toContain(
      'SUA SENHA FOI ALTERADA\n\n[Capa do clube <Leituras>]',
    );
  });
});

describe('the fallback link', () => {
  const url =
    'https://app.test/confirm-email?token=AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefg&next=/a&b';
  const withLongUrl = renderMailHtml(
    { ...FULL, action: { label: 'Confirmar', url } },
    { ...LAYOUT_COPY, lang: 'pt-BR' },
    {},
  );
  const link =
    /<a href="([^"]*)" style="[^"]*word-break:break-all[^"]*">([^<]*(?:<wbr>[^<]*)*)<\/a>/.exec(
      withLongUrl,
    );

  test('has soft-break points in its visible text and keeps the exact href', () => {
    expect(link).not.toBeNull();
    expect(link![2]).toContain('<wbr>');
    expect(link![1]).toBe(url.replace(/&/g, '&amp;'));
    expect(link![2].replace(/<wbr>/g, '')).toBe(url.replace(/&/g, '&amp;'));
  });

  test('breaks inside a long unbroken run and never splits an entity', () => {
    const pieces = link![2].split('<wbr>');
    expect(pieces.every((piece) => !/&[a-z]*$/.test(piece))).toBe(true);
    expect(
      Math.max(...pieces.map((piece) => piece.length)),
    ).toBeLessThanOrEqual(24);
    expect(link![2]).toContain('&amp;');
    expect(link![2]).not.toMatch(/&(?!amp;)/);
  });

  test('keeps break-all on the link but not on the hint paragraph', () => {
    const hint = /<p [^>]*>[^<]*<br><a href/.exec(withLongUrl)![0];
    expect(hint).not.toContain('break-all');
    expect(link![0]).toContain('break-all');
  });
});
