import {
  ClubReadingStageStatus,
  ClubReadingState,
  type ClubReadingMaterialViewDTO,
  type ClubReadingStageViewDTO,
  type ClubReadingSummaryDTO,
  type ClubReadingViewDTO,
  type CurrentClubReadingsDTO,
} from '@literaclubs/club';
import type { VideoProvider } from '@literaclubs/shared';

/** The PDF of stage 2 in `b-membro.html`: 1,2 MB, added by Lúcia Ramos. */
export function fileMaterial(overrides: Partial<ClubReadingMaterialViewDTO> = {}): ClubReadingMaterialViewDTO {
  return {
    id: 'material-timeline',
    kind: 'file',
    title: 'Linha do tempo do Segundo Reinado',
    description: null,
    url: null,
    file: { mimeType: 'application/pdf', byteSize: 1_258_291 },
    videoRole: null,
    video: null,
    addedBy: { id: 'account-lucia', name: 'Lúcia Ramos' },
    availableOn: null,
    createdAt: '2026-12-07T12:00:00.000Z',
    ...overrides,
  };
}

/** The podcast of "Da leitura toda": a link with a description. */
export function linkMaterial(overrides: Partial<ClubReadingMaterialViewDTO> = {}): ClubReadingMaterialViewDTO {
  return {
    id: 'material-podcast',
    kind: 'link',
    title: 'Machado e o defunto autor',
    description: 'Podcast, 32 min · sem spoiler',
    url: 'https://example.com/podcast',
    file: null,
    videoRole: null,
    video: null,
    addedBy: { id: 'account-lucia', name: 'Lúcia Ramos' },
    availableOn: null,
    createdAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

/** An embedded live video material of "Da leitura toda". */
export function videoMaterial(overrides: Partial<ClubReadingMaterialViewDTO> = {}): ClubReadingMaterialViewDTO {
  return {
    id: 'material-live',
    kind: 'video',
    title: 'Live de discussão',
    description: 'Encontro com a mediadora',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    file: null,
    videoRole: 'live',
    video: {
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      provider: 'youtube' as VideoProvider,
      videoId: 'dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
      watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    },
    addedBy: { id: 'account-lucia', name: 'Lúcia Ramos' },
    availableOn: null,
    createdAt: '2026-12-08T12:00:00.000Z',
    ...overrides,
  };
}

function stage(
  overrides: Partial<ClubReadingStageViewDTO> & Pick<ClubReadingStageViewDTO, 'position'>,
): ClubReadingStageViewDTO {
  return {
    id: `stage-${overrides.position}`,
    pageFrom: 1,
    pageTo: 72,
    chapterFrom: null,
    chapterTo: null,
    discussionAt: '2026-12-06T22:00:00.000Z',
    discussionLocal: { date: '2026-12-06', time: '19:00' },
    startsOn: '2026-11-22',
    commentsOpenOn: '2026-11-22',
    status: ClubReadingStageStatus.Discussed,
    materialCount: 0,
    materials: [],
    ...overrides,
  };
}

/** The four stages of `b-membro.html` on 16 December 2026, as an active member sees them. */
function memberStages(): ClubReadingStageViewDTO[] {
  return [
    stage({
      position: 1,
      chapterFrom: 1,
      chapterTo: 40,
      materialCount: 2,
      materials: [
        fileMaterial({ id: 'material-glossary', title: 'Glossário do Rio imperial' }),
        linkMaterial({ id: 'material-intro', title: 'Introdução ao defunto autor', description: null }),
      ],
    }),
    stage({
      position: 2,
      pageFrom: 73,
      pageTo: 148,
      chapterFrom: 41,
      chapterTo: 80,
      discussionAt: '2026-12-20T22:00:00.000Z',
      discussionLocal: { date: '2026-12-20', time: '19:00' },
      startsOn: '2026-12-07',
      commentsOpenOn: '2026-12-07',
      status: ClubReadingStageStatus.Current,
      materialCount: 1,
      materials: [fileMaterial()],
    }),
    stage({
      position: 3,
      pageFrom: 149,
      pageTo: 220,
      chapterFrom: 81,
      chapterTo: 120,
      discussionAt: '2027-01-03T22:00:00.000Z',
      discussionLocal: { date: '2027-01-03', time: '19:00' },
      startsOn: '2026-12-21',
      commentsOpenOn: '2026-12-21',
      status: ClubReadingStageStatus.Upcoming,
    }),
    stage({
      position: 4,
      pageFrom: 221,
      pageTo: 288,
      chapterFrom: 121,
      chapterTo: 160,
      discussionAt: '2027-01-17T22:00:00.000Z',
      discussionLocal: { date: '2027-01-17', time: '19:00' },
      startsOn: '2027-01-04',
      commentsOpenOn: '2027-01-04',
      status: ClubReadingStageStatus.Upcoming,
    }),
  ];
}

/** The `updatedAt` of the mocked reading: what its edits send back as `expectedUpdatedAt`. */
export const READING_VERSION = '2026-12-16T14:03:21.512Z';

/** "Memórias Póstumas de Brás Cubas" in stage 2 of 4, seen by an active member. */
export function memberReadingView(overrides: Partial<ClubReadingViewDTO> = {}): ClubReadingViewDTO {
  return {
    id: 'reading-1',
    slug: 'memorias-postumas',
    clubSlug: 'classicos-de-domingo',
    state: ClubReadingState.InProgress,
    book: {
      workId: 'work-bras-cubas',
      editionId: null,
      title: 'Memórias Póstumas de Brás Cubas',
      authors: ['Machado de Assis'],
      coverUrl: null,
      totalPages: 288,
    },
    startsOn: '2026-11-22',
    endsOn: '2027-01-17',
    concludedAt: null,
    timeZone: 'America/Sao_Paulo',
    meetingCadence: 'biweekly',
    currentStagePosition: 2,
    nextDiscussionAt: '2026-12-20T22:00:00.000Z',
    stages: memberStages(),
    wholeReadingMaterials: [linkMaterial()],
    canManage: false,
    canChangeBook: false,
    canRemove: false,
    updatedAt: READING_VERSION,
    ...overrides,
  };
}

/** The same reading seen by someone outside a public club: no materials anywhere. */
export function nonMemberReadingView(): ClubReadingViewDTO {
  return memberReadingView({
    stages: memberStages().map((each) => ({ ...each, materialCount: 0, materials: null })),
    wholeReadingMaterials: null,
  });
}

/** The same reading seen by a manager: stage 3 already holds a material, marked with the day it opens. */
export function managerReadingView(): ClubReadingViewDTO {
  return memberReadingView({
    canManage: true,
    stages: memberStages().map((each) =>
      each.position === 3
        ? {
            ...each,
            materialCount: 1,
            materials: [fileMaterial({ id: 'material-map', title: 'Mapa do Rio em 1840', availableOn: '2026-12-21' })],
          }
        : each,
    ),
  });
}

/** The reading after its conclusion: every stage discussed, no current stage, every material open. */
export function concludedReadingView(): ClubReadingViewDTO {
  return memberReadingView({
    state: ClubReadingState.Concluded,
    concludedAt: '2027-01-18T15:00:00.000Z',
    currentStagePosition: null,
    nextDiscussionAt: null,
    stages: memberStages().map((each) => ({
      ...each,
      status: ClubReadingStageStatus.Discussed,
      materialCount: each.position === 3 ? 1 : each.materialCount,
      materials:
        each.position === 3 ? [fileMaterial({ id: 'material-map', title: 'Mapa do Rio em 1840' })] : each.materials,
    })),
  });
}

/** A reading whose only stage has pages and no chapters ("Páginas 1 a 148"). */
export function pagesOnlyReadingView(): ClubReadingViewDTO {
  return memberReadingView({
    endsOn: '2026-12-20',
    currentStagePosition: 1,
    stages: [
      stage({
        position: 1,
        pageFrom: 1,
        pageTo: 148,
        discussionAt: '2026-12-20T22:00:00.000Z',
        discussionLocal: { date: '2026-12-20', time: '19:00' },
        startsOn: '2026-11-22',
        status: ClubReadingStageStatus.Current,
      }),
    ],
  });
}

/** A reading in stage 2 of 4, discussed next on 20 December. */
export function inProgressSummary(overrides: Partial<ClubReadingSummaryDTO> = {}): ClubReadingSummaryDTO {
  return {
    slug: 'memorias-postumas',
    state: ClubReadingState.InProgress,
    book: memberReadingView().book,
    stageCount: 4,
    currentStage: { position: 2, pageFrom: 73, pageTo: 148, chapterFrom: 41, chapterTo: 80 },
    nextDiscussionAt: '2026-12-20T22:00:00.000Z',
    startsOn: '2026-11-22',
    ...overrides,
  };
}

/** A reading that starts on 4 January. */
export function scheduledSummary(): ClubReadingSummaryDTO {
  return inProgressSummary({
    slug: 'ursula',
    state: ClubReadingState.Scheduled,
    book: {
      workId: 'work-ursula',
      editionId: null,
      title: 'Úrsula',
      authors: ['Maria Firmina dos Reis'],
      coverUrl: null,
      totalPages: 199,
    },
    stageCount: 3,
    currentStage: { position: 1, pageFrom: 1, pageTo: 96, chapterFrom: null, chapterTo: null },
    nextDiscussionAt: '2027-01-18T22:00:00.000Z',
    startsOn: '2027-01-04',
  });
}

export function currentReadings(overrides: Partial<CurrentClubReadingsDTO> = {}): CurrentClubReadingsDTO {
  return { canManage: false, readings: [inProgressSummary(), scheduledSummary()], ...overrides };
}
