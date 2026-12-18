import type { ClubViewDTO } from '@literaclubs/club';

/** A draft as the API shows it, at the identity step unless `overrides` say otherwise. */
export function draftView(overrides: Partial<ClubViewDTO> = {}): ClubViewDTO {
  return {
    id: 'club-1',
    slug: 'sertoes-e-veredas',
    slugCustomized: false,
    name: 'Sertões e Veredas',
    description: null,
    clubType: null,
    primaryLanguage: null,
    countryCode: null,
    city: null,
    audience: null,
    ageRange: 'all',
    format: null,
    meetingCadence: null,
    timeZone: null,
    visibility: null,
    joinPolicy: null,
    memberLimit: null,
    rules: null,
    accessModel: 'free',
    memberCount: 0,
    status: 'draft',
    furthestStep: 'identity',
    publishedAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-04T15:00:00.000Z',
    genres: [],
    coverUrl: null,
    introVideoUrl: null,
    introVideo: null,
    ...overrides,
  };
}

/** A draft with every step filled, waiting at the review. */
export function completeDraftView(overrides: Partial<ClubViewDTO> = {}): ClubViewDTO {
  return draftView({
    description: 'Um romance brasileiro por mês, lido devagar e conversado com calma.',
    clubType: 'thematic',
    genres: [
      { id: 'genre-1', name: 'Literatura brasileira' },
      { id: 'genre-2', name: 'Romance' },
    ],
    primaryLanguage: 'pt',
    countryCode: 'BR',
    city: 'Belo Horizonte',
    audience: 'Quem gosta de clássicos brasileiros',
    format: 'hybrid',
    meetingCadence: 'monthly',
    timeZone: 'America/Sao_Paulo',
    visibility: 'public',
    joinPolicy: 'approval',
    memberLimit: 40,
    rules: 'Leia o livro antes do encontro.\nRespeite quem pensa diferente.\nAvise se faltar.',
    furthestStep: 'review',
    ...overrides,
  });
}
