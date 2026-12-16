import type { EditionFormat, EditionSummaryDTO } from '@literaclubs/catalog';
import { Id, TimeZone, type ClubPermission, type ClubRole } from '@literaclubs/shared';
import {
  Club,
  ClubReading,
  ClubReadingMaterialKind,
  ClubStatus,
  ClubVisibility,
  Membership,
  MembershipStatus,
  type ClubReadingStageFields,
  type ScheduleOutcome,
} from '../../../../index';
import { aCompleteDraft, CREATED_AT, CREATOR_ID } from './club.fixture';

export const ZONE = 'America/Sao_Paulo';
export const READING_NOW = new Date('2026-11-01T12:00:00.000Z');
export const CLUB_SLUG = 'clube-do-livro';
export const OWNER_ID = CREATOR_ID;
export const MODERATOR_ID = '33333333-3333-4333-8333-333333333333';
export const MEMBER_ID = '44444444-4444-4444-8444-444444444444';
export const STRANGER_ID = '55555555-5555-4555-8555-555555555555';
export const WORK_ID = '66666666-6666-4666-8666-666666666666';
export const OTHER_WORK_ID = '77777777-7777-4777-8777-777777777777';
export const EDITION_ID = '88888888-8888-4888-8888-888888888888';
export const OTHER_EDITION_ID = '12121212-1212-4121-8121-121212121212';
export const WORK_TITLE = 'Memórias Póstumas de Brás Cubas';

/** The published club the readings belong to. */
export function aPublishedClub(overrides: Parameters<typeof aCompleteDraft>[0] = {}): Club {
  return aCompleteDraft({
    status: ClubStatus.PUBLISHED,
    memberCount: 1,
    publishedAt: CREATED_AT,
    ...overrides,
  });
}

export function aPrivateClub(): Club {
  return aPublishedClub({ visibility: ClubVisibility.PRIVATE });
}

export function aMembership(
  club: Club,
  accountId: string,
  role: ClubRole,
  options: { status?: MembershipStatus; permissions?: ClubPermission[] } = {},
): Membership {
  return Membership.create({
    id: Id.createUUID(),
    clubId: club.id,
    accountId,
    role,
    status: options.status ?? MembershipStatus.Active,
    permissions: options.permissions ?? [],
    periods: [{ id: Id.createUUID(), joinedAt: CREATED_AT, leftAt: null, exitReason: null }],
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  });
}

export function at(date: string, time: string): Date {
  return TimeZone.create(ZONE).instantOf(date, time).instance;
}

export function stageFields(overrides: Partial<ClubReadingStageFields> = {}): ClubReadingStageFields {
  return { pageFrom: 1, pageTo: 148, discussionDate: '2026-12-20', discussionTime: '19:30', ...overrides };
}

export function anEdition(
  overrides: { editionId?: string; workId?: string; pageCount?: number; isDefault?: boolean } = {},
): EditionSummaryDTO {
  return {
    editionId: overrides.editionId ?? EDITION_ID,
    workId: overrides.workId ?? WORK_ID,
    title: WORK_TITLE,
    format: 'physical' as EditionFormat,
    unreviewed: false,
    isDefault: overrides.isDefault ?? true,
    ...(overrides.pageCount !== undefined ? { pageCount: overrides.pageCount } : {}),
  };
}

function okReading(outcome: { isFailure: boolean; errors?: string[]; instance: ScheduleOutcome }): ClubReading {
  if (outcome.isFailure || outcome.instance.kind !== 'ok') {
    throw new Error(`fixture reading not built: ${JSON.stringify(outcome.errors ?? outcome.instance)}`);
  }
  return outcome.instance.reading;
}

/** A reading of `club` starting 2026-11-22 with stages discussed on 2026-12-20, 2027-01-03 (and 2027-01-17). */
export function aReading(
  club: Club,
  options: { slug?: string; stages?: 1 | 2 | 3; createdAt?: Date } = {},
): ClubReading {
  const createdAt = options.createdAt ?? new Date('2026-10-01T12:00:00.000Z');
  let reading = okReading(
    ClubReading.start({
      clubId: club.id,
      slug: options.slug ?? 'memorias-postumas-de-bras-cubas',
      workId: WORK_ID,
      editionId: EDITION_ID,
      totalPages: 368,
      startsOn: '2026-11-22',
      firstStage: {
        pageFrom: 1,
        pageTo: 148,
        chapterFrom: null,
        chapterTo: null,
        discussionAt: at('2026-12-20', '19:30'),
      },
      createdBy: OWNER_ID,
      timeZone: ZONE,
      now: createdAt,
    }),
  );
  const extra = [
    { pageFrom: 149, pageTo: 250, discussionAt: at('2027-01-03', '19:30') },
    { pageFrom: 251, pageTo: 368, discussionAt: at('2027-01-17', '19:30') },
  ].slice(0, (options.stages ?? 1) - 1);
  for (const stage of extra) {
    reading = okReading(reading.addStage({ ...stage, chapterFrom: null, chapterTo: null }, ZONE, createdAt));
  }
  return reading;
}

/** Adds a file material (`mediaId`) to the stage at `stageIndex`, or to the whole reading when `null`. */
export function withFile(reading: ClubReading, mediaId: string, stageIndex: number | null): ClubReading {
  const stageId = stageIndex === null ? null : (reading.stages[stageIndex]?.id ?? null);
  const added = reading.addMaterial(
    {
      stageId,
      kind: ClubReadingMaterialKind.File,
      title: `Arquivo ${mediaId.slice(0, 4)}`,
      mediaId,
      addedBy: OWNER_ID,
    },
    reading.updatedAt,
  );
  if (added.isFailure) {
    throw new Error(`fixture material not added: ${JSON.stringify(added.errors)}`);
  }
  return added.instance.reading;
}

/** A reading of `club` starting on `startsOn` with one stage per discussion day (19:30 club time), 20 pages each. */
export function aReadingOn(
  club: Club,
  options: { slug: string; startsOn: string; discussions: string[]; workId?: string; editionId?: string | null },
): ClubReading {
  const createdAt = new Date('2026-10-01T12:00:00.000Z');
  const stage = (index: number) => ({
    pageFrom: index * 20 + 1,
    pageTo: index * 20 + 20,
    chapterFrom: null,
    chapterTo: null,
    discussionAt: at(options.discussions[index]!, '19:30'),
  });
  let reading = okReading(
    ClubReading.start({
      clubId: club.id,
      slug: options.slug,
      workId: options.workId ?? WORK_ID,
      editionId: options.editionId === undefined ? EDITION_ID : options.editionId,
      totalPages: 368,
      startsOn: options.startsOn,
      firstStage: stage(0),
      createdBy: OWNER_ID,
      timeZone: ZONE,
      now: createdAt,
    }),
  );
  for (let index = 1; index < options.discussions.length; index += 1) {
    reading = okReading(reading.addStage(stage(index), ZONE, createdAt));
  }
  return reading;
}
