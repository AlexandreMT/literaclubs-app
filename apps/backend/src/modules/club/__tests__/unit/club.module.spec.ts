import { CLUB_MAIL_TEMPLATES } from '@literaclubs/club';
import { APP_LOCALES } from '@literaclubs/shared';
import { MailTemplateRegistry } from '../../../notification';
import { ClubModule } from '../../club.module';

describe('ClubModule', () => {
  test('onModuleInit registers both club mail templates across all APP_LOCALES', () => {
    const registry = new MailTemplateRegistry();

    new ClubModule(registry).onModuleInit();

    for (const template of Object.values(CLUB_MAIL_TEMPLATES)) {
      expect(registry.has(template)).toBe(true);
      for (const locale of APP_LOCALES) {
        expect(registry.get(template, locale)).toBeDefined();
      }
    }
  });
});
