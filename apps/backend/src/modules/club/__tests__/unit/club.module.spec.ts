import { CLUB_MAIL_TEMPLATES } from '@literaclubs/club';
import { MailTemplateRegistry } from '../../../notification';
import { ClubModule } from '../../club.module';

describe('ClubModule', () => {
  test('onModuleInit registers both club mail templates', () => {
    const registry = new MailTemplateRegistry();

    new ClubModule(registry).onModuleInit();

    for (const template of Object.values(CLUB_MAIL_TEMPLATES)) {
      expect(registry.has(template)).toBe(true);
    }
  });
});
