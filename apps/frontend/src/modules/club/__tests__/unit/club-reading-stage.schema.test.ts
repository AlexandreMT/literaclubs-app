import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ClubErrors } from '@literaclubs/club';
import { v } from '@/shared/components/form/validator';
import ptBR from '../../../../../messages/pt-BR.json';
import { clubReadingStageSchema } from '../../data/club-reading-stage.schema';

const run = (totalPages: number | null, values: object) =>
  v.resolver(clubReadingStageSchema(totalPages))(
    values as never,
    {},
    { shouldUseNativeValidation: false, fields: {} },
  ) as Promise<{ errors: Record<string, { message?: string }>; values: Record<string, unknown> }>;

const valid = { pageFrom: '1', pageTo: '148', discussionDate: '2026-12-20', discussionTime: '19:00' };

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
});

afterEach(() => {
  document.documentElement.lang = '';
});

describe('clubReadingStageSchema', () => {
  test('accepts pages, a discussion day and a time', async () => {
    expect((await run(368, valid)).errors).toEqual({});
  });

  test('refuses page 0, non-whole numbers and an inverted range with the API code', async () => {
    const zero = await run(null, { ...valid, pageFrom: '0' });
    expect(zero.errors.pageFrom?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_PAGES_INVALID]);
    const fraction = await run(null, { ...valid, pageTo: '12.5' });
    expect(fraction.errors.pageTo?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_PAGES_INVALID]);
    const inverted = await run(null, { ...valid, pageFrom: '150', pageTo: '140' });
    expect(inverted.errors.pageTo?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_PAGES_INVALID]);
  });

  test('refuses a last page past the book end only when the page count is known', async () => {
    const beyond = await run(368, { ...valid, pageTo: '400' });
    expect(beyond.errors.pageTo?.message).toBe(
      ptBR.errors[ClubErrors.CLUB_READING_PAGE_BEYOND_END].replaceAll('{totalPages}', '368'),
    );
    expect((await run(null, { ...valid, pageTo: '400' })).errors).toEqual({});
  });

  test('chapters come both or none, from at most to', async () => {
    const noEnd = await run(null, { ...valid, chapterFrom: '41' });
    expect(noEnd.errors.chapterTo?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_CHAPTERS_INVALID]);
    const noStart = await run(null, { ...valid, chapterTo: '41' });
    expect(noStart.errors.chapterTo?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_CHAPTERS_INVALID]);
    const inverted = await run(null, { ...valid, chapterFrom: '9', chapterTo: '3' });
    expect(inverted.errors.chapterTo?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_CHAPTERS_INVALID]);
    expect((await run(null, { ...valid, chapterFrom: '3', chapterTo: '9' })).errors).toEqual({});
  });

  test('the discussion day and time are required', async () => {
    const result = await run(null, { pageFrom: '1', pageTo: '10' });
    expect(result.errors.discussionDate?.message).toBeTruthy();
    expect(result.errors.discussionTime?.message).toBeTruthy();
  });

  test('hands back whole numbers', async () => {
    const result = await run(null, { ...valid, chapterFrom: '1', chapterTo: '3' });
    expect(result.values).toMatchObject({ pageFrom: 1, pageTo: 148, chapterFrom: 1, chapterTo: 3 });
  });
});
