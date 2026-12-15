import {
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

describe('MailTemplateRegistry', () => {
  test('registers templates and retrieves them by namespaced key', () => {
    const registry = new MailTemplateRegistry();
    registry.register({ 'sample.welcome': SAMPLE }, { 'sample.welcome': {} });

    expect(registry.has('sample.welcome')).toBe(true);
    expect(registry.get('sample.welcome')).toEqual(SAMPLE);
    expect(registry.get('sample.missing')).toBeUndefined();
  });

  test('throws on duplicate key collision without partially mutating existing entries', () => {
    const registry = new MailTemplateRegistry();
    registry.register({ 'sample.welcome': SAMPLE }, { 'sample.welcome': {} });

    expect(() =>
      registry.register(
        {
          'sample.new': SAMPLE,
          'sample.welcome': { ...SAMPLE, subject: 'Outro' },
        },
        { 'sample.new': {}, 'sample.welcome': {} },
      ),
    ).toThrow(/sample\.welcome/);

    expect(registry.has('sample.new')).toBe(false);
    expect(registry.get('sample.welcome')).toEqual(SAMPLE);
  });

  test('throws when an entry has no sample params', () => {
    const registry = new MailTemplateRegistry();

    expect(() => registry.register({ a: SAMPLE }, {})).toThrow(
      'Mail template "a" has no sample params.',
    );
  });

  test('throws when sample params name an unknown template', () => {
    const registry = new MailTemplateRegistry();

    expect(() => registry.register({ a: SAMPLE }, { a: {}, b: {} })).toThrow(
      'Sample params for unknown mail template "b".',
    );
  });

  test('lists the samples in registration order', () => {
    const registry = new MailTemplateRegistry();
    registry.register({ a: SAMPLE }, { a: { name: 'X' } });
    registry.register({ b: SAMPLE }, { b: {} });

    expect(registry.samples()).toEqual([
      { template: 'a', params: { name: 'X' } },
      { template: 'b', params: {} },
    ]);
  });
});
