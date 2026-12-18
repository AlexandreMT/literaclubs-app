import { randomUUID } from 'node:crypto';
import {
  ClubReading,
  ClubReadingMaterialKind,
  ClubReadingProps,
} from '@literaclubs/club';

const NOW = new Date('2026-12-01T12:00:00.000Z');

/** A valid reading of three stages (the second with chapters) and two materials; the tests override what they pin. */
export function makeReading(
  clubId: string,
  overrides: Partial<ClubReadingProps> = {},
): ClubReading {
  const stageIds = [randomUUID(), randomUUID(), randomUUID()];
  const addedBy = randomUUID();
  return ClubReading.create({
    id: randomUUID(),
    clubId,
    slug: `leitura-${randomUUID().slice(0, 8)}`,
    workId: randomUUID(),
    editionId: randomUUID(),
    totalPages: 300,
    startsOn: '2026-11-22',
    concludedAt: null,
    createdBy: addedBy,
    stages: [
      stage(stageIds[0], 1, 1, 100, null, null, '2026-11-29T22:00:00.000Z'),
      stage(stageIds[1], 2, 101, 200, 5, 8, '2026-12-06T22:00:00.000Z'),
      stage(stageIds[2], 3, 201, 300, null, null, '2026-12-13T22:00:00.000Z'),
    ],
    materials: [
      {
        id: randomUUID(),
        stageId: null,
        kind: ClubReadingMaterialKind.Link,
        title: 'Guia de leitura',
        description: 'Um guia',
        url: 'https://example.com/guia',
        mediaId: null,
        videoRole: null,
        addedBy,
        createdAt: new Date('2026-12-01T12:00:00.000Z'),
      },
      {
        id: randomUUID(),
        stageId: stageIds[1],
        kind: ClubReadingMaterialKind.File,
        title: 'Resumo',
        description: null,
        url: null,
        mediaId: randomUUID(),
        videoRole: null,
        addedBy,
        createdAt: new Date('2026-12-01T12:00:01.000Z'),
      },
    ],
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    ...overrides,
  });
}

function stage(
  id: string,
  position: number,
  pageFrom: number,
  pageTo: number,
  chapterFrom: number | null,
  chapterTo: number | null,
  discussionAt: string,
) {
  return {
    id,
    position,
    pageFrom,
    pageTo,
    chapterFrom,
    chapterTo,
    discussionAt: new Date(discussionAt),
    createdAt: NOW,
    updatedAt: NOW,
  };
}
