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
    registry.register({ 'sample.welcome': SAMPLE });

    expect(registry.has('sample.welcome')).toBe(true);
    expect(registry.get('sample.welcome')).toEqual(SAMPLE);
    expect(registry.get('sample.missing')).toBeUndefined();
  });

  test('throws on duplicate key collision without partially mutating existing entries', () => {
    const registry = new MailTemplateRegistry();
    registry.register({ 'sample.welcome': SAMPLE });

    expect(() =>
      registry.register({
        'sample.new': SAMPLE,
        'sample.welcome': { ...SAMPLE, subject: 'Outro' },
      }),
    ).toThrow(/sample\.welcome/);

    expect(registry.has('sample.new')).toBe(false);
    expect(registry.get('sample.welcome')).toEqual(SAMPLE);
  });
});
