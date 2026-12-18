import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ClubErrors } from '@literaclubs/club';
import { v } from '@/shared/components/form/validator';
import ptBR from '../../../../../messages/pt-BR.json';
import { clubAccessSchema } from '../../data/club-access.schema';
import { clubAudienceSchema } from '../../data/club-audience.schema';
import { clubIdentitySchema } from '../../data/club-identity.schema';
import { clubMeetingsSchema } from '../../data/club-meetings.schema';

const run = (schema: Parameters<typeof v.resolver>[0], values: object) =>
  v.resolver(schema)(values as never, {}, { shouldUseNativeValidation: false, fields: {} }) as Promise<{
    errors: Record<string, { message?: string }>;
    values: Record<string, unknown>;
  }>;

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
});

afterEach(() => {
  document.documentElement.lang = '';
});

describe('clubIdentitySchema', () => {
  test('requires the name and caps it at 60 characters', async () => {
    expect((await run(clubIdentitySchema, { name: '' })).errors.name?.message).toBeTruthy();
    const tooLong = await run(clubIdentitySchema, { name: 'a'.repeat(61) });
    expect(tooLong.errors.name?.message).toBe(ptBR.errors[ClubErrors.CLUB_NAME_TOO_LONG]);
    expect((await run(clubIdentitySchema, { name: 'a'.repeat(60) })).errors).toEqual({});
  });

  test('description is optional and capped at 600', async () => {
    expect((await run(clubIdentitySchema, { name: 'Clube' })).errors).toEqual({});
    const tooLong = await run(clubIdentitySchema, { name: 'Clube', description: 'a'.repeat(601) });
    expect(tooLong.errors.description?.message).toBe(ptBR.errors[ClubErrors.CLUB_DESCRIPTION_TOO_LONG]);
  });

  test('introVideoUrl is optional and validates supported providers', async () => {
    expect((await run(clubIdentitySchema, { name: 'Clube', introVideoUrl: '' })).errors).toEqual({});
    expect((await run(clubIdentitySchema, { name: 'Clube', introVideoUrl: null })).errors).toEqual({});
    expect(
      (await run(clubIdentitySchema, { name: 'Clube', introVideoUrl: 'https://youtu.be/dQw4w9WgXcQ' })).errors,
    ).toEqual({});
    const bad = await run(clubIdentitySchema, { name: 'Clube', introVideoUrl: 'https://example.com/v' });
    expect(bad.errors.introVideoUrl?.message).toBe(ptBR.errors.VIDEO_PROVIDER_UNSUPPORTED);
  });
});

describe('clubAudienceSchema', () => {
  const valid = { clubType: 'general', primaryLanguage: 'pt', countryCode: 'BR' };

  test('accepts the required fields and at most five genres', async () => {
    expect((await run(clubAudienceSchema, { ...valid, genreIds: ['1', '2', '3', '4', '5'] })).errors).toEqual({});
    const six = await run(clubAudienceSchema, { ...valid, genreIds: ['1', '2', '3', '4', '5', '6'] });
    expect(six.errors.genreIds?.message).toBe(ptBR.errors[ClubErrors.CLUB_GENRE_LIMIT]);
  });

  test('requires type, language and country and refuses an unknown type', async () => {
    const empty = await run(clubAudienceSchema, {});
    expect(Object.keys(empty.errors).sort()).toEqual(['clubType', 'countryCode', 'primaryLanguage']);
    const bad = await run(clubAudienceSchema, { ...valid, clubType: 'x' });
    expect(bad.errors.clubType?.message).toBe(ptBR.errors[ClubErrors.CLUB_TYPE_INVALID]);
  });

  test('caps city at 80 and audience at 200', async () => {
    const result = await run(clubAudienceSchema, { ...valid, city: 'a'.repeat(81), audience: 'a'.repeat(201) });
    expect(result.errors.city?.message).toBe(ptBR.errors[ClubErrors.CLUB_CITY_TOO_LONG]);
    expect(result.errors.audience?.message).toBe(ptBR.errors[ClubErrors.CLUB_AUDIENCE_TOO_LONG]);
  });
});

describe('clubMeetingsSchema', () => {
  test('requires format, cadence and time zone', async () => {
    const empty = await run(clubMeetingsSchema, {});
    expect(Object.keys(empty.errors).sort()).toEqual(['format', 'meetingCadence', 'timeZone']);
    const ok = await run(clubMeetingsSchema, {
      format: 'online',
      meetingCadence: 'weekly',
      timeZone: 'America/Sao_Paulo',
    });
    expect(ok.errors).toEqual({});
  });
});

describe('clubAccessSchema', () => {
  const valid = { visibility: 'public', joinPolicy: 'open', rules: 'Respeito.' };

  test('requires visibility, join policy and rules', async () => {
    const empty = await run(clubAccessSchema, {});
    expect(Object.keys(empty.errors).sort()).toEqual(['joinPolicy', 'rules', 'visibility']);
  });

  test('member limit is optional, null is accepted, 1 and 10001 are refused', async () => {
    expect((await run(clubAccessSchema, { ...valid, memberLimit: null })).errors).toEqual({});
    expect((await run(clubAccessSchema, { ...valid, memberLimit: 2 })).errors).toEqual({});
    expect((await run(clubAccessSchema, { ...valid, memberLimit: 10000 })).errors).toEqual({});
    const one = await run(clubAccessSchema, { ...valid, memberLimit: 1 });
    expect(one.errors.memberLimit?.message).toBe(ptBR.errors[ClubErrors.CLUB_MEMBER_LIMIT_INVALID]);
    expect((await run(clubAccessSchema, { ...valid, memberLimit: 10001 })).errors.memberLimit).toBeDefined();
  });

  test('rules are capped at 1000 characters', async () => {
    const result = await run(clubAccessSchema, { ...valid, rules: 'a'.repeat(1001) });
    expect(result.errors.rules?.message).toBe(ptBR.errors[ClubErrors.CLUB_RULES_TOO_LONG]);
  });
});
