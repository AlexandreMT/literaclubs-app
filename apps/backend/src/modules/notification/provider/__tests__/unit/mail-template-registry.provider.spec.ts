import {
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../mail-template-registry.provider';

const SAMPLE: MailTemplateCopy = {
  subject: 'Assunto',
  paragraphs: ['Olá, {name}.'],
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
        'sample.welcome': { subject: 'Outro', paragraphs: ['Oi'] },
      }),
    ).toThrow(/sample\.welcome/);

    expect(registry.has('sample.new')).toBe(false);
    expect(registry.get('sample.welcome')).toEqual(SAMPLE);
  });
});
