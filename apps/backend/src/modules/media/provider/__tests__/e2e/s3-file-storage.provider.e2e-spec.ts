import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readStorageConfig } from '../../storage.config';
import { S3FileStorage } from '../../s3-file-storage.provider';

// Needs MinIO from apps/backend/docker-compose.yml (bucket `literaclubs`, public download).
describe('S3FileStorage (e2e)', () => {
  const storage = new S3FileStorage(readStorageConfig(process.env));
  const keys: string[] = [];
  const newKey = (): string => {
    const key = `e2e-tests/${randomUUID()}.webp`;
    keys.push(key);
    return key;
  };

  afterAll(async () => {
    for (const key of keys) await storage.delete(key);
  });

  it('puts an object that the public URL serves with the same bytes and content type', async () => {
    const key = newKey();
    const bytes = Uint8Array.from([82, 73, 70, 70, 1, 2, 3, 4, 5]);

    const put = await storage.put(key, bytes, 'image/webp');
    expect(put.isFailure).toBe(false);

    const response = await fetch(storage.publicUrl(key));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it('deletes an object so the public URL no longer serves it', async () => {
    const key = newKey();
    await storage.put(key, Uint8Array.from([1, 2, 3]), 'image/webp');

    const deleted = await storage.delete(key);
    expect(deleted.isFailure).toBe(false);

    const response = await fetch(storage.publicUrl(key));
    expect([403, 404]).toContain(response.status);
  });

  it('succeeds when deleting a missing key', async () => {
    const result = await storage.delete(`e2e-tests/${randomUUID()}.webp`);
    expect(result.isFailure).toBe(false);
  });
});
