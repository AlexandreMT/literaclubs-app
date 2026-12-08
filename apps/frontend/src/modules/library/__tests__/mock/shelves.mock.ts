import type { DisplayedShelf, LibraryBookCardDTO, LibraryShelvesDTO } from '@literaclubs/library';

export const tortoArado: LibraryBookCardDTO = {
  bookId: 'book-1',
  workId: 'work-1',
  title: 'Torto Arado',
  authors: ['Itamar Vieira Junior'],
  displayedShelf: 'reading' as DisplayedShelf,
  reading: {
    readingId: 'reading-1',
    number: 1,
    progress: { kind: 'page', value: 182 },
    totalPages: 264,
    startedOn: '2026-10-03',
    statusChangedAt: '2026-11-18T12:00:00.000Z',
  },
};

export const cemAnos: LibraryBookCardDTO = {
  bookId: 'book-2',
  workId: 'work-2',
  title: 'Cem Anos de Solidão',
  authors: ['Gabriel García Márquez'],
  coverUrl: 'https://covers.example/cem-anos.jpg',
  displayedShelf: 'reading' as DisplayedShelf,
  reading: {
    readingId: 'reading-2',
    number: 1,
    progress: { kind: 'page', value: 96 },
    totalPages: 448,
    startedOn: '2026-11-12',
    statusChangedAt: '2026-11-12T12:00:00.000Z',
  },
};

export const grandeSertao: LibraryBookCardDTO = {
  bookId: 'book-3',
  workId: 'work-3',
  title: 'Grande Sertão: Veredas',
  authors: ['João Guimarães Rosa'],
  displayedShelf: 'to_read' as DisplayedShelf,
};

export const horaDaEstrela: LibraryBookCardDTO = {
  bookId: 'book-4',
  workId: 'work-4',
  title: 'A Hora da Estrela',
  authors: ['Clarice Lispector'],
  displayedShelf: 'to_read' as DisplayedShelf,
};

export const ursula: LibraryBookCardDTO = {
  bookId: 'book-5',
  workId: 'work-5',
  title: 'Úrsula',
  authors: ['Maria Firmina dos Reis'],
  displayedShelf: 'finished' as DisplayedShelf,
  finishedOn: '2026-10-28',
};

export const domCasmurro: LibraryBookCardDTO = {
  bookId: 'book-6',
  workId: 'work-6',
  title: 'Dom Casmurro',
  authors: ['Machado de Assis'],
  displayedShelf: 'finished' as DisplayedShelf,
  finishedOn: '2026-08-02',
};

export const fullShelves: LibraryShelvesDTO = {
  reading: [tortoArado, cemAnos],
  toReadSample: [grandeSertao, horaDaEstrela],
  recentFinished: [ursula, domCasmurro],
  counts: {
    reading: 2,
    paused: 0,
    to_read: 23,
    wishlist: 9,
    finished: 142,
    abandoned: 0,
  },
  finishedThisYear: 14,
  year: 2026,
};

export const emptyShelves: LibraryShelvesDTO = {
  reading: [],
  toReadSample: [],
  recentFinished: [],
  counts: {
    reading: 0,
    paused: 0,
    to_read: 0,
    wishlist: 0,
    finished: 0,
    abandoned: 0,
  },
  finishedThisYear: 0,
  year: 2026,
};
