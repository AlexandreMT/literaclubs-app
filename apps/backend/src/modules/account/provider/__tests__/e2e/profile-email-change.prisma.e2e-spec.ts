import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  EmailChange,
  EmailChangeErrors,
  Profile,
  UserErrors,
} from '@literaclubs/account';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { EmailChangePrisma } from '../../email-change.prisma';
import { MyProfilePrisma } from '../../my-profile.prisma';
import { ProfilePrisma } from '../../profile.prisma';
import { UserPrisma } from '../../user.prisma';

// Needs Postgres running. Seeds users with unique e-mails and deletes only those.
describe('Profile, e-mail change and my-profile adapters (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let profiles: ProfilePrisma;
  let users: UserPrisma;
  let changes: EmailChangePrisma;
  let myProfile: MyProfilePrisma;
  const run = Date.now();
  const ids: string[] = [];

  const email = (label: string) => `e2e.${run}.pec.${label}@exemplo.com`;

  const seed = async (label: string): Promise<string> => {
    const id = randomUUID();
    ids.push(id);
    await prisma.client.user.create({
      data: {
        id,
        email: email(label),
        profile: { create: { name: 'Helena Duarte' } },
      },
    });
    return id;
  };

  const newChange = (
    userId: string,
    hash: string,
    now: Date,
    to = email('new'),
  ) =>
    EmailChange.start({
      id: randomUUID(),
      userId,
      newEmail: to,
      tokenHash: hash,
      now,
    }).instance;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [
        ProfilePrisma,
        UserPrisma,
        EmailChangePrisma,
        MyProfilePrisma,
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    profiles = moduleRef.get(ProfilePrisma);
    users = moduleRef.get(UserPrisma);
    changes = moduleRef.get(EmailChangePrisma);
    myProfile = moduleRef.get(MyProfilePrisma);
  });

  afterAll(async () => {
    await prisma.client.user.deleteMany({ where: { id: { in: ids } } });
    await moduleRef.close();
  });

  test('profile update round-trips bio, country, city and languages, and clears them with undefined', async () => {
    const id = await seed('profile');
    const full = Profile.create({
      id,
      name: 'Helena Dias',
      bio: 'Leio de manhã',
      countryCode: 'BR',
      city: 'Belo Horizonte',
      languages: ['pt', 'es'],
    });
    expect((await profiles.update(full)).isOk).toBe(true);
    const read = (await profiles.findById(id)).instance!;
    expect(read.name).toBe('Helena Dias');
    expect(read.bio).toBe('Leio de manhã');
    expect(read.countryCode).toBe('BR');
    expect(read.city).toBe('Belo Horizonte');
    expect(read.languages).toEqual(['pt', 'es']);

    const cleared = Profile.create({ id, name: 'Helena Dias' });
    expect((await profiles.update(cleared)).isOk).toBe(true);
    const after = (await profiles.findById(id)).instance!;
    expect(after.bio).toBeUndefined();
    expect(after.countryCode).toBeUndefined();
    expect(after.city).toBeUndefined();
    expect(after.languages).toEqual([]);
  });

  test('profile findById answers null for a soft-deleted user', async () => {
    const id = await seed('deleted-profile');
    expect((await profiles.findById(id)).instance).not.toBeNull();
    await prisma.client.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    expect((await profiles.findById(id)).instance).toBeNull();
  });

  test('my-profile answers the fields and the latest password date in ISO UTC; null for a soft-deleted user', async () => {
    const id = await seed('mine');
    await prisma.client.profile.update({
      where: { id },
      data: { bio: 'Oi', countryCode: 'BR', city: 'BH', languages: ['pt'] },
    });
    await prisma.client.password.create({
      data: {
        id: randomUUID(),
        userId: id,
        value: 'old',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    await prisma.client.password.create({
      data: {
        id: randomUUID(),
        userId: id,
        value: 'new',
        createdAt: new Date('2026-11-02T15:30:00.000Z'),
      },
    });
    expect((await myProfile.findById(id)).instance).toEqual({
      id,
      name: 'Helena Duarte',
      email: email('mine'),
      bio: 'Oi',
      countryCode: 'BR',
      city: 'BH',
      languages: ['pt'],
      passwordChangedAt: '2026-11-02T15:30:00.000Z',
    });

    await prisma.client.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    expect((await myProfile.findById(id)).instance).toBeNull();
    expect((await myProfile.findById(randomUUID())).instance).toBeNull();
    expect((await users.findById(id)).instance).toBeNull();
  });

  test('my-profile answers null for a user with no password row', async () => {
    const id = await seed('nopassword');
    expect((await myProfile.findById(id)).instance).toBeNull();
  });

  test('email-change create, findByTokenHash and expirePendingByUserId leave confirmed rows untouched', async () => {
    const id = await seed('change');
    const now = new Date('2026-12-05T10:00:00.000Z');
    const pending = newChange(id, `hash-${run}-pending`, now);
    const confirmed = newChange(id, `hash-${run}-confirmed`, now);
    expect((await changes.create(pending)).isOk).toBe(true);
    expect((await changes.create(confirmed)).isOk).toBe(true);
    expect((await changes.update(confirmed.confirm(now).instance)).isOk).toBe(
      true,
    );

    const found = (await changes.findByTokenHash(`hash-${run}-pending`))
      .instance!;
    expect(found.id).toBe(pending.id);
    expect(found.newEmail).toBe(email('new'));
    expect(found.confirmedAt).toBeUndefined();
    expect(found.expiresAt.toISOString()).toBe('2026-12-06T10:00:00.000Z');
    expect((await changes.findByTokenHash('missing')).instance).toBeNull();

    const later = new Date('2026-12-05T11:00:00.000Z');
    expect((await changes.expirePendingByUserId(id, later)).isOk).toBe(true);
    const pendingAfter = (await changes.findByTokenHash(`hash-${run}-pending`))
      .instance!;
    expect(pendingAfter.expiresAt.toISOString()).toBe(later.toISOString());
    expect(pendingAfter.isUsable(later)).toBe(false);
    const confirmedAfter = (
      await changes.findByTokenHash(`hash-${run}-confirmed`)
    ).instance!;
    expect(confirmedAfter.expiresAt.toISOString()).toBe(
      '2026-12-06T10:00:00.000Z',
    );
    expect(confirmedAfter.confirmedAt?.toISOString()).toBe(now.toISOString());
  });

  test('email-change confirm only once: a second update of the same row fails EMAIL_CHANGE_LINK_INVALID', async () => {
    const id = await seed('once');
    const now = new Date('2026-12-05T10:00:00.000Z');
    const change = newChange(id, `hash-${run}-once`, now);
    await changes.create(change);
    const confirmed = change.confirm(now).instance;
    expect((await changes.update(confirmed)).isOk).toBe(true);
    const second = await changes.update(confirmed);
    expect(second.isFailure).toBe(true);
    expect(second.errors).toContain(
      EmailChangeErrors.EMAIL_CHANGE_LINK_INVALID,
    );
  });

  test('user update to an e-mail in use fails EMAIL_ALREADY_IN_USE', async () => {
    const a = await seed('user-a');
    await seed('user-b');
    const user = (await users.findById(a)).instance!;
    const clash = await users.update(
      user.changeEmail(email('user-b')).instance,
    );
    expect(clash.isFailure).toBe(true);
    expect(clash.errors).toContain(UserErrors.EMAIL_ALREADY_IN_USE);

    const free = await users.update(
      user.changeEmail(email('user-free')).instance,
    );
    expect(free.isOk).toBe(true);
    expect((await users.findById(a)).instance!.email).toBe(email('user-free'));
  });
});
