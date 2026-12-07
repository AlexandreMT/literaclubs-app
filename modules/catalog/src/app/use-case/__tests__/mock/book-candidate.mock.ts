import { EditionFormat } from '../../../../edition';
import type { BookCandidate } from '../../../../edition';
import { ExternalProvider } from '../../../../record';

/** A complete Open Library candidate; each section is overridden field by field. */
export function bookCandidate(
  overrides: {
    source?: Partial<BookCandidate['source']>;
    work?: Partial<BookCandidate['work']>;
    edition?: Partial<BookCandidate['edition']>;
  } = {},
): BookCandidate {
  return {
    source: { provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1M', ...overrides.source },
    work: {
      title: 'Dom Casmurro',
      authors: ['Machado de Assis'],
      originalLanguage: 'pt',
      externalWorkId: 'OL1W',
      ...overrides.work,
    },
    edition: {
      title: 'Dom Casmurro',
      isbn13: '9788535902778',
      publisher: 'Companhia das Letras',
      pageCount: 256,
      language: 'pt',
      publishedOn: '2008',
      format: EditionFormat.PHYSICAL,
      ...overrides.edition,
    },
  };
}
