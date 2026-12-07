import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';

const ISBN13_PATTERN = /^97[89]\d{10}$/;
const ISBN10_PATTERN = /^\d{9}[\dX]$/;
const ISBN10_LENGTH = 10;
const ISBN13_LENGTH = 13;
const BOOKLAND_PREFIX = '978';
const BRAZILIAN_PREFIXES = ['97885', '97865'];

function isbn13CheckDigit(first12: string): number {
  const sum = [...first12].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

function isbn10CheckCharacter(first9: string): string {
  const sum = [...first9].reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? 'X' : String(check);
}

/** An ISBN, kept as its ISBN-13 (the value); the ISBN-10 is derived and exists only for 978 numbers. */
export class Isbn extends ValueObject<string, ValueObjectConfig> {
  private constructor(value: string) {
    super(value);
  }

  static tryCreate(raw: string): Result<Isbn> {
    const cleaned = typeof raw === 'string' ? raw.replace(/[-\s]/g, '').toUpperCase() : '';

    if (cleaned.length === ISBN13_LENGTH && ISBN13_PATTERN.test(cleaned)) {
      const valid = isbn13CheckDigit(cleaned.slice(0, 12)) === Number(cleaned[12]);
      return valid ? Result.ok(new Isbn(cleaned)) : Result.fail(CatalogErrors.INVALID_ISBN);
    }

    if (cleaned.length === ISBN10_LENGTH && ISBN10_PATTERN.test(cleaned)) {
      if (isbn10CheckCharacter(cleaned.slice(0, 9)) !== cleaned[9]) return Result.fail(CatalogErrors.INVALID_ISBN);
      const first12 = `${BOOKLAND_PREFIX}${cleaned.slice(0, 9)}`;
      return Result.ok(new Isbn(`${first12}${isbn13CheckDigit(first12)}`));
    }

    return Result.fail(CatalogErrors.INVALID_ISBN);
  }

  get isbn13(): string {
    return this.value;
  }

  get isbn10(): string | undefined {
    if (!this.value.startsWith(BOOKLAND_PREFIX)) return undefined;
    const first9 = this.value.slice(3, 12);
    return `${first9}${isbn10CheckCharacter(first9)}`;
  }

  get isBrazilian(): boolean {
    return BRAZILIAN_PREFIXES.some((prefix) => this.value.startsWith(prefix));
  }
}
