import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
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
  seedGenre,
  uniqueWord,
} from '../mock/club-e2e.mock';

// Needs Postgres with the migrations applied and JWT_SECRET in .env; the file storage is in memory.
describe('Club creation API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let a: TestAccount;
  let b: TestAccount;
  let c: TestAccount;
  const genreIds: string[] = [];
  const genreNames: string[] = [];
  const word = uniqueWord();
  const publishedName = `Leitores ${word}`;
  const publishedSlug = `leitores-${word}`;

  const bearer = (account: TestAccount) => ({
    Authorization: `Bearer ${account.token}`,
  });

  beforeAll(async () => {
    app = await createClubE2eApp(new InMemoryFileStorage());
    prisma = app.get(PrismaService);
    a = await createTestAccount(app, `club-flow-a-${randomUUID()}`);
    b = await createTestAccount(app, `club-flow-b-${randomUUID()}`);
    c = await createTestAccount(app, `club-flow-c-${randomUUID()}`);
    for (const name of [`Romance ${word}`, `Fantasia ${word}`]) {
      genreNames.push(name);
      genreIds.push(await seedGenre(prisma, name));
    }
  });

  afterAll(async () => {
    await cleanupClub(prisma, [a.id, b.id, c.id], genreIds);
    await app.close();
  });

  test('a draft filled step by step publishes with its creator as owner and shows to anyone', async () => {
    const server = app.getHttpServer();
    const started = await request(server)
      .post('/api/v1/clubs/drafts')
      .set(bearer(a))
      .send({ name: publishedName })
      .expect(201);
    expect(started.body.slugConflict).toBeNull();
    expect(started.body.draft).toMatchObject({
      name: publishedName,
      slug: publishedSlug,
      status: 'draft',
      furthestStep: 'identity',
    });
    const clubId = String(started.body.draft.id);

    const steps: [string, Record<string, unknown>][] = [
      ['identity', { description: 'Um clube para ler romances juntos.' }],
      [
        'audience',
        {
          clubType: 'general',
          genreIds,
          primaryLanguage: 'pt',
          countryCode: 'BR',
        },
      ],
      [
        'meetings',
        {
          format: 'online',
          meetingCadence: 'monthly',
          timeZone: 'America/Sao_Paulo',
        },
      ],
      [
        'access',
        { visibility: 'public', joinPolicy: 'open', rules: 'Respeito.' },
      ],
    ];
    for (const [step, fields] of steps) {
      await request(server)
        .patch(`/api/v1/clubs/drafts/${clubId}/steps/${step}`)
        .set(bearer(a))
        .send({ advance: true, ...fields })
        .expect(200);
    }

    const current = await request(server)
      .get('/api/v1/clubs/drafts/current')
      .set(bearer(a))
      .expect(200);
    expect(current.body).toMatchObject({
      id: clubId,
      furthestStep: 'review',
      genres: genreIds.map((id, index) => ({ id, name: genreNames[index] })),
    });

    const published = await request(server)
      .post(`/api/v1/clubs/drafts/${clubId}/publish`)
      .set(bearer(a))
      .expect(200);
    expect(published.body).toEqual({ slug: publishedSlug });

    const shown = await request(server)
      .get(`/api/v1/clubs/${publishedSlug}`)
      .expect(200);
    expect(shown.body).toMatchObject({
      id: clubId,
      status: 'published',
      memberCount: 1,
      genres: genreNames.map((name) => ({ name })),
    });
    expect(shown.body).not.toHaveProperty('creatorId');

    const memberships = await prisma.client.membership.findMany({
      where: { clubId },
    });
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({
      accountId: a.id,
      role: 'owner',
      status: 'active',
    });
    const club = await prisma.client.club.findUniqueOrThrow({
      where: { id: clubId },
    });
    expect(club.memberCount).toBe(1);

    await request(server)
      .get('/api/v1/clubs/drafts/current')
      .set(bearer(a))
      .expect(204);
  });

  test('a draft whose name gives a taken address keeps the conflict until the suggestion is accepted, then publishes', async () => {
    const server = app.getHttpServer();
    const started = await request(server)
      .post('/api/v1/clubs/drafts')
      .set(bearer(b))
      .send({ name: publishedName })
      .expect(201);
    expect(started.body.draft.slug).toBeNull();
    expect(started.body.slugConflict).toMatchObject({ slug: publishedSlug });
    const clubId = String(started.body.draft.id);

    // The identity step saved with the same name still answers the conflict: the draft has no address yet.
    const identity = await request(server)
      .patch(`/api/v1/clubs/drafts/${clubId}/steps/identity`)
      .set(bearer(b))
      .send({ name: publishedName, description: 'Outro clube de romances.' })
      .expect(200);
    expect(identity.body.draft.slug).toBeNull();
    expect(identity.body.slugConflict).toMatchObject({ slug: publishedSlug });
    const suggestion = String(identity.body.slugConflict.suggestion);
    expect(suggestion).not.toBe(publishedSlug);

    const accepted = await request(server)
      .patch(`/api/v1/clubs/drafts/${clubId}/steps/identity`)
      .set(bearer(b))
      .send({ slug: suggestion, advance: true })
      .expect(200);
    expect(accepted.body.slugConflict).toBeNull();
    expect(accepted.body.draft).toMatchObject({
      slug: suggestion,
      slugCustomized: true,
    });

    const steps: [string, Record<string, unknown>][] = [
      [
        'audience',
        { clubType: 'general', primaryLanguage: 'pt', countryCode: 'BR' },
      ],
      [
        'meetings',
        {
          format: 'online',
          meetingCadence: 'monthly',
          timeZone: 'America/Sao_Paulo',
        },
      ],
      [
        'access',
        { visibility: 'public', joinPolicy: 'open', rules: 'Respeito.' },
      ],
    ];
    for (const [step, fields] of steps) {
      await request(server)
        .patch(`/api/v1/clubs/drafts/${clubId}/steps/${step}`)
        .set(bearer(b))
        .send({ advance: true, ...fields })
        .expect(200);
    }

    const published = await request(server)
      .post(`/api/v1/clubs/drafts/${clubId}/publish`)
      .set(bearer(b))
      .expect(200);
    expect(published.body).toEqual({ slug: suggestion });
  });

  test('refusals: second draft, parallel starts, slug conflict, incomplete, foreign draft, genre limit, reserved slug', async () => {
    const server = app.getHttpServer();
    const draftName = `Rascunho ${word}`;
    const draftSlug = `rascunho-${word}`;

    const started = await request(server)
      .post('/api/v1/clubs/drafts')
      .set(bearer(a))
      .send({ name: draftName })
      .expect(201);
    const draftId = String(started.body.draft.id);
    expect(started.body.draft.slug).toBe(draftSlug);

    const second = await request(server)
      .post('/api/v1/clubs/drafts')
      .set(bearer(a))
      .send({ name: `Outro ${word}` })
      .expect(409);
    expect(second.body.message).toEqual(['CLUB_DRAFT_EXISTS']);

    // A double click: both requests pass the read-before-write check; the unique index refuses one.
    const parallel = await Promise.all(
      [1, 2].map(() =>
        request(server)
          .post('/api/v1/clubs/drafts')
          .set(bearer(b))
          .send({ name: `Paralelo ${word}` }),
      ),
    );
    expect(parallel.map((res) => res.status).sort((x, y) => x - y)).toEqual([
      201, 409,
    ]);
    const refused = parallel.find((res) => res.status === 409);
    expect(refused?.body.message).toEqual(['CLUB_DRAFT_EXISTS']);
    const bDraftId = String(
      parallel.find((res) => res.status === 201)?.body.draft.id,
    );
    await request(server)
      .delete(`/api/v1/clubs/drafts/${bDraftId}`)
      .set(bearer(b))
      .expect(204);

    const conflicting = await request(server)
      .post('/api/v1/clubs/drafts')
      .set(bearer(b))
      .send({ name: publishedName })
      .expect(201);
    expect(conflicting.body.draft.slug).toBeNull();
    expect(conflicting.body.slugConflict).toEqual({
      slug: publishedSlug,
      suggestion: expect.any(String),
    });
    expect(conflicting.body.slugConflict.suggestion).not.toBe(publishedSlug);

    const incomplete = await request(server)
      .post(`/api/v1/clubs/drafts/${draftId}/publish`)
      .set(bearer(a))
      .expect(400);
    expect(incomplete.body.message).toEqual(['CLUB_INCOMPLETE']);
    expect(incomplete.body.details[0].fields).toContain('rules');

    const foreign = [
      request(server)
        .patch(`/api/v1/clubs/drafts/${draftId}/steps/identity`)
        .set(bearer(b))
        .send({ description: 'Invasão' }),
      request(server)
        .post(`/api/v1/clubs/drafts/${draftId}/publish`)
        .set(bearer(b)),
      request(server).delete(`/api/v1/clubs/drafts/${draftId}`).set(bearer(b)),
      request(server)
        .post(`/api/v1/clubs/${draftId}/cover`)
        .set(bearer(b))
        .attach('file', Buffer.from('not used'), 'capa.png'),
    ];
    for (const res of await Promise.all(foreign)) {
      expect(res.status).toBe(404);
      expect(res.body.message).toEqual(['CLUB_NOT_FOUND']);
    }

    await request(server).get(`/api/v1/clubs/${draftSlug}`).expect(404);
    await request(server)
      .get(`/api/v1/clubs/${draftSlug}`)
      .set(bearer(b))
      .expect(404);
    const own = await request(server)
      .get(`/api/v1/clubs/${draftSlug}`)
      .set(bearer(a))
      .expect(200);
    expect(own.body).toMatchObject({ id: draftId, status: 'draft' });

    const tooMany = await request(server)
      .patch(`/api/v1/clubs/drafts/${draftId}/steps/audience`)
      .set(bearer(a))
      .send({ genreIds: Array.from({ length: 6 }, () => randomUUID()) })
      .expect(400);
    expect(tooMany.body.message).toEqual(['CLUB_GENRE_LIMIT']);
    expect(tooMany.body.details).toEqual([{ max: 5 }]);

    const reserved = await request(server)
      .get('/api/v1/clubs/slug-availability')
      .query({ slug: 'new' })
      .set(bearer(a))
      .expect(200);
    expect(reserved.body).toMatchObject({ slug: 'new', available: false });

    const free = await request(server)
      .get('/api/v1/clubs/slug-availability')
      .query({ slug: `livre-${word}` })
      .set(bearer(a))
      .expect(200);
    expect(free.body).toEqual({
      slug: `livre-${word}`,
      available: true,
      suggestion: null,
    });
  });

  test('routes need a token except the club page', async () => {
    const server = app.getHttpServer();
    await request(server).post('/api/v1/clubs/drafts').send({}).expect(401);
    await request(server).get('/api/v1/clubs/drafts/current').expect(401);
    await request(server)
      .get('/api/v1/clubs/slug-availability?slug=abc')
      .expect(401);
  });

  test('the Swagger document lists every club route', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth().build(),
    );
    const paths = Object.keys(document.paths);
    expect(paths).toEqual(
      expect.arrayContaining([
        '/api/v1/clubs/drafts',
        '/api/v1/clubs/drafts/current',
        '/api/v1/clubs/drafts/{id}/steps/{step}',
        '/api/v1/clubs/drafts/{id}/publish',
        '/api/v1/clubs/drafts/{id}',
        '/api/v1/clubs/{id}/cover',
        '/api/v1/clubs/slug-availability',
        '/api/v1/clubs/{slug}',
      ]),
    );
    expect(paths).not.toContain('/api/v1/club');
    const cover = document.paths['/api/v1/clubs/{id}/cover'].post;
    expect(Object.keys(cover?.requestBody ?? {})).toContain('content');
    expect(Object.keys(cover?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '404', '409', '500']),
    );
  });

  test('identity step saves, clears and exposes introVideo on GET /clubs/:slug', async () => {
    const server = app.getHttpServer();
    const clubWord = uniqueWord();
    const name = `Video ${clubWord}`;
    const slug = `video-${clubWord}`;
    const started = await request(server)
      .post('/api/v1/clubs/drafts')
      .set(bearer(c))
      .send({ name })
      .expect(201);
    const clubId = String(started.body.draft.id);

    const saved = await request(server)
      .patch(`/api/v1/clubs/drafts/${clubId}/steps/identity`)
      .set(bearer(c))
      .send({ introVideoUrl: 'https://youtu.be/dQw4w9WgXcQ' })
      .expect(200);
    expect(saved.body.draft.introVideoUrl).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(saved.body.draft.introVideo).toEqual({
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      provider: 'youtube',
      videoId: 'dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
      watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    });

    const shown = await request(server)
      .get(`/api/v1/clubs/${slug}`)
      .set(bearer(c))
      .expect(200);
    expect(shown.body.introVideo).toEqual(saved.body.draft.introVideo);

    const bad = await request(server)
      .patch(`/api/v1/clubs/drafts/${clubId}/steps/identity`)
      .set(bearer(c))
      .send({ introVideoUrl: 'https://example.com/video' })
      .expect(400);
    expect(bad.body.message).toEqual(['VIDEO_PROVIDER_UNSUPPORTED']);

    const cleared = await request(server)
      .patch(`/api/v1/clubs/drafts/${clubId}/steps/identity`)
      .set(bearer(c))
      .send({ introVideoUrl: null })
      .expect(200);
    expect(cleared.body.draft.introVideoUrl).toBeNull();
    expect(cleared.body.draft.introVideo).toBeNull();
  });
});
