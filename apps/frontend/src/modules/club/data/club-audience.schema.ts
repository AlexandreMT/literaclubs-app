import { CLUB_GENRES_MAX, ClubAudience, ClubCity, ClubErrors, ClubType } from '@literaclubs/club';
import { CountryCode, LanguageCode, Result } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';
import { enumField } from './club-enum-field.util';

const CLUB_TYPES = Object.values(ClubType);

const GenreIds = {
  tryCreate(ids: string[]): Result<{ value: string[] }> {
    if (!Array.isArray(ids)) return Result.fail(ClubErrors.CLUB_GENRE_LIMIT);
    if (ids.length > CLUB_GENRES_MAX) return Result.fail(ClubErrors.CLUB_GENRE_LIMIT);
    if (new Set(ids).size !== ids.length) return Result.fail(ClubErrors.CLUB_GENRE_DUPLICATE);
    return Result.ok({ value: ids });
  },
};

export const clubAudienceSchema = v.defineObject({
  clubType: enumField(CLUB_TYPES, ClubErrors.CLUB_TYPE_INVALID),
  genreIds: { vo: GenreIds, optional: true },
  primaryLanguage: LanguageCode,
  countryCode: CountryCode,
  city: { vo: ClubCity, optional: true },
  audience: { vo: ClubAudience, optional: true },
});
export type ClubAudienceFormData = v.infer<typeof clubAudienceSchema>;
