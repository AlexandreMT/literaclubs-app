import { Id } from '@literaclubs/shared';
import { Club, ClubErrors, ClubStatus, ClubStep, ClubStepChanges } from '../../../../index';

const NOW = new Date('2026-12-14T12:00:00.000Z');
const LATER = new Date('2026-12-14T13:00:00.000Z');
const CREATOR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function aDraft(slug: string | null = null): Club {
  return Club.startDraft({ creatorId: CREATOR, name: 'Clube do Livro', slug, now: NOW }).instance;
}

function genreIds(count: number): string[] {
  return Array.from({ length: count }, () => Id.createUUID());
}

function save(club: Club, changes: ClubStepChanges, advance = false) {
  return club.saveStep(changes, advance, LATER);
}

function completeDraft(): Club {
  let club = aDraft('clube-do-livro');
  const steps: ClubStepChanges[] = [
    { step: 'identity', description: 'Lemos um livro por mês.' },
    { step: 'audience', clubType: 'general', primaryLanguage: 'pt', countryCode: 'br' },
    { step: 'meetings', format: 'online', meetingCadence: 'monthly', timeZone: 'America/Sao_Paulo' },
    { step: 'access', visibility: 'public', joinPolicy: 'open', rules: 'Respeito acima de tudo.' },
  ];
  for (const changes of steps) {
    const result = save(club, changes);
    expect(result.errors).toBeUndefined();
    club = result.instance;
  }
  return club;
}

describe('Club.startDraft', () => {
  test('sets the draft defaults', () => {
    const club = aDraft();
    expect(club.props).toMatchObject({
      creatorId: CREATOR,
      name: 'Clube do Livro',
      slug: null,
      slugCustomized: false,
      status: ClubStatus.DRAFT,
      furthestStep: ClubStep.IDENTITY,
      accessModel: 'free',
      ageRange: 'all',
      memberCount: 0,
      publishedAt: null,
      genreIds: [],
      coverMediaId: null,
      introVideoUrl: null,
    });
    expect(club.isCreatedBy(CREATOR)).toBe(true);
    expect(club.isCreatedBy(Id.createUUID())).toBe(false);
  });

  test('an invalid name or slug fails', () => {
    expect(Club.startDraft({ creatorId: CREATOR, name: '  ', slug: null, now: NOW }).errors).toEqual([
      ClubErrors.CLUB_NAME_TOO_SHORT,
    ]);
    expect(Club.startDraft({ creatorId: CREATOR, name: 'a'.repeat(61), slug: null, now: NOW }).errors).toEqual([
      ClubErrors.CLUB_NAME_TOO_LONG,
    ]);
    expect(Club.startDraft({ creatorId: CREATOR, name: 'Ok', slug: 'A B', now: NOW }).errors).toEqual([
      ClubErrors.CLUB_SLUG_INVALID,
    ]);
  });
});

