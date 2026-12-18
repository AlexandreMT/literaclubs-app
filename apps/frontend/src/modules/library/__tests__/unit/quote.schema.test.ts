import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  LibraryErrors,
  QUOTE_TEXT_MAX_LENGTH,
  QuoteText,
  RATING_MAX,
  RATING_MIN,
  TOTAL_PAGES_MAX,
} from '@literaclubs/library';
import { v } from '@/shared/components/form/validator';
import ptBR from '../../../../../messages/pt-BR.json';
import {
  QUOTE_MAX_LENGTH,
  RATING_VALUES,
  createQuoteFormSchema,
  parseQuotePage,
  type QuoteFormData,
} from '../../data/quote.schema';

async function runQuoteResolver(values: Partial<QuoteFormData>, options?: { totalPages?: number }) {
  const schema = createQuoteFormSchema(options);
  const resolver = v.resolver(schema);
  return resolver(
    {
      text: 'Uma noite destas, vindo da cidade para o Engenho Novo.',
      page: '9',
      visibility: 'private',
      ...values,
    },
    {},
    { shouldUseNativeValidation: false, fields: {} },
  );
}

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
});

afterEach(() => {
  document.documentElement.lang = '';
});

describe('quoteSchema constants and parseQuotePage', () => {
  test('re-exports domain constants without leaking runtime domain imports to client components', () => {
    expect(QUOTE_MAX_LENGTH).toBe(QUOTE_TEXT_MAX_LENGTH);
    expect(RATING_VALUES).toEqual(Array.from({ length: RATING_MAX - RATING_MIN + 1 }, (_, i) => RATING_MIN + i));
  });

  test('parseQuotePage accepts 1..TOTAL_PAGES_MAX and rejects 0, negatives, decimals, over-limit, and garbage', () => {
    expect(parseQuotePage('1')).toBe(1);
    expect(parseQuotePage('  71 ')).toBe(71);
    expect(parseQuotePage(String(TOTAL_PAGES_MAX))).toBe(TOTAL_PAGES_MAX);
    expect(parseQuotePage(String(TOTAL_PAGES_MAX + 1))).toBeUndefined();
    expect(parseQuotePage('2147483648')).toBeUndefined();
    expect(parseQuotePage('')).toBeUndefined();
    expect(parseQuotePage('0')).toBeUndefined();
    expect(parseQuotePage('-3')).toBeUndefined();
    expect(parseQuotePage('12.5')).toBeUndefined();
    expect(parseQuotePage('abc')).toBeUndefined();
    expect(parseQuotePage('99999999999999999999')).toBeUndefined();
  });
});

describe('createQuoteFormSchema', () => {
  test('page is required and refuses invalid integers including values above TOTAL_PAGES_MAX', async () => {
    for (const badPage of ['', '   ', '0', '-5', '12.5', 'abc', String(TOTAL_PAGES_MAX + 1), '2147483648']) {
      const result = await runQuoteResolver({ page: badPage });
      expect(result.errors.page?.message).toBe(ptBR.errors.QUOTE_PAGE_INVALID);
    }

    const atMax = await runQuoteResolver({ page: String(TOTAL_PAGES_MAX) });
    expect(atMax.errors).toEqual({});
    expect(atMax.values).toMatchObject({ page: String(TOTAL_PAGES_MAX) });
  });

  test('page above the reading totalPages is refused before sending', async () => {
    const over = await runQuoteResolver({ page: '257' }, { totalPages: 256 });
    expect(over.errors.page?.message).toBe(ptBR.errors.QUOTE_PAGE_OVER_TOTAL);

    const exact = await runQuoteResolver({ page: '256' }, { totalPages: 256 });
    expect(exact.errors).toEqual({});
    expect(exact.values).toMatchObject({ page: '256' });

    const noLimit = await runQuoteResolver({ page: '900' }, { totalPages: undefined });
    expect(noLimit.errors).toEqual({});
    expect(noLimit.values).toMatchObject({ page: '900' });
  });

  test('validates text through QuoteText.tryCreate (required, trimmed, max length)', async () => {
    const spy = vi.spyOn(QuoteText, 'tryCreate');

    const empty = await runQuoteResolver({ text: '' });
    expect(empty.errors.text?.message).toBe(ptBR.errors.QUOTE_TEXT_REQUIRED);

    const whitespaceOnly = await runQuoteResolver({ text: '   \n\t  ' });
    expect(whitespaceOnly.errors.text?.message).toBe(ptBR.errors.QUOTE_TEXT_REQUIRED);

    const trimmed = await runQuoteResolver({ text: '  Olhos de ressaca.  ' });
    expect(trimmed.errors).toEqual({});
    expect(trimmed.values).toMatchObject({ text: 'Olhos de ressaca.' });
    expect(spy.mock.calls[0]?.[0]).toBe('  Olhos de ressaca.  ');

    const tooLong = await runQuoteResolver({ text: 'a'.repeat(QUOTE_TEXT_MAX_LENGTH + 1) });
    expect(tooLong.errors.text?.message).toBe(ptBR.errors.QUOTE_TEXT_TOO_LONG);
    expect(LibraryErrors.QUOTE_TEXT_TOO_LONG).toBe('QUOTE_TEXT_TOO_LONG');

    spy.mockRestore();
  });

  test('validates visibility as private or public', async () => {
    const privateOk = await runQuoteResolver({ visibility: 'private' });
    expect(privateOk.errors).toEqual({});
    expect(privateOk.values).toMatchObject({ visibility: 'private' });

    const publicOk = await runQuoteResolver({ visibility: 'public' });
    expect(publicOk.errors).toEqual({});
    expect(publicOk.values).toMatchObject({ visibility: 'public' });

    const invalid = await runQuoteResolver({ visibility: 'friends' as QuoteFormData['visibility'] });
    expect(invalid.errors.visibility?.message).toBe(ptBR.errors.VISIBILITY_INVALID);
  });
});
