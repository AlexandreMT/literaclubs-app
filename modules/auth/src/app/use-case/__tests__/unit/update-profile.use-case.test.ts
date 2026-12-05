import { Profile } from '../../../../profile';
import { UpdateProfile, UpdateProfileErrors, UpdateProfileInput } from '../../update-profile.use-case';
import { InMemoryProfileRepository } from '../mock/in-memory-profile.repository';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

function setup() {
  const profiles = new InMemoryProfileRepository();
  profiles.items.set(
    USER_ID,
    Profile.create({
      id: USER_ID,
      name: 'Ana Souza',
      bio: 'Leitora.',
      countryCode: 'PT',
      city: 'Porto',
      languages: ['pt'],
    }),
  );
  return { profiles, useCase: new UpdateProfile(profiles) };
}

describe('UpdateProfile', () => {
  test('the about section saves name and bio, leaving location untouched', async () => {
    const { profiles, useCase } = setup();
    const result = await useCase.execute({
      userId: USER_ID,
      section: 'about',
      name: 'Helena Duarte',
      bio: ' Nova bio ',
    });
    expect(result.isOk).toBe(true);
    const saved = profiles.items.get(USER_ID)!;
    expect([saved.name, saved.bio]).toEqual(['Helena Duarte', 'Nova bio']);
    expect([saved.countryCode, saved.city, saved.languages]).toEqual(['PT', 'Porto', ['pt']]);
  });

  test('the location section saves country, city and languages, leaving name and bio untouched', async () => {
    const { profiles, useCase } = setup();
    const result = await useCase.execute({
      userId: USER_ID,
      section: 'location',
      countryCode: 'br',
      city: 'Recife',
      languages: ['pt', 'en'],
    });
    expect(result.isOk).toBe(true);
    const saved = profiles.items.get(USER_ID)!;
    expect([saved.countryCode, saved.city, saved.languages]).toEqual(['BR', 'Recife', ['pt', 'en']]);
    expect([saved.name, saved.bio]).toEqual(['Ana Souza', 'Leitora.']);
  });

  test('empty strings clear optional fields', async () => {
    const { profiles, useCase } = setup();
    await useCase.execute({ userId: USER_ID, section: 'about', name: 'Ana Souza', bio: '' });
    await useCase.execute({ userId: USER_ID, section: 'location', countryCode: '', city: '  ', languages: [] });
    const saved = profiles.items.get(USER_ID)!;
    expect([saved.bio, saved.countryCode, saved.city, saved.languages]).toEqual([undefined, undefined, undefined, []]);
  });

  test('an invalid value is returned and nothing is saved', async () => {
    const { profiles, useCase } = setup();
    const result = await useCase.execute({ userId: USER_ID, section: 'about', name: 'Ana', bio: null });
    expect(result.errors).toContain('MUST_HAVE_FIRST_AND_LAST_NAME');
    expect(profiles.items.get(USER_ID)!.name).toBe('Ana Souza');
  });

  test('an unknown section fails INVALID_PROFILE_SECTION', async () => {
    const { useCase } = setup();
    const input = { userId: USER_ID, section: 'photo' } as unknown as UpdateProfileInput;
    expect((await useCase.execute(input)).errors).toEqual([UpdateProfileErrors.INVALID_PROFILE_SECTION]);
  });

  test('an unknown user fails ACCOUNT_NOT_FOUND', async () => {
    const { useCase } = setup();
    const result = await useCase.execute({
      userId: 'aaaaaaaa-9c1e-4b8a-a6f4-2e5d8c9b1a30',
      section: 'about',
      name: 'Ana Souza',
      bio: null,
    });
    expect(result.errors).toEqual([UpdateProfileErrors.ACCOUNT_NOT_FOUND]);
  });

  test('a repository failure is returned as is', async () => {
    const { profiles, useCase } = setup();
    profiles.failOnUpdate = 'DB_DOWN';
    const result = await useCase.execute({ userId: USER_ID, section: 'about', name: 'Ana Souza', bio: null });
    expect(result.errors).toEqual(['DB_DOWN']);
  });

  test('the about section without a bio keeps the current bio', async () => {
    const { profiles, useCase } = setup();
    const result = await useCase.execute({ userId: USER_ID, section: 'about', name: 'Helena Duarte' });
    expect(result.isOk).toBe(true);
    expect(profiles.items.get(USER_ID)!.bio).toBe('Leitora.');
  });

  test('the location section keeps every omitted field and clears null and an empty list', async () => {
    const { profiles, useCase } = setup();
    await useCase.execute({ userId: USER_ID, section: 'location', city: 'Lisboa' });
    const kept = profiles.items.get(USER_ID)!;
    expect([kept.countryCode, kept.city, kept.languages]).toEqual(['PT', 'Lisboa', ['pt']]);
    await useCase.execute({ userId: USER_ID, section: 'location', countryCode: null, languages: [] });
    const cleared = profiles.items.get(USER_ID)!;
    expect([cleared.countryCode, cleared.city, cleared.languages]).toEqual([undefined, 'Lisboa', []]);
  });

  test('the error map lists the value object codes the section can answer', () => {
    expect(Object.values(UpdateProfileErrors)).toEqual(
      expect.arrayContaining([
        'NAME_TOO_SHORT',
        'MUST_HAVE_FIRST_AND_LAST_NAME',
        'BIO_TOO_SHORT',
        'CITY_TOO_SHORT',
        'INVALID_COUNTRY_CODE',
        'INVALID_LANGUAGE_CODE',
        'TOO_MANY_LANGUAGES',
      ]),
    );
  });
});
