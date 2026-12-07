const COMBINING_MARKS = /[\u0300-\u036f]/g;
const NON_LETTER_OR_DIGIT_RUN = /[^\p{L}\p{N}]+/gu;
const LEADING_ARTICLES: readonly string[] = [
  'o',
  'a',
  'os',
  'as',
  'um',
  'uma',
  'uns',
  'umas',
  'the',
  'an',
  'el',
  'la',
  'los',
  'las',
  'le',
  'les',
];

function fold(text: string): string {
  return text.normalize('NFD').replace(COMBINING_MARKS, '').toLowerCase().replace(NON_LETTER_OR_DIGIT_RUN, ' ').trim();
}

/** The comparison keys the catalog matches titles and people on: no accents, case, punctuation or leading article. */
export class CatalogTextNormalizer {
  /** A title without its leading article, unless the article is the whole title. */
  static title(text: string): string {
    const folded = fold(text);
    const words = folded.split(' ');
    return words.length > 1 && LEADING_ARTICLES.includes(words[0] ?? '') ? words.slice(1).join(' ') : folded;
  }

  /** A person's name in reading order: "Last, First" (exactly one comma) becomes "first last". */
  static personName(text: string): string {
    const [last = '', first = '', ...rest] = text.split(',');
    return fold(rest.length === 0 && text.includes(',') ? `${first} ${last}` : text);
  }
}
