import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { MailMessage } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import { QueuedMailSender } from '../../../../notification';

// Needs Postgres running and a JWT_SECRET (at least 32 characters) in the environment.
// Mail goes to a fake that records each message and can be told to fail one template.
class FakeMailSender {
  readonly sent: MailMessage[] = [];
  readonly failing = new Set<string>();

  async send(message: MailMessage): Promise<Result<void>> {
    this.sent.push(message);
    if (this.failing.has(message.template)) return Result.fail('SMTP_DOWN');
    return Result.ok();
  }

  last(template: string): MailMessage | undefined {
    return [...this.sent].reverse().find((m) => m.template === template);
  }
}

interface Account {
  id: string;
  email: string;
  token: string;
}

describe('MeProfileController (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let jwt: JwtService;
  const mail = new FakeMailSender();
  const userIds: string[] = [];
  const run = Date.now();
  const PASSWORD = '#Senha123';
  let counter = 0;

  const freshEmail = (): string => `e2e.me.${run}.${++counter}@exemplo.com`;
  const http = () => request(app.getHttpServer());
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createAccount(
    name = 'Helena Duarte',
    email = freshEmail(),
  ): Promise<Account> {
    const created = await http()
      .post('/api/v1/auth/sign-up')
      .send({ name, email, password: PASSWORD })
      .expect(201);
    userIds.push(created.body.id);
    const session = await http()
      .post('/api/v1/auth/sign-in')
      .send({ email, password: PASSWORD })
      .expect(200);
    return { id: created.body.id, email, token: session.body.accessToken };
  }

  const getProfile = (token: string) =>
    http().get('/api/v1/me/profile').set(as(token));
  const patchProfile = (token: string, body: object) =>
    http().patch('/api/v1/me/profile').set(as(token)).send(body);
  const patchLocale = (token: string, body: object) =>
    http().patch('/api/v1/me/locale').set(as(token)).send(body);
  const requestChange = (
    token: string,
    newEmail: string,
    currentPassword = PASSWORD,
  ) =>
    http()
      .post('/api/v1/me/email-change')
      .set(as(token))
      .send({ newEmail, currentPassword });
  const confirm = (token: string) =>
    http().post('/api/v1/auth/email-change/confirm').send({ token });
  const refresh = (token: string) =>
    http().post('/api/v1/auth/token').set(as(token));
  const linkTokenOf = (message: MailMessage | undefined): string => {
    const url = new URL(message!.params.link);
    return url.searchParams.get('token')!;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(QueuedMailSender)
      .useValue(mail)
      .compile();
    app = moduleRef.createNestApplication();
    applyApiPrefix(app);
    await app.init();
    prisma = app.get(PrismaService);
    jwt = app.get(JwtService);
  });

  afterEach(() => {
    mail.failing.clear();
  });

  afterAll(async () => {
    await prisma.client.emailChange.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.client.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  test('GET /me/profile answers the profile without any pending e-mail', async () => {
    const a = await createAccount();
    const res = await getProfile(a.token).expect(200);
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'id',
        'name',
        'email',
        'bio',
        'countryCode',
        'city',
        'languages',
        'passwordChangedAt',
      ].sort(),
    );
    expect(res.body).toMatchObject({
      id: a.id,
      name: 'Helena Duarte',
      email: a.email,
      bio: null,
      countryCode: null,
      city: null,
      languages: [],
    });
    await requestChange(a.token, freshEmail()).expect(204);
    const after = await getProfile(a.token).expect(200);
    expect(Object.keys(after.body)).toEqual(Object.keys(res.body));
  });

  test('PATCH about then location saves each section and answers the profile', async () => {
    const a = await createAccount();
    const about = await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte Lima',
      bio: '  Leio de tudo.  ',
    }).expect(200);
    expect(about.body).toMatchObject({
      name: 'Helena Duarte Lima',
      bio: 'Leio de tudo.',
    });
    const location = await patchProfile(a.token, {
      section: 'location',
      countryCode: 'BR',
      city: 'Recife',
      languages: ['pt', 'en'],
    }).expect(200);
    expect(location.body).toMatchObject({
      name: 'Helena Duarte Lima',
      bio: 'Leio de tudo.',
      countryCode: 'BR',
      city: 'Recife',
      languages: ['pt', 'en'],
    });
    const reread = await getProfile(a.token).expect(200);
    expect(reread.body).toEqual(location.body);
  });

  test('PATCH with empty bio and city clears them', async () => {
    const a = await createAccount();
    await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte',
      bio: 'Algo',
    }).expect(200);
    await patchProfile(a.token, {
      section: 'location',
      countryCode: 'BR',
      city: 'Recife',
      languages: ['pt'],
    }).expect(200);
    const about = await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte',
      bio: '   ',
    }).expect(200);
    expect(about.body.bio).toBeNull();
    const location = await patchProfile(a.token, {
      section: 'location',
      countryCode: null,
      city: '',
      languages: [],
    }).expect(200);
    expect(location.body).toMatchObject({
      countryCode: null,
      city: null,
      languages: [],
    });
  });

  test('PATCH with a 301-char bio answers 400 BIO_TOO_LONG', async () => {
    const a = await createAccount();
    const res = await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte',
      bio: 'x'.repeat(301),
    }).expect(400);
    expect(JSON.stringify(res.body.message)).toContain('BIO_TOO_LONG');
  });

  test('PATCH with an unknown section answers 400 INVALID_PROFILE_SECTION', async () => {
    const a = await createAccount();
    const res = await patchProfile(a.token, { section: 'photo' }).expect(400);
    expect(JSON.stringify(res.body.message)).toContain(
      'INVALID_PROFILE_SECTION',
    );
  });

  test('PATCH without a name or with a non-string field answers 400, never 500', async () => {
    const a = await createAccount();
    const noName = await patchProfile(a.token, { section: 'about' }).expect(
      400,
    );
    expect(JSON.stringify(noName.body.message)).toContain('NAME_TOO_SHORT');
    const badBio = await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte',
      bio: 5,
    }).expect(400);
    expect(JSON.stringify(badBio.body.message)).toContain('BIO_TOO_SHORT');
    await patchProfile(a.token, { section: 'location', city: 7 }).expect(400);
  });

  test('PATCH keeps the fields it omits and clears the ones sent as null', async () => {
    const a = await createAccount();
    await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte',
      bio: 'Leio de tudo.',
    }).expect(200);
    await patchProfile(a.token, {
      section: 'location',
      countryCode: 'BR',
      city: 'Recife',
      languages: ['pt', 'en'],
    }).expect(200);
    const about = await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Souza',
    }).expect(200);
    expect(about.body.bio).toBe('Leio de tudo.');
    const location = await patchProfile(a.token, {
      section: 'location',
      city: 'Olinda',
    }).expect(200);
    expect(location.body).toMatchObject({
      countryCode: 'BR',
      city: 'Olinda',
      languages: ['pt', 'en'],
    });
    const cleared = await patchProfile(a.token, {
      section: 'location',
      countryCode: null,
    }).expect(200);
    expect(cleared.body).toMatchObject({
      countryCode: null,
      city: 'Olinda',
      languages: ['pt', 'en'],
    });
  });

  test('POST /me/email-change answers the same 204 and empty body for a free and an in-use address', async () => {
    const a = await createAccount();
    const b = await createAccount();
    const free = await requestChange(a.token, freshEmail()).expect(204);
    const used = await requestChange(a.token, b.email).expect(204);
    expect([free.text, used.text]).toEqual(['', '']);
    expect(
      await prisma.client.emailChange.count({ where: { userId: a.id } }),
    ).toBe(1);
    expect(mail.last('account.emailInUseNotice')?.to).toBe(b.email);
  });

  test('an in-use request expires the earlier link and sends the requester notice like a free one', async () => {
    const a = await createAccount();
    const b = await createAccount();
    await requestChange(a.token, freshEmail()).expect(204);
    const earlier = linkTokenOf(mail.last('account.emailChangeConfirmation'));
    mail.sent.length = 0;
    await requestChange(a.token, b.email).expect(204);
    expect(mail.sent.map((m) => [m.to, m.template])).toEqual([
      [b.email, 'account.emailInUseNotice'],
      [a.email, 'account.emailChangeNotice'],
    ]);
    const res = await confirm(earlier).expect(400);
    expect(JSON.stringify(res.body.message)).toContain(
      'EMAIL_CHANGE_LINK_INVALID',
    );
  });

  test('PATCH /me/profile for a soft-deleted account answers 401 and writes nothing', async () => {
    const a = await createAccount();
    await prisma.client.user.update({
      where: { id: a.id },
      data: { deletedAt: new Date() },
    });
    await patchProfile(a.token, {
      section: 'about',
      name: 'Nome Novo',
    }).expect(401);
    const row = await prisma.client.profile.findUnique({
      where: { id: a.id },
    });
    expect(row?.name).toBe('Helena Duarte');
  });

  test('a wrong current password answers 400 INVALID_CURRENT_PASSWORD', async () => {
    const a = await createAccount();
    const res = await requestChange(a.token, freshEmail(), '#Errada123').expect(
      400,
    );
    expect(JSON.stringify(res.body.message)).toContain(
      'INVALID_CURRENT_PASSWORD',
    );
    const pw = await http()
      .put('/api/v1/me/password')
      .set(as(a.token))
      .send({ currentPassword: '#Errada123', newPassword: '#Nova12345' })
      .expect(400);
    expect(JSON.stringify(pw.body.message)).toContain(
      'INVALID_CURRENT_PASSWORD',
    );
  });

  test('a failing link send answers 503 MAIL_DELIVERY_FAILED', async () => {
    const a = await createAccount();
    mail.failing.add('account.emailChangeConfirmation');
    const res = await requestChange(a.token, freshEmail()).expect(503);
    expect(JSON.stringify(res.body.message)).toContain('MAIL_DELIVERY_FAILED');
  });

  test('a failing notice does not fail the request', async () => {
    const a = await createAccount();
    mail.failing.add('account.emailChangeNotice');
    await requestChange(a.token, freshEmail()).expect(204);
  });

  test('confirm with the link token changes the e-mail; reusing it answers 400 EMAIL_CHANGE_LINK_INVALID', async () => {
    const a = await createAccount();
    const target = freshEmail();
    await requestChange(a.token, target).expect(204);
    const token = linkTokenOf(mail.last('account.emailChangeConfirmation'));
    const done = await confirm(token).expect(200);
    expect(done.body).toEqual({ userId: a.id });
    const row = await prisma.client.user.findUnique({ where: { id: a.id } });
    expect(row?.email).toBe(target);
    const again = await confirm(token).expect(400);
    expect(JSON.stringify(again.body.message)).toContain(
      'EMAIL_CHANGE_LINK_INVALID',
    );
    await confirm('not-a-token').expect(400);
  });

  test('confirm after B signs up with the address answers 409 EMAIL_ALREADY_IN_USE', async () => {
    const a = await createAccount();
    const target = freshEmail();
    await requestChange(a.token, target).expect(204);
    const token = linkTokenOf(mail.last('account.emailChangeConfirmation'));
    await createAccount('Beatriz Lima', target);
    const res = await confirm(token).expect(409);
    expect(JSON.stringify(res.body.message)).toContain('EMAIL_ALREADY_IN_USE');
    const row = await prisma.client.user.findUnique({ where: { id: a.id } });
    expect(row?.email).toBe(a.email);
  });

  test('PUT /me/password changes the password: sign-in works with the new one only', async () => {
    const a = await createAccount();
    const NEW = '#NovaSenha456';
    await http()
      .put('/api/v1/me/password')
      .set(as(a.token))
      .send({ currentPassword: PASSWORD, newPassword: NEW })
      .expect(204);
    await http()
      .post('/api/v1/auth/sign-in')
      .send({ email: a.email, password: NEW })
      .expect(200);
    await http()
      .post('/api/v1/auth/sign-in')
      .send({ email: a.email, password: PASSWORD })
      .expect(401);
    expect(mail.last('account.passwordChangedNotice')?.to).toBe(a.email);
  });

  test('PUT /me/password with a weak new password answers 400 WEAK_PASSWORD', async () => {
    const a = await createAccount();
    const res = await http()
      .put('/api/v1/me/password')
      .set(as(a.token))
      .send({ currentPassword: PASSWORD, newPassword: 'abc' })
      .expect(400);
    expect(JSON.stringify(res.body.message)).toContain('WEAK_PASSWORD');
  });

  test('POST /auth/token keeps exp and carries the current name and e-mail', async () => {
    const a = await createAccount();
    const before = jwt.decode<{ exp: number }>(a.token);
    await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Duarte',
      bio: null,
    }).expect(200);
    await patchProfile(a.token, {
      section: 'about',
      name: 'Helena Souza',
      bio: null,
    }).expect(200);
    const res = await refresh(a.token).expect(200);
    const after = jwt.decode<{
      exp: number;
      name: string;
      email: string;
      sub: string;
    }>(res.body.accessToken);
    expect(Math.abs(after.exp - before.exp)).toBeLessThanOrEqual(1);
    expect(after).toMatchObject({
      sub: a.id,
      name: 'Helena Souza',
      email: a.email,
    });
    expect(Object.keys(res.body)).toEqual(['accessToken']);
  });

  test('POST /auth/token answers 401 for a soft-deleted account', async () => {
    const a = await createAccount();
    await prisma.client.user.update({
      where: { id: a.id },
      data: { deletedAt: new Date() },
    });
    const res = await refresh(a.token).expect(401);
    expect(JSON.stringify(res.body.message)).toContain('ACCOUNT_NOT_FOUND');
  });

  test('POST /auth/token answers 401 without a token', async () => {
    await http().post('/api/v1/auth/token').expect(401);
  });

  test('PATCH /me/locale updates the account locale and reflects it on sign-in', async () => {
    const a = await createAccount();
    await patchLocale(a.token, { locale: 'pt-BR' }).expect(204);
    const session = await http()
      .post('/api/v1/auth/sign-in')
      .send({ email: a.email, password: PASSWORD })
      .expect(200);
    expect(session.body.user.locale).toBe('pt-BR');
  });

  test('PATCH /me/locale rejects an unsupported locale with 400 INVALID_APP_LOCALE', async () => {
    const a = await createAccount();
    const res = await patchLocale(a.token, { locale: 'fr-FR' }).expect(400);
    expect(res.body.message).toEqual(['INVALID_APP_LOCALE']);
  });

  test('PATCH /me/locale answers 401 without a token', async () => {
    await http().patch('/api/v1/me/locale').send({ locale: 'es' }).expect(401);
  });

  test('every /me route answers 401 without a token', async () => {
    await http().get('/api/v1/me/profile').expect(401);
    await http().patch('/api/v1/me/profile').send({}).expect(401);
    await http().patch('/api/v1/me/locale').send({}).expect(401);
    await http().post('/api/v1/me/email-change').send({}).expect(401);
    await http().put('/api/v1/me/password').send({}).expect(401);
  });

  test('/me routes answer 401 ACCOUNT_NOT_FOUND for a soft-deleted account', async () => {
    const a = await createAccount();
    await prisma.client.user.update({
      where: { id: a.id },
      data: { deletedAt: new Date() },
    });
    const res = await getProfile(a.token).expect(401);
    expect(JSON.stringify(res.body.message)).toContain('ACCOUNT_NOT_FOUND');
  });

  test('Swagger lists the six routes', () => {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().build(),
    );
    const paths = Object.entries(document.paths).flatMap(([path, item]) =>
      ['get', 'post', 'put', 'patch']
        .filter((method) => method in item)
        .map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(paths).toEqual(
      expect.arrayContaining([
        'GET /api/v1/me/profile',
        'PATCH /api/v1/me/profile',
        'POST /api/v1/me/email-change',
        'PUT /api/v1/me/password',
        'POST /api/v1/auth/email-change/confirm',
        'POST /api/v1/auth/token',
      ]),
    );
  });
});
