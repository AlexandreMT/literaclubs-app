import { EMAIL_CHANGE_TTL_MS, EmailChange } from '../../email-change.entity';

const ID = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';
const NOW = new Date('2026-12-05T12:00:00.000Z');

const start = () =>
  EmailChange.start({ id: ID, userId: USER_ID, newEmail: 'Nova@Exemplo.com', tokenHash: 'hash:token-1', now: NOW });

describe('EmailChange', () => {
  test('start sets expiresAt 24 h after now', () => {
    const result = start();
    expect(result.isOk).toBe(true);
    expect(result.instance.expiresAt.getTime()).toBe(NOW.getTime() + EMAIL_CHANGE_TTL_MS);
    expect(result.instance.newEmail).toBe('nova@exemplo.com');
    expect(result.instance.confirmedAt).toBeUndefined();
  });

  test('is usable before expiry and not after, nor once confirmed', () => {
    const change = start().instance;
    expect(change.isUsable(new Date(NOW.getTime() + EMAIL_CHANGE_TTL_MS - 1))).toBe(true);
    expect(change.isUsable(new Date(NOW.getTime() + EMAIL_CHANGE_TTL_MS))).toBe(false);
    const confirmed = change.confirm(NOW).instance;
    expect(confirmed.confirmedAt).toEqual(NOW);
    expect(confirmed.isUsable(NOW)).toBe(false);
  });

  test('confirm on an unusable change fails EMAIL_CHANGE_LINK_INVALID', () => {
    const change = start().instance;
    const late = new Date(NOW.getTime() + EMAIL_CHANGE_TTL_MS + 1);
    expect(change.confirm(late).errors).toContain('EMAIL_CHANGE_LINK_INVALID');
    const confirmed = change.confirm(NOW).instance;
    expect(confirmed.confirm(NOW).errors).toContain('EMAIL_CHANGE_LINK_INVALID');
  });

  test('rejects an invalid e-mail and an empty hash', () => {
    expect(EmailChange.start({ id: ID, userId: USER_ID, newEmail: 'x', tokenHash: 'h', now: NOW }).errors).toContain(
      'INVALID_EMAIL',
    );
    expect(EmailChange.start({ id: ID, userId: USER_ID, newEmail: 'a@b.co', tokenHash: '', now: NOW }).isFailure).toBe(
      true,
    );
  });
});
