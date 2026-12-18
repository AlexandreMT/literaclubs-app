import { randomUUID } from 'node:crypto';
import {
  AccessModel,
  AgeRange,
  Club,
  ClubProps,
  ClubStatus,
  ClubStep,
} from '@literaclubs/club';

const NOW = new Date('2026-12-01T12:00:00.000Z');

/** A valid draft club with a random id, creator and slug; the tests override what they pin. */
export function makeClub(overrides: Partial<ClubProps> = {}): Club {
  return Club.create({
    id: randomUUID(),
    slug: `club-${randomUUID().slice(0, 8)}`,
    slugCustomized: false,
    name: 'Clube do Livro',
    description: null,
    coverMediaId: null,
    introVideoUrl: null,
    clubType: null,
    genreIds: [],
    primaryLanguage: null,
    countryCode: null,
    city: null,
    audience: null,
    ageRange: AgeRange.ALL,
    format: null,
    meetingCadence: null,
    timeZone: null,
    visibility: null,
    joinPolicy: null,
    memberLimit: null,
    rules: null,
    accessModel: AccessModel.FREE,
    memberCount: 0,
    status: ClubStatus.DRAFT,
    furthestStep: ClubStep.IDENTITY,
    creatorId: randomUUID(),
    publishedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}
