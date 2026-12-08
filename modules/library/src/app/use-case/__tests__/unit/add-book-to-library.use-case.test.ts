import type { EditionSummaryDTO, WorkSummaryDTO } from '@literaclubs/catalog';
import {
  AddBookChoice,
  AddBookToLibrary,
  AddBookToLibraryInput,
  DisplayedShelf,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  ReadingStatus,
  Shelf,
} from '../../../../index';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_WORK_ID = '22222222-2222-4222-8222-222222222229';
const EDITION_DEFAULT = '33333333-3333-4333-8333-333333333331';
const EDITION_B = '33333333-3333-4333-8333-333333333332';
const OTHER_WORK_EDITION = '33333333-3333-4333-8333-333333333339';
const UNKNOWN_WORK = '99999999-9999-4999-8999-999999999999';
const NOW = new Date('2026-12-07T12:00:00.000Z');

const DEFAULT_WORK: WorkSummaryDTO = {
  workId: WORK_ID,
  title: 'Dom Casmurro',
  authors: ['Machado de Assis'],
  unreviewed: false,
  defaultEdition: {
    editionId: EDITION_DEFAULT,
    pageCount: 320,
    publishedYear: 1899,
  },
};

const WORK_NO_DEFAULT_EDITION: WorkSummaryDTO = {
  workId: OTHER_WORK_ID,
  title: 'Memórias Póstumas',
  authors: ['Machado de Assis'],
  unreviewed: false,
  defaultEdition: null,
};

function makeEdition(overrides: Partial<EditionSummaryDTO> = {}): EditionSummaryDTO {
  return {
    editionId: EDITION_DEFAULT,
    workId: WORK_ID,
    title: 'Dom Casmurro',
    pageCount: 320,
    format: 'physical' as EditionSummaryDTO['format'],
    isDefault: true,
    unreviewed: false,
    ...overrides,
  };
}

