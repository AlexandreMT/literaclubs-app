import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types';
import { PrismaService } from '../../../../../db/prisma.service';
import {
  createTestAccount,
  type TestAccount,
} from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import { InMemoryFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-file-storage';
import {
  cleanupClub,
  createClubE2eApp,
  uniqueWord,
} from '../mock/club-e2e.mock';

function png(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: '#2f5d8a' },
  })
    .png()
    .toBuffer();
}

function keyOf(url: string): string {
  return url.replace('http://storage.test/', '');
}

// Needs Postgres with the migrations applied and JWT_SECRET in .env; the file storage is in memory.
describe('Club cover API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let storage: InMemoryFileStorage;
  let account: TestAccount;
  let clubId: string;

  const bearer = () => ({ Authorization: `Bearer ${account.token}` });

  async function startDraft(): Promise<string> {
    const started = await request(app.getHttpServer())
      .post('/api/v1/clubs/drafts')
      .set(bearer())
      .send({ name: `Capas ${uniqueWord()}` })
      .expect(201);
    return String(started.body.draft.id);
  }

  beforeAll(async () => {
    storage = new InMemoryFileStorage();
    app = await createClubE2eApp(storage);
    prisma = app.get(PrismaService);
    account = await createTestAccount(app, `club-cover-${randomUUID()}`);
    clubId = await startDraft();
  });

  afterAll(async () => {
    await cleanupClub(prisma, [account.id]);
    await app.close();
  });

  test('a landscape cover is stored as WebP, replaced, then removed', async () => {
    const server = app.getHttpServer();
    const first = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .attach('file', await png(2400, 1200), 'capa.png')
      .expect(200);
    expect(first.body).toEqual({
      coverMediaId: expect.any(String),
      coverUrl: expect.stringMatching(/\/club-covers\/[0-9a-f-]+\.webp$/),
    });
    const firstKey = keyOf(String(first.body.coverUrl));
    expect(storage.files.has(firstKey)).toBe(true);

    const second = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .attach('file', await png(2000, 1000), 'outra.png')
      .expect(200);
    const secondKey = keyOf(String(second.body.coverUrl));
    expect(storage.files.has(secondKey)).toBe(true);
    expect(storage.files.has(firstKey)).toBe(false);
    const firstAsset = await prisma.client.mediaAsset.findUniqueOrThrow({
      where: { id: String(first.body.coverMediaId) },
    });
    expect(firstAsset.status).toBe('removed');

    const current = await request(server)
      .get('/api/v1/clubs/drafts/current')
      .set(bearer())
      .expect(200);
    expect(current.body.coverUrl).toBe(second.body.coverUrl);

    await request(server)
      .delete(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .expect(204);
    expect(storage.files.has(secondKey)).toBe(false);
  });

  test('refuses a portrait image, a lying file, a missing file and a file over 5 MB', async () => {
    const server = app.getHttpServer();
    const portrait = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .attach('file', await png(1200, 1600), 'retrato.png')
      .expect(400);
    expect(portrait.body.message).toEqual(['IMAGE_NOT_LANDSCAPE']);

    const lying = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .attach('file', Buffer.from('apenas texto, não uma imagem'), 'capa.jpg')
      .expect(400);
    expect(lying.body.message).toEqual(['IMAGE_INVALID_TYPE']);

    const missing = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .field('other', 'x')
      .expect(400);
    expect(missing.body.message).toEqual(['IMAGE_INVALID_TYPE']);

    const tooLarge = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .attach('file', Buffer.alloc(6 * 1024 * 1024, 1), 'enorme.png')
      .expect(400);
    expect(tooLarge.body.message).toEqual(['IMAGE_TOO_LARGE']);
    expect(tooLarge.body.details[0].maxBytes).toBe(5242880);
  });

  test('discarding a draft removes its cover file', async () => {
    const server = app.getHttpServer();
    const uploaded = await request(server)
      .post(`/api/v1/clubs/${clubId}/cover`)
      .set(bearer())
      .attach('file', await png(1800, 900), 'capa.png')
      .expect(200);
    const key = keyOf(String(uploaded.body.coverUrl));
    expect(storage.files.has(key)).toBe(true);

    await request(server)
      .delete(`/api/v1/clubs/drafts/${clubId}`)
      .set(bearer())
      .expect(204);
    expect(storage.files.has(key)).toBe(false);
    await request(server)
      .get('/api/v1/clubs/drafts/current')
      .set(bearer())
      .expect(204);
  });
});
