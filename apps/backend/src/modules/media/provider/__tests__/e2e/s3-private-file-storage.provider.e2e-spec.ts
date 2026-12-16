import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { readStorageConfig } from '../../storage.config';
import { S3PrivateFileStorage } from '../../s3-private-file-storage.provider';

// Needs MinIO from apps/backend/docker-compose.yml (bucket `literaclubs-private`, no anonymous access).
describe('S3PrivateFileStorage (e2e)', () => {
  const config = readStorageConfig(process.env);
  const storage = new S3PrivateFileStorage(config);
  const keys: string[] = [];
  const bytes = Uint8Array.from([37, 80, 68, 70, 45, 1, 2, 3, 4]);
  const newKey = (): string => {
    const key = `e2e-tests/${randomUUID()}.pdf`;
    keys.push(key);
    return key;
  };
  const sign = async (key: string, fileName: string): Promise<string> => {
    const url = await storage.signedDownloadUrl(key, {
      expiresInSeconds: 300,
      fileName,
    });
    expect(url.isFailure).toBe(false);
    return url.instance;
  };

  afterAll(async () => {
    for (const key of keys) await storage.delete(key);
  });

  it('refuses an anonymous read of a stored object', async () => {
    const key = newKey();
    expect((await storage.put(key, bytes, 'application/pdf')).isFailure).toBe(
      false,
    );

    const response = await fetch(
      `${config.endpoint}/${config.privateBucket}/${key}`,
    );
    expect(response.status).toBe(403);
  });

  it('serves the same bytes through a signed URL named after the file', async () => {
    const key = newKey();
    await storage.put(key, bytes, 'application/pdf');

    const response = await fetch(await sign(key, 'Guia de leitura.pdf'));
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain(
      "filename*=UTF-8''Guia%20de%20leitura.pdf",
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it('keeps a hostile file name out of the header and still signs', async () => {
    const key = newKey();
    await storage.put(key, bytes, 'application/pdf');

    const response = await fetch(
      await sign(key, 'Guia "spoiler"/parte 1\n.pdf'),
    );
    expect(response.status).toBe(200);
    const disposition = response.headers.get('content-disposition') ?? '';
    const ascii = /filename="([^"]*)"/.exec(disposition);
    expect(ascii).not.toBeNull();
    expect(ascii![1]).not.toMatch(/["\\/]|[\u0000-\u001f\u007f]/);
    expect(disposition).toContain('filename*=UTF-8');
    expect(disposition).toContain('spoiler');
  });

  it('strips accents from the ASCII fallback and keeps them in the UTF-8 name', async () => {
    const key = newKey();
    await storage.put(key, bytes, 'application/pdf');

    const response = await fetch(await sign(key, 'Leitura é ação.pdf'));
    const disposition = response.headers.get('content-disposition') ?? '';
    expect(disposition).toContain('filename="Leitura e acao.pdf"');
    expect(disposition).toContain(
      `filename*=UTF-8''${encodeURIComponent('Leitura é ação.pdf')}`,
    );
  });

  it('stops serving the object after delete', async () => {
    const key = newKey();
    await storage.put(key, bytes, 'application/pdf');
    const url = await sign(key, 'a.pdf');

    expect((await storage.delete(key)).isFailure).toBe(false);
    expect((await fetch(url)).status).toBe(404);
  });
});
