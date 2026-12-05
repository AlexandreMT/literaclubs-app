import { isMailTemplate, MAIL_TEMPLATES } from '../../mail-template.constant';

test('knows the four templates of LC-23', () => {
  expect(MAIL_TEMPLATES).toEqual([
    'emailChangeConfirmation',
    'emailChangeNotice',
    'emailInUseNotice',
    'passwordChangedNotice',
  ]);
  expect(isMailTemplate('passwordChangedNotice')).toBe(true);
  expect(isMailTemplate('welcome')).toBe(false);
});
