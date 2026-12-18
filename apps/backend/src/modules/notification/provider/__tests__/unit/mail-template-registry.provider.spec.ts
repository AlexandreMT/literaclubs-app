import { APP_LOCALES, type AppLocaleCode } from '@literaclubs/shared';
import {
  type LocalizedMailTemplates,
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../mail-template-registry.provider';

const SAMPLE: MailTemplateCopy = {
  subject: 'Assunto',
  preheader: 'Linha da caixa de entrada',
  overline: 'Sua conta',
  title: 'Título',
  paragraphs: ['Olá, {name}.'],
  footer: 'Você recebeu este e-mail porque…',
};

function localized(
  entries: Record<string, MailTemplateCopy>,
  overrides: Partial<
    Record<AppLocaleCode, Record<string, MailTemplateCopy>>
  > = {},
): LocalizedMailTemplates {
  return Object.fromEntries(
    APP_LOCALES.map((locale) => [locale, overrides[locale] ?? entries]),
  ) as LocalizedMailTemplates;
}

describe('MailTemplateRegistry', () => {
  test('registers per-locale templates and retrieves each by namespaced key and locale', () => {
    const registry = new MailTemplateRegistry();
    const enCopy: MailTemplateCopy = { ...SAMPLE, subject: 'Subject' };
    const esCopy: MailTemplateCopy = { ...SAMPLE, subject: 'Asunto' };

    registry.register(
      {
        'pt-BR': { 'sample.welcome': SAMPLE },
        en: { 'sample.welcome': enCopy },
        es: { 'sample.welcome': esCopy },
      },
      { 'sample.welcome': {} },
    );

    expect(registry.has('sample.welcome')).toBe(true);
    expect(registry.get('sample.welcome', 'pt-BR')).toEqual(SAMPLE);
    expect(registry.get('sample.welcome', 'en')).toEqual(enCopy);
    expect(registry.get('sample.welcome', 'es')).toEqual(esCopy);
    expect(registry.get('sample.missing', 'en')).toBeUndefined();
  });

  test('throws when a required locale from APP_LOCALES is missing', () => {
    const registry = new MailTemplateRegistry();
    const partial = {
      'pt-BR': { 'sample.welcome': SAMPLE },
      en: { 'sample.welcome': SAMPLE },
    } as unknown as LocalizedMailTemplates;

    expect(() => registry.register(partial, { 'sample.welcome': {} })).toThrow(
      /es/,
    );
    expect(registry.has('sample.welcome')).toBe(false);
  });

  test('throws when template keys diverge across locales', () => {
    const registry = new MailTemplateRegistry();

    expect(() =>
      registry.register(
        {
          'pt-BR': { 'sample.welcome': SAMPLE, 'sample.extra': SAMPLE },
          en: { 'sample.welcome': SAMPLE, 'sample.extra': SAMPLE },
          es: { 'sample.welcome': SAMPLE },
        },
        { 'sample.welcome': {}, 'sample.extra': {} },
      ),
    ).toThrow(/es/);
    expect(registry.has('sample.welcome')).toBe(false);
  });

  test('throws on duplicate key collision without partially mutating existing entries', () => {
    const registry = new MailTemplateRegistry();
    registry.register(localized({ 'sample.welcome': SAMPLE }), {
      'sample.welcome': {},
    });

    expect(() =>
      registry.register(
        localized({
          'sample.new': SAMPLE,
          'sample.welcome': { ...SAMPLE, subject: 'Outro' },
        }),
        { 'sample.new': {}, 'sample.welcome': {} },
      ),
    ).toThrow(/sample\.welcome/);

    expect(registry.has('sample.new')).toBe(false);
    expect(registry.get('sample.welcome', 'pt-BR')).toEqual(SAMPLE);
  });

  test('throws when an entry has no sample params', () => {
    const registry = new MailTemplateRegistry();

    expect(() => registry.register(localized({ a: SAMPLE }), {})).toThrow(
      'Mail template "a" has no sample params.',
    );
  });

  test('throws when sample params name an unknown template', () => {
    const registry = new MailTemplateRegistry();

    expect(() =>
      registry.register(localized({ a: SAMPLE }), { a: {}, b: {} }),
    ).toThrow('Sample params for unknown mail template "b".');
  });

  test('lists the samples in registration order', () => {
    const registry = new MailTemplateRegistry();
    registry.register(localized({ a: SAMPLE }), { a: { name: 'X' } });
    registry.register(localized({ b: SAMPLE }), { b: {} });

    expect(registry.samples()).toEqual([
      { template: 'a', params: { name: 'X' } },
      { template: 'b', params: {} },
    ]);
  });
});
