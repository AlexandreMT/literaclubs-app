import {
  AccessModel,
  AgeRange,
  Club,
  ClubFormat,
  ClubStatus,
  ClubStep,
  ClubType,
  ClubVisibility,
  JoinPolicy,
  MeetingCadence,
  type ClubProps,
} from '../../../../index';

export const CREATOR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const OTHER_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const COVER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export const GENRE_A = '11111111-1111-4111-8111-111111111111';
export const GENRE_B = '22222222-2222-4222-8222-222222222222';
export const CREATED_AT = new Date('2026-12-14T10:00:00.000Z');
export const NOW = new Date('2026-12-14T12:00:00.000Z');

/** A draft with every field filled in, ready to publish. */
export function aCompleteDraft(overrides: Partial<ClubProps> = {}): Club {
  return Club.create({
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    slug: 'clube-do-livro',
    slugCustomized: false,
    name: 'Clube do Livro',
    description: 'Lemos um livro por mês.',
    coverMediaId: null,
    introVideoUrl: null,
    clubType: ClubType.GENERAL,
    genreIds: [],
    primaryLanguage: 'pt',
    countryCode: 'BR',
    city: 'Belo Horizonte - MG',
    audience: null,
    ageRange: AgeRange.ALL,
    format: ClubFormat.ONLINE,
    meetingCadence: MeetingCadence.MONTHLY,
    timeZone: 'America/Sao_Paulo',
    visibility: ClubVisibility.PUBLIC,
    joinPolicy: JoinPolicy.OPEN,
    memberLimit: null,
    rules: 'Respeito acima de tudo.',
    accessModel: AccessModel.FREE,
    memberCount: 0,
    status: ClubStatus.DRAFT,
    furthestStep: ClubStep.REVIEW,
    creatorId: CREATOR_ID,
    publishedAt: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  });
}

/** Another person's published club holding `slug`. */
export function aPublishedClubWithSlug(slug: string, id = 'ffffffff-ffff-4fff-8fff-ffffffffffff'): Club {
  return aCompleteDraft({
    id,
    slug,
    creatorId: OTHER_USER_ID,
    status: ClubStatus.PUBLISHED,
    memberCount: 1,
    publishedAt: CREATED_AT,
  });
}
