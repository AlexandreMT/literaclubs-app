/** A `<select>` or combobox entry: the code and its name in the UI locale. */
export type ClubOption = { value: string; label: string };

/** The offered language codes named in the locale, first letter upper-cased ("Português"); `current` is kept. */
export function languageOptionsOf(codes: readonly string[], current: string, locale: string): ClubOption[] {
  return withCurrent(codes, current).map((code) => ({ value: code, label: languageNameOf(code, locale) }));
}

/** The offered country codes named in the locale ("Brasil"); `current` is kept. */
export function countryOptionsOf(codes: readonly string[], current: string, locale: string): ClubOption[] {
  return withCurrent(codes, current).map((code) => ({ value: code, label: countryNameOf(code, locale) }));
}

/** `pt` → "Português": the language named in the locale, first letter upper-cased; an unknown code stays as is. */
export function languageNameOf(code: string, locale: string): string {
  return capitalized(displayName(code, locale, 'language'), locale);
}

/** `BR` → "Brasil": the country named in the locale; an unknown code stays as is. */
export function countryNameOf(code: string, locale: string): string {
  return displayName(code, locale, 'region');
}

function displayName(code: string, locale: string, type: 'language' | 'region'): string {
  try {
    return new Intl.DisplayNames([locale], { type }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The parts of a time zone's label: its generic name, the city of the IANA id and the offset ("−3", "+5:30"). */
export function timeZoneLabelParts(
  timeZone: string,
  locale: string,
  at: Date,
): { name: string; city: string; offset: string } {
  const partOf = (timeZoneName: 'longGeneric' | 'shortOffset') => {
    try {
      return (
        new Intl.DateTimeFormat(locale, { timeZone, timeZoneName })
          .formatToParts(at)
          .find((part) => part.type === 'timeZoneName')?.value ?? ''
      );
    } catch {
      return '';
    }
  };
  const city = (timeZone.split('/').pop() ?? timeZone).replaceAll('_', ' ');
  // "GMT-3" → "−3"; plain "GMT" is UTC itself, with no offset.
  const offset = partOf('shortOffset')
    .replace(/^(GMT|UTC)/, '')
    .replace('-', '−');
  return { name: partOf('longGeneric') || timeZone, city, offset };
}

/** Every IANA zone the engine knows, with `current` kept when the engine does not list it. */
export function supportedTimeZones(current: string): string[] {
  const zones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return current !== '' && !zones.includes(current) ? [current, ...zones] : zones;
}

function withCurrent(codes: readonly string[], current: string): string[] {
  return current !== '' && !codes.includes(current) ? [...codes, current] : [...codes];
}

function capitalized(text: string, locale: string): string {
  const [first = '', ...rest] = [...text];
  return first.toLocaleUpperCase(locale) + rest.join('');
}