describe('AddBookToLibrary', () => {
  let repo: InMemoryLibraryItemRepository;
  let works: FakeWorkSummariesQuery;
  let editions: FakeWorkEditionsQuery;
  let events: FakeEventPublisher;
  let useCase: AddBookToLibrary;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    works = new FakeWorkSummariesQuery();
    editions = new FakeWorkEditionsQuery();
    events = new FakeEventPublisher();
    works.add(DEFAULT_WORK);
    works.add(WORK_NO_DEFAULT_EDITION);
    editions.setWork(WORK_ID, [
      makeEdition({ editionId: EDITION_DEFAULT, pageCount: 320, isDefault: true }),
      makeEdition({ editionId: EDITION_B, pageCount: 256, isDefault: false }),
    ]);
    editions.setWork(OTHER_WORK_ID, [
      makeEdition({ editionId: OTHER_WORK_EDITION, workId: OTHER_WORK_ID, pageCount: 280, isDefault: true }),
    ]);
    useCase = new AddBookToLibrary(repo, works, editions, events, () => NOW);
  });

  const addBook = (overrides: Partial<AddBookToLibraryInput> = {}) =>
    useCase.execute({
      accountId: ACCOUNT_ID,
      workId: WORK_ID,
      choice: 'to_read',
      ...overrides,
    });

  test('A ler keeps the chosen edition as preferred and puts the book on to_read', async () => {
    const out = await addBook({ choice: 'to_read', editionId: EDITION_B });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: repo.only().id,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });
    expect(repo.only().shelf).toBe(Shelf.TO_READ);
    expect(repo.only().preferredEditionId).toBe(EDITION_B);
    expect(repo.only().readings).toEqual([]);
    expect(events.published).toEqual([]);
  });

  test('Desejados puts the book on wishlist with no preferred edition when omitted', async () => {
    const out = await addBook({ choice: 'wishlist' });

    expect(out.isOk).toBe(true);
    expect(out.instance.displayedShelf).toBe(DisplayedShelf.WISHLIST);
    expect(repo.only().shelf).toBe(Shelf.WISHLIST);
    expect(repo.only().preferredEditionId).toBeUndefined();
    expect(editions.calls).toEqual([]);
  });

  test('Lendo starts with the default edition and its page count when editionId is omitted', async () => {
    const out = await addBook({ choice: 'reading', startedOn: '2026-12-01' });

    expect(out.isOk).toBe(true);
    expect(out.instance.displayedShelf).toBe(DisplayedShelf.READING);
    const book = repo.only();
    expect(book.preferredEditionId).toBeUndefined();
    expect(book.openReading).toBeDefined();
    expect(book.openReading?.status).toBe(ReadingStatus.READING);
    expect(book.openReading?.editionId).toBe(EDITION_DEFAULT);
    expect(book.openReading?.totalPages).toBe(320);
    expect(book.openReading?.startedOn).toBe('2026-12-01');
    expect(events.published).toEqual([]);
  });

  test('Lendo uses the selected edition and its page count and sets preferredEditionId', async () => {
    const out = await addBook({ choice: 'reading', editionId: EDITION_B, startedOn: '2026-12' });

    expect(out.isOk).toBe(true);
    const book = repo.only();
    expect(book.preferredEditionId).toBe(EDITION_B);
    expect(book.openReading?.editionId).toBe(EDITION_B);
    expect(book.openReading?.totalPages).toBe(256);
    expect(book.openReading?.startedOn).toBe('2026-12');
  });

  test('Lendo requires startedOn', async () => {
    const out = await addBook({ choice: 'reading' });

    expect(out.errors).toEqual([LibraryErrors.READING_START_REQUIRED]);
    expect(repo.all()).toEqual([]);
  });

  test('Já li without date creates one undated finished reading with end progress and publishes event', async () => {
    const out = await addBook({ choice: 'read' });

    expect(out.isOk).toBe(true);
    expect(out.instance.displayedShelf).toBe(DisplayedShelf.FINISHED);
    const book = repo.only();
    expect(book.readings).toHaveLength(1);
    const reading = book.readings[0]!;
    expect(reading.status).toBe(ReadingStatus.FINISHED);
    expect(reading.isUndated).toBe(true);
    expect(reading.totalPages).toBe(320);
    expect(reading.progress).toEqual({ kind: 'page', value: 320 });
    expect(book.rereadCount).toBe(0);
    expect(events.names()).toEqual([LIBRARY_READING_FINISHED_EVENT]);
    expect(events.published[0]!.payload).toEqual({
      accountId: ACCOUNT_ID,
      workId: WORK_ID,
      readingId: reading.id,
    });
  });

  test('Já li on a work without totalPages finishes at 100 percent', async () => {
    const out = await addBook({ workId: OTHER_WORK_ID, choice: 'read', finishedOn: '2026-11-20' });

    expect(out.isOk).toBe(true);
    const reading = repo.only().readings[0]!;
    expect(reading.totalPages).toBeUndefined();
    expect(reading.progress).toEqual({ kind: 'percent', value: 100 });
    expect(reading.finishedOn).toBe('2026-11-20');
    expect(events.published[0]!.payload).toEqual({
      accountId: ACCOUNT_ID,
      workId: OTHER_WORK_ID,
      readingId: reading.id,
      finishedOn: '2026-11-20',
    });
  });

  test('Já li mais de uma vez creates an undated reading before the dated one and publishes two events', async () => {
    const out = await addBook({ choice: 'read', finishedOn: '2025-08', readMoreThanOnce: true });

    expect(out.isOk).toBe(true);
    const book = repo.only();
    const [first, second] = book.orderedReadings;
    expect(first!.isUndated).toBe(true);
    expect(second!.finishedOn).toBe('2025-08');
    expect(book.rereadCount).toBe(1);
    expect(events.names()).toEqual([LIBRARY_READING_FINISHED_EVENT, LIBRARY_READING_FINISHED_EVENT]);
    expect(events.published.map((e) => (e.payload as { readingId: string }).readingId)).toEqual([
      first!.id,
      second!.id,
    ]);
  });

  test('Já li mais de uma vez with both readings undated keeps the earlier one first by createdAt', async () => {
    const out = await addBook({ choice: 'read', readMoreThanOnce: true });

    expect(out.isOk).toBe(true);
    const [first, second] = repo.only().orderedReadings;
    expect(first!.isUndated).toBe(true);
    expect(second!.isUndated).toBe(true);
    expect(first!.createdAt.getTime()).toBeLessThan(second!.createdAt.getTime());
    expect(repo.only().rereadCount).toBe(1);
  });

  test('rejects unknown work', async () => {
    const out = await addBook({ workId: UNKNOWN_WORK });

    expect(out.errors).toEqual([LibraryErrors.WORK_NOT_FOUND]);
    expect(repo.all()).toEqual([]);
  });

  test('rejects edition of another work', async () => {
    const out = await addBook({ editionId: OTHER_WORK_EDITION });

    expect(out.errors).toEqual([LibraryErrors.EDITION_NOT_OF_WORK]);
    expect(repo.all()).toEqual([]);
  });

  test('second add of the same work fails BOOK_ALREADY_IN_LIBRARY before querying the catalog', async () => {
    await addBook();
    works.calls = [];
    editions.calls = [];

    const second = await addBook();

    expect(second.errors).toEqual([LibraryErrors.BOOK_ALREADY_IN_LIBRARY]);
    expect(works.calls).toEqual([]);
    expect(editions.calls).toEqual([]);
  });

  test('rejects invalid choice, invalid ids, and future dates', async () => {
    expect((await addBook({ choice: 'x' as AddBookChoice })).errors).toEqual([LibraryErrors.ADD_CHOICE_INVALID]);
    expect((await addBook({ accountId: 'bad' })).errors).toEqual(['INVALID_ID']);
    expect((await addBook({ workId: '' })).errors).toEqual(['INVALID_ID']);
    expect((await addBook({ editionId: 'bad' })).errors).toEqual(['INVALID_ID']);
    expect((await addBook({ choice: 'reading', startedOn: '2026-12-09' })).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect((await addBook({ choice: 'read', finishedOn: '2027-01' })).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
  });

  test('event publisher failure does not fail the command after the book is created', async () => {
    events.shouldThrow = true;

    const out = await addBook({ choice: 'read', finishedOn: '2026-10-01' });

    expect(out.isOk).toBe(true);
    expect(repo.all()).toHaveLength(1);
  });

  test('repository create failure stops before publishing events', async () => {
    repo.failOnCreate = LibraryErrors.BOOK_ALREADY_IN_LIBRARY;

    const out = await addBook({ choice: 'read', finishedOn: '2026-10-01' });

    expect(out.errors).toEqual([LibraryErrors.BOOK_ALREADY_IN_LIBRARY]);
    expect(events.published).toEqual([]);
  });

  test('propagates catalog query failures', async () => {
    works.failWith = 'CATALOG_UNAVAILABLE';
    expect((await addBook()).errors).toEqual(['CATALOG_UNAVAILABLE']);

    works.failWith = undefined;
    editions.failWith = 'EDITIONS_UNAVAILABLE';
    expect((await addBook({ editionId: EDITION_B })).errors).toEqual(['EDITIONS_UNAVAILABLE']);
  });
});
