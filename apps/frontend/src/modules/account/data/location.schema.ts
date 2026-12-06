import { CityName, PROFILE_MAX_LANGUAGES } from '@literaclubs/account';
import { CountryCode, LanguageCode } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';

/** How many languages a profile holds; the picker stops offering more at this count. */
export const MAX_PROFILE_LANGUAGES = PROFILE_MAX_LANGUAGES;

// Every field may be empty: the API reads '' (or no languages) as "clear".
export const locationSchema = v.defineObject({
  countryCode: { vo: CountryCode, optional: true },
  city: { vo: CityName, optional: true },
  languages: v.defineArray(LanguageCode, { optional: true, max: MAX_PROFILE_LANGUAGES }),
});
export type LocationFormData = v.infer<typeof locationSchema>;
