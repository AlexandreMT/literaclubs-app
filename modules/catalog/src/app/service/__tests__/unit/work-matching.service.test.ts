import { Edition } from '../../../../edition';
import { ExternalProvider } from '../../../../record';
import { Work } from '../../../../work';
import { WorkMatching } from '../../work-matching.service';

const AUTHOR = '11111111-1111-4111-8111-111111111111';
const WORK = '33333333-3333-4333-8333-333333333333';

const edition = Edition.create({
  workId: WORK,
  title: 'Dom Casmurro',
  reviewStatus: 'unreviewed',
  source: { provider: 'manual' },
});
const work = (title: string) =>
  Work.create({
    title,
    authorIds: [AUTHOR],
    externalRefs: [{ provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1W' }],
    reviewStatus: 'unreviewed',
    source: { provider: 'manual' },
  });

describe('WorkMatching', () => {
  test('decide stops at the first match, in spec order', () => {
    const w1 = work('Um');
    const w2 = work('Dois');
    expect(WorkMatching.decide({ editionByIsbn: edition, workByExternalRef: w1, workByTitleAndAuthor: w2 })).toEqual({
      kind: 'existing_edition',
      edition,
    });
    expect(WorkMatching.decide({ editionByIsbn: null, workByExternalRef: w1, workByTitleAndAuthor: w2 })).toEqual({
      kind: 'existing_work',
      work: w1,
    });
    expect(WorkMatching.decide({ editionByIsbn: null, workByExternalRef: null, workByTitleAndAuthor: w2 })).toEqual({
      kind: 'existing_work',
      work: w2,
    });
    expect(WorkMatching.decide({ editionByIsbn: null, workByExternalRef: null, workByTitleAndAuthor: null })).toEqual({
      kind: 'new_work',
    });
  });

  test('keyOf uses the first author', () =>
    expect(WorkMatching.keyOf('O Alienista', ['Assis, Machado de', 'Outro'])).toEqual({
      normalizedTitle: 'alienista',
      normalizedFirstAuthor: 'machado de assis',
    }));

  test('keyOf has no author key without authors', () =>
    expect(WorkMatching.keyOf('O Alienista', [])).toEqual({
      normalizedTitle: 'alienista',
      normalizedFirstAuthor: null,
    }));
});
