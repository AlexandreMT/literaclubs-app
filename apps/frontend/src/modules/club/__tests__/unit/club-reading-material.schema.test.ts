import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ClubErrors } from '@literaclubs/club';
import { v } from '@/shared/components/form/validator';
import ptBR from '../../../../../messages/pt-BR.json';
import { clubReadingMaterialSchema, clubReadingVideoMaterialSchema } from '../../data/club-reading-material.schema';

const run = (values: object) =>
  v.resolver(clubReadingMaterialSchema)(
    values as never,
    {},
    { shouldUseNativeValidation: false, fields: {} },
  ) as Promise<{
    errors: Record<string, { message?: string }>;
  }>;

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
});

afterEach(() => {
  document.documentElement.lang = '';
});

describe('clubReadingMaterialSchema', () => {
  test('requires a title of at most 120 characters', async () => {
    expect((await run({ title: '' })).errors.title?.message).toBeTruthy();
    const tooLong = await run({ title: 'a'.repeat(121) });
    expect(tooLong.errors.title?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_MATERIAL_TITLE_TOO_LONG]);
    expect((await run({ title: 'a'.repeat(120) })).errors).toEqual({});
  });

  test('the description is optional and capped at 120', async () => {
    const tooLong = await run({ title: 'Guia', description: 'a'.repeat(121) });
    expect(tooLong.errors.description?.message).toBe(
      ptBR.errors[ClubErrors.CLUB_READING_MATERIAL_DESCRIPTION_TOO_LONG],
    );
    expect((await run({ title: 'Guia', description: 'a'.repeat(120) })).errors).toEqual({});
  });

  test('a link must be http or https', async () => {
    const ftp = await run({ title: 'Guia', url: 'ftp://x' });
    expect(ftp.errors.url?.message).toBe(ptBR.errors[ClubErrors.CLUB_READING_MATERIAL_URL_INVALID]);
    expect((await run({ title: 'Guia', url: 'https://exemplo.com/guia' })).errors).toEqual({});
    expect((await run({ title: 'Guia', url: 'http://exemplo.com' })).errors).toEqual({});
    expect((await run({ title: 'Guia', url: 'not a url' })).errors.url).toBeTruthy();
  });
});

describe('clubReadingVideoMaterialSchema', () => {
  const runVideo = (values: object) =>
    v.resolver(clubReadingVideoMaterialSchema)(
      values as never,
      {},
      { shouldUseNativeValidation: false, fields: {} },
    ) as Promise<{ errors: Record<string, { message?: string }> }>;

  test('accepts a valid video url and role, and rejects unsupported provider or invalid role', async () => {
    expect(
      (
        await runVideo({
          title: 'Encontro 1',
          url: 'https://www.youtube.com/live/dQw4w9WgXcQ',
          videoRole: 'live',
        })
      ).errors,
    ).toEqual({});

    const badProvider = await runVideo({
      title: 'Encontro 1',
      url: 'https://example.com/video',
      videoRole: 'support',
    });
    expect(badProvider.errors.url?.message).toBe(ptBR.errors.VIDEO_PROVIDER_UNSUPPORTED);

    const badRole = await runVideo({
      title: 'Encontro 1',
      url: 'https://youtu.be/dQw4w9WgXcQ',
      videoRole: 'invalid',
    });
    expect(badRole.errors.videoRole?.message).toBe(ptBR.errors.CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID);
  });
});