describe('Club.saveStep', () => {
  test('rejects more than five genres', () => {
    const result = save(aDraft(), { step: 'audience', genreIds: genreIds(6) });
    expect(result.errors).toEqual([ClubErrors.CLUB_GENRE_LIMIT]);
  });

  test('rejects a duplicated genre', () => {
    const [first, second] = genreIds(2) as [string, string];
    const result = save(aDraft(), { step: 'audience', genreIds: [first, second, first] });
    expect(result.errors).toEqual([ClubErrors.CLUB_GENRE_DUPLICATE]);
  });

  test('keeps genres in the given order', () => {
    const ids = genreIds(3);
    const result = save(aDraft(), { step: 'audience', genreIds: ids });
    expect(result.instance.props.genreIds).toEqual(ids);
  });

  test.each([1, 10001, 2.5])('rejects member limit %p', (memberLimit) => {
    const result = save(aDraft(), { step: 'access', memberLimit });
    expect(result.errors).toEqual([ClubErrors.CLUB_MEMBER_LIMIT_INVALID]);
  });

  test('accepts the member limit bounds and clears it with null', () => {
    const club = save(aDraft(), { step: 'access', memberLimit: 2 }).instance;
    expect(club.props.memberLimit).toBe(2);
    expect(save(club, { step: 'access', memberLimit: 10000 }).instance.props.memberLimit).toBe(10000);
    expect(save(club, { step: 'access', memberLimit: null }).instance.props.memberLimit).toBeNull();
  });

  test('rejects an unknown club type', () => {
    const result = save(aDraft(), { step: 'audience', clubType: 'book' });
    expect(result.errors).toEqual([ClubErrors.CLUB_TYPE_INVALID]);
  });

  test('rejects unknown enum values with their own codes', () => {
    expect(save(aDraft(), { step: 'audience', ageRange: 'kids' }).errors).toEqual([ClubErrors.CLUB_AGE_RANGE_INVALID]);
    expect(save(aDraft(), { step: 'meetings', format: 'x' }).errors).toEqual([ClubErrors.CLUB_FORMAT_INVALID]);
    expect(save(aDraft(), { step: 'meetings', meetingCadence: 'daily' }).errors).toEqual([
      ClubErrors.CLUB_MEETING_CADENCE_INVALID,
    ]);
    expect(save(aDraft(), { step: 'access', visibility: 'secret' }).errors).toEqual([
      ClubErrors.CLUB_VISIBILITY_INVALID,
    ]);
    expect(save(aDraft(), { step: 'access', joinPolicy: 'x' }).errors).toEqual([ClubErrors.CLUB_JOIN_POLICY_INVALID]);
  });

  test('enforces the text lengths', () => {
    expect(save(aDraft(), { step: 'identity', description: 'a'.repeat(601) }).errors).toEqual([
      ClubErrors.CLUB_DESCRIPTION_TOO_LONG,
    ]);
    expect(save(aDraft(), { step: 'audience', city: 'a'.repeat(81) }).errors).toEqual([ClubErrors.CLUB_CITY_TOO_LONG]);
    expect(save(aDraft(), { step: 'audience', audience: 'a'.repeat(201) }).errors).toEqual([
      ClubErrors.CLUB_AUDIENCE_TOO_LONG,
    ]);
    expect(save(aDraft(), { step: 'access', rules: 'a'.repeat(1001) }).errors).toEqual([
      ClubErrors.CLUB_RULES_TOO_LONG,
    ]);
    expect(save(aDraft(), { step: 'identity', name: '   ' }).errors).toEqual([ClubErrors.CLUB_NAME_TOO_SHORT]);
  });

  test('stores the name trimmed', () => {
    expect(save(aDraft(), { step: 'identity', name: '  Outro ' }).instance.props.name).toBe('Outro');
  });

  test('validates, normalizes and clears introVideoUrl in the identity step', () => {
    const withVideo = save(aDraft(), {
      step: 'identity',
      introVideoUrl: 'https://youtu.be/dQw4w9WgXcQ?si=test',
    }).instance;
    expect(withVideo.props.introVideoUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');

    expect(save(withVideo, { step: 'identity', introVideoUrl: undefined }).instance.props.introVideoUrl).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(save(withVideo, { step: 'identity', introVideoUrl: '' }).instance.props.introVideoUrl).toBeNull();
    expect(save(withVideo, { step: 'identity', introVideoUrl: '   ' }).instance.props.introVideoUrl).toBeNull();
    expect(save(withVideo, { step: 'identity', introVideoUrl: null }).instance.props.introVideoUrl).toBeNull();

    expect(save(aDraft(), { step: 'identity', introVideoUrl: 'not-a-url' }).errors).toEqual(['INVALID_URL']);
    expect(save(aDraft(), { step: 'identity', introVideoUrl: 'https://example.com/video' }).errors).toEqual([
      'VIDEO_PROVIDER_UNSUPPORTED',
    ]);
  });

  test('an empty or blank optional text is stored as null', () => {
    const withCity = save(aDraft(), { step: 'audience', city: 'Recife' }).instance;
    expect(withCity.props.city).toBe('Recife');
    expect(save(withCity, { step: 'audience', city: '' }).instance.props.city).toBeNull();
    expect(save(withCity, { step: 'audience', city: '   ' }).instance.props.city).toBeNull();
    expect(save(withCity, { step: 'audience', city: null }).instance.props.city).toBeNull();
    expect(save(withCity, { step: 'audience', city: undefined }).instance.props.city).toBe('Recife');
  });

  test('validates and normalizes language, country and time zone', () => {
    const club = save(aDraft(), {
      step: 'audience',
      primaryLanguage: ' PT ',
      countryCode: 'br',
    }).instance;
    expect(club.props.primaryLanguage).toBe('pt');
    expect(club.props.countryCode).toBe('BR');
    expect(save(aDraft(), { step: 'audience', primaryLanguage: 'zz' }).isFailure).toBe(true);
    expect(save(aDraft(), { step: 'audience', countryCode: 'ZZ' }).isFailure).toBe(true);
    expect(save(aDraft(), { step: 'meetings', timeZone: 'Mars/Base' }).isFailure).toBe(true);
  });

  test('advance false keeps the furthest step; true moves it forward', () => {
    const draft = aDraft();
    expect(save(draft, { step: 'identity', name: 'Outro' }, false).instance.props.furthestStep).toBe(ClubStep.IDENTITY);
    expect(save(draft, { step: 'identity', name: 'Outro' }, true).instance.props.furthestStep).toBe(ClubStep.AUDIENCE);
  });

  test('advancing from an earlier step never moves the furthest step back', () => {
    const atMeetings = save(aDraft(), { step: 'audience' }, true).instance;
    const atAccess = save(atMeetings, { step: 'meetings' }, true).instance;
    expect(atAccess.props.furthestStep).toBe(ClubStep.ACCESS);
    const resaved = save(atAccess, { step: 'identity', name: 'Novo nome' }, true).instance;
    expect(resaved.props.furthestStep).toBe(ClubStep.ACCESS);
  });

  test('the review step advances to review and stays there', () => {
    const club = save(aDraft(), { step: 'review' }, true).instance;
    expect(club.props.furthestStep).toBe(ClubStep.REVIEW);
    expect(save(club, { step: 'review' }, true).instance.props.furthestStep).toBe(ClubStep.REVIEW);
  });

  test('refreshes updatedAt and does not touch the original', () => {
    const draft = aDraft();
    const saved = save(draft, { step: 'identity', name: 'Outro' }).instance;
    expect(saved.updatedAt).toEqual(LATER);
    expect(draft.props.name).toBe('Clube do Livro');
  });

  test('fails CLUB_NOT_DRAFT on a published club', () => {
    const published = completeDraft().publish(LATER).instance;
    expect(save(published, { step: 'identity', name: 'Outro' }).errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
  });
});

describe('Club.assignSlug and changeCover', () => {
  test('assignSlug sets the slug and whether it was customized', () => {
    const club = aDraft().assignSlug('meu-clube', true, LATER).instance;
    expect(club.props.slug).toBe('meu-clube');
    expect(club.props.slugCustomized).toBe(true);
    expect(aDraft().assignSlug('A B', false, LATER).errors).toEqual([ClubErrors.CLUB_SLUG_INVALID]);
  });

  test('changeCover sets and clears the cover', () => {
    const mediaId = Id.createUUID();
    const club = aDraft().changeCover(mediaId, LATER).instance;
    expect(club.props.coverMediaId).toBe(mediaId);
    expect(club.changeCover(null, LATER).instance.props.coverMediaId).toBeNull();
  });
});

describe('Club.missingRequiredFields', () => {
  test('a fresh draft misses everything but the name', () => {
    expect(aDraft().missingRequiredFields()).toEqual([
      'slug',
      'description',
      'clubType',
      'primaryLanguage',
      'countryCode',
      'format',
      'meetingCadence',
      'timeZone',
      'visibility',
      'joinPolicy',
      'rules',
    ]);
  });

  test('a draft started with a slug does not miss it', () => {
    expect(aDraft('clube-do-livro').missingRequiredFields()).not.toContain('slug');
  });

  test('a complete draft misses nothing', () => {
    expect(completeDraft().missingRequiredFields()).toEqual([]);
  });
});

describe('Club.publish', () => {
  test('publishes a complete draft', () => {
    const published = completeDraft().publish(LATER).instance;
    expect(published.props).toMatchObject({
      status: ClubStatus.PUBLISHED,
      publishedAt: LATER,
      memberCount: 1,
      furthestStep: ClubStep.REVIEW,
    });
    expect(published.props.introVideoUrl).toBeNull();
  });

  test('an incomplete draft fails CLUB_INCOMPLETE', () => {
    expect(aDraft().publish(LATER).errors).toEqual([ClubErrors.CLUB_INCOMPLETE]);
  });

  test('a published club fails CLUB_NOT_DRAFT, before the completeness check', () => {
    const published = completeDraft().publish(LATER).instance;
    expect(published.publish(LATER).errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
  });
});

describe('Club.discard and published guards', () => {
  test('discarding a draft sets deletedAt', () => {
    expect(aDraft().discard(LATER).instance.deletedAt).toEqual(LATER);
  });

  test('a published club cannot be discarded or have its cover changed', () => {
    const published = completeDraft().publish(LATER).instance;
    expect(published.discard(LATER).errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
    expect(published.changeCover(Id.createUUID(), LATER).errors).toEqual([ClubErrors.CLUB_NOT_DRAFT]);
  });
});
