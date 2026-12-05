import { createHash } from 'node:crypto';
import { CryptoSecureToken } from '../../crypto-secure-token.provider';

describe('CryptoSecureToken', () => {
  const provider = new CryptoSecureToken();

  test('generates a 43-char base64url token whose hash is its SHA-256 hex', async () => {
    const { token, hash } = (await provider.generate()).instance;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(createHash('sha256').update(token).digest('hex'));
    expect((await provider.hash(token)).instance).toBe(hash);
  });

  test('two tokens differ', async () => {
    const a = (await provider.generate()).instance;
    const b = (await provider.generate()).instance;
    expect(a.token).not.toBe(b.token);
    expect(a.hash).not.toBe(b.hash);
  });
});
