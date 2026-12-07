import { bookCandidate } from '../../../use-case/__tests__/mock/book-candidate.mock';
import { ownHit } from '../../../use-case/__tests__/mock/fake-catalog-search.query';
import { SearchResultMerger } from '../../search-result-merger.service';

describe('SearchResultMerger', () => {
  test('own rows come first and keep unreviewed', () => {
    const rows = SearchResultMerger.merge(
      [ownHit({ unreviewed: true })],
      [
        bookCandidate({
          work: { title: 'Dom Casmurro', externalWorkId: 'OL9W' },
          edition: { isbn13: '9788535902778' },
        }),
      ],
      20,
    );

    expect(rows.map((row) => row.origin)).toEqual(['catalog', 'external']);
    expect(rows[0]).toMatchObject({ workId: 'work-1', unreviewed: true });
    expect(rows[1]).toMatchObject({
      external: { provider: 'open_library', externalId: 'OL1M' },
      title: 'Dom Casmurro',
      year: 2008,
      unreviewed: false,
    });
  });

  test('an external row with an own ISBN-13 is dropped', () => {
    const rows = SearchResultMerger.merge(
      [ownHit({ isbn13s: ['9788535902778'] })],
      [bookCandidate({ work: { title: 'Other', externalWorkId: 'OL9W' } })],
      20,
    );

    expect(rows).toHaveLength(1);
  });

  test('an external row with an own external work id is dropped', () => {
    const rows = SearchResultMerger.merge(
      [ownHit({ externalWorkIds: ['OL1W'] })],
      [bookCandidate({ work: { title: 'Other', authors: ['Someone'] }, edition: { isbn13: undefined } })],
      20,
    );

    expect(rows).toHaveLength(1);
  });

  test('an external row with the same title and first author is dropped', () => {
    const rows = SearchResultMerger.merge(
      [ownHit()],
      [
        bookCandidate({
          work: { title: 'Alienista', authors: ['Assis, Machado de'], externalWorkId: 'OL7W' },
          edition: { isbn13: undefined },
        }),
      ],
      20,
    );

    expect(rows).toHaveLength(1);
  });

  test('external rows with the same external work id show once', () => {
    const rows = SearchResultMerger.merge(
      [],
      [bookCandidate({ source: { externalId: 'OL1M' } }), bookCandidate({ source: { externalId: 'OL2M' } })],
      20,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.external?.externalId).toBe('OL1M');
  });

  test('the list stops at the total limit', () => {
    const own = [ownHit({ workId: 'a' }), ownHit({ workId: 'b', normalizedTitle: 'b' })];
    const external = [bookCandidate({ work: { externalWorkId: 'OL5W' } })];

    expect(SearchResultMerger.merge(own, external, 2).map((row) => row.workId)).toEqual(['a', 'b']);
  });
});
