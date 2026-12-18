import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';

// Routes answer under /api/v1, as in main.ts. Needs what the app needs to start: Postgres running and JWT_SECRET in .env.
// Uses unique e-mails per run and deletes only the users it created (the password goes by cascade).
describe('AuthController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const created: string[] = [];
  const run = Date.now();
  const PASSWORD = '#Senha123';

  const emailFor = (name: string): string => {
    const email = `e2e.${run}.${name}@exemplo.com`;
    created.push(email);
    return email;
  };
  const signUp = (body: object) =>
    request(app.getHttpServer()).post('/api/v1/auth/sign-up').send(body);
  const signIn = (body: object) =>
    request(app.getHttpServer()).post('/api/v1/auth/sign-in').send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    applyApiPrefix(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.client.user.deleteMany({ where: { email: { in: created } } });
    await app.close();
  });

  test('sign-up answers 201 with the user, without the password', async () => {
    const email = emailFor('created');
    const res = await signUp({
      name: 'Ana Souza',
      email: `  ${email.toUpperCase()} `,
      password: PASSWORD,
    }).expect(201);
    expect(res.body).toMatchObject({
      name: 'Ana Souza',
      email,
      locale: 'en',
    });
    expect(res.body.id).toEqual(expect.any(String));
    expect(res.body).not.toHaveProperty('password');
    const user = await prisma.client.user.findUnique({
      where: { id: res.body.id },
    });
    expect(user?.locale).toBe('en');
    const profile = await prisma.client.profile.findUnique({
      where: { id: res.body.id },
    });
    expect(profile?.name).toBe('Ana Souza');
    const passwords = await prisma.client.password.findMany({
      where: { userId: res.body.id },
    });
    expect(passwords).toHaveLength(1);
    expect(passwords[0].id).not.toBe(res.body.id);
  });

  test('sign-up with the same email in another case answers 409 EMAIL_ALREADY_IN_USE', async () => {
    const email = emailFor('case');
    await signUp({ name: 'Ana Souza', email, password: PASSWORD }).expect(201);
    const res = await signUp({
      name: 'Ana Souza',
      email: email.toUpperCase(),
      password: PASSWORD,
    }).expect(409);
    expect(res.body.message).toContain('EMAIL_ALREADY_IN_USE');
  });

  test('sign-up with a weak password answers 400 WEAK_PASSWORD', async () => {
    const res = await signUp({
      name: 'Ana Souza',
      email: emailFor('weak'),
      password: 'abc',
    }).expect(400);
    expect(JSON.stringify(res.body.message)).toContain('WEAK_PASSWORD');
  });

  test('sign-up with an empty body answers 400 with a translatable code', async () => {
    const res = await signUp({}).expect(400);
    expect(res.body.message).toContain('INVALID_EMAIL');
  });

  test('two simultaneous sign-ups with one email answer 201 and 409', async () => {
    const same = {
      name: 'Ana Souza',
      email: emailFor('race'),
      password: PASSWORD,
    };
    const [a, b] = await Promise.all([signUp(same), signUp(same)]);
    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
    const conflict = a.status === 409 ? a : b;
    expect(conflict.body.message).toContain('EMAIL_ALREADY_IN_USE');
  });

  test('sign-in answers 200 with a token that opens a protected route', async () => {
    const email = emailFor('signin');
    await signUp({ name: 'Ana Souza', email, password: PASSWORD }).expect(201);
    const res = await signIn({
      email: email.toUpperCase(),
      password: PASSWORD,
    }).expect(200);
    expect(res.body.user).toMatchObject({
      name: 'Ana Souza',
      email,
      locale: 'en',
    });
    await request(app.getHttpServer())
      .get('/api/v1')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);
  });

  test('sign-up resolves Accept-Language when body.locale is omitted and sign-in returns it', async () => {
    const email = emailFor('accept-lang');
    const createdRes = await signUp({
      name: 'Ana Souza',
      email,
      password: PASSWORD,
    })
      .set('Accept-Language', 'es-AR,en;q=0.7')
      .expect(201);
    expect(createdRes.body.locale).toBe('es');
    const signInRes = await signIn({ email, password: PASSWORD }).expect(200);
    expect(signInRes.body.user.locale).toBe('es');
  });

  test('sign-up normalizes explicit body.locale and rejects unsupported locales with 400 INVALID_APP_LOCALE', async () => {
    const email = emailFor('explicit-locale');
    const createdRes = await signUp({
      name: 'Ana Souza',
      email,
      password: PASSWORD,
      locale: 'pt-PT',
    }).expect(201);
    expect(createdRes.body.locale).toBe('pt-BR');

    const badRes = await signUp({
      name: 'Ana Souza',
      email: emailFor('bad-locale'),
      password: PASSWORD,
      locale: 'fr',
    }).expect(400);
    expect(badRes.body.message).toContain('INVALID_APP_LOCALE');
  });

  test('sign-in with a wrong password answers 401 INVALID_CREDENTIALS', async () => {
    const email = emailFor('wrong');
    await signUp({ name: 'Ana Souza', email, password: PASSWORD }).expect(201);
    const res = await signIn({ email, password: '#Outra1234' }).expect(401);
    expect(res.body.message).toContain('INVALID_CREDENTIALS');
  });

  test('sign-in with an unknown email answers the same 401 INVALID_CREDENTIALS', async () => {
    const res = await signIn({
      email: emailFor('unknown'),
      password: PASSWORD,
    }).expect(401);
    expect(res.body.message).toContain('INVALID_CREDENTIALS');
  });

  test('sign-in with a known email and a non-string password answers 401 INVALID_CREDENTIALS', async () => {
    const email = emailFor('numeric');
    await signUp({ name: 'Ana Souza', email, password: PASSWORD }).expect(201);
    const res = await signIn({ email, password: 123 }).expect(401);
    expect(res.body.message).toContain('INVALID_CREDENTIALS');
  });

  test('sign-in with an empty body answers 401 INVALID_CREDENTIALS', async () => {
    const res = await signIn({}).expect(401);
    expect(res.body.message).toContain('INVALID_CREDENTIALS');
  });
});
