import { DEFAULT_TIME_ZONE, TimeZone } from '../../time-zone.vo';

describe('TimeZone', () => {
  test('accepts valid IANA time zone names and trims whitespace', () => {
    const sp = TimeZone.tryCreate('  America/Sao_Paulo  ');
    expect(sp.isOk).toBe(true);
    expect(sp.instance.value).toBe('America/Sao_Paulo');

    expect(TimeZone.tryCreate('UTC').instance.value).toBe('UTC');
    expect(TimeZone.tryCreate('Asia/Tokyo').instance.value).toBe('Asia/Tokyo');
    expect(TimeZone.tryCreate('America/Argentina/Buenos_Aires').instance.value).toBe('America/Argentina/Buenos_Aires');
    expect(TimeZone.tryCreate('Etc/GMT+3').instance.value).toBe('Etc/GMT+3');
  });

  test('rejects empty strings, fixed offsets, non-strings, and unknown zone names', () => {
    expect(TimeZone.tryCreate('').errors).toEqual(['INVALID_TIME_ZONE']);
    expect(TimeZone.tryCreate('   ').errors).toEqual(['INVALID_TIME_ZONE']);
    expect(TimeZone.tryCreate('+03:00').errors).toEqual(['INVALID_TIME_ZONE']);
    expect(TimeZone.tryCreate('-05:00').errors).toEqual(['INVALID_TIME_ZONE']);
    expect(TimeZone.tryCreate('Mars/Olympus').errors).toEqual(['INVALID_TIME_ZONE']);
    expect(TimeZone.tryCreate(null as unknown as string).errors).toEqual(['INVALID_TIME_ZONE']);
  });

  test('resolveOrDefault returns the parsed zone or falls back to America/Sao_Paulo', () => {
    expect(DEFAULT_TIME_ZONE).toBe('America/Sao_Paulo');
    expect(TimeZone.resolveOrDefault('Asia/Tokyo').value).toBe('Asia/Tokyo');
    expect(TimeZone.resolveOrDefault(undefined).value).toBe('America/Sao_Paulo');
    expect(TimeZone.resolveOrDefault(null).value).toBe('America/Sao_Paulo');
    expect(TimeZone.resolveOrDefault('').value).toBe('America/Sao_Paulo');
    expect(TimeZone.resolveOrDefault('+03:00').value).toBe('America/Sao_Paulo');
    expect(TimeZone.resolveOrDefault('Invalid/Zone').value).toBe('America/Sao_Paulo');
  });

  test('localDateOf converts a UTC instant to YYYY-MM-DD in the target time zone', () => {
    const instant = new Date('2026-12-08T01:30:00.000Z');

    // 2026-12-08T01:30Z is 2026-12-07 22:30 in Sao Paulo (UTC-3)
    expect(TimeZone.create('America/Sao_Paulo').localDateOf(instant)).toBe('2026-12-07');
    // 2026-12-08T01:30Z is 2026-12-08 01:30 in UTC
    expect(TimeZone.create('UTC').localDateOf(instant)).toBe('2026-12-08');
    // 2026-12-08T01:30Z is 2026-12-08 10:30 in Tokyo (UTC+9)
    expect(TimeZone.create('Asia/Tokyo').localDateOf(instant)).toBe('2026-12-08');

    const lateUtc = new Date('2026-12-08T20:00:00.000Z');
    // 2026-12-08T20:00Z is 2026-12-09 05:00 in Tokyo (UTC+9)
    expect(TimeZone.create('Asia/Tokyo').localDateOf(lateUtc)).toBe('2026-12-09');
    expect(TimeZone.create('America/Sao_Paulo').localDateOf(lateUtc)).toBe('2026-12-08');
  });

  test('instantOf and localTimeOf convert between wall-clock time and UTC instants', () => {
    const sp = TimeZone.create('America/Sao_Paulo');

    expect(sp.instantOf('2026-12-20', '19:30').instance.toISOString()).toBe('2026-12-20T22:30:00.000Z');
    expect(sp.localTimeOf(new Date('2026-12-20T22:30:00Z'))).toBe('19:30');
    expect(sp.localDateOf(new Date('2026-12-21T01:30:00Z'))).toBe('2026-12-20');
    expect(sp.localTimeOf(new Date('2026-12-21T03:00:00Z'))).toBe('00:00');
  });

  test('instantOf moves a time inside a DST gap forward by the gap', () => {
    const ny = TimeZone.create('America/New_York');

    expect(ny.instantOf('2026-03-08', '02:30').instance.toISOString()).toBe('2026-03-08T07:30:00.000Z');
  });

  test('instantOf takes the earlier instant of a repeated time', () => {
    const lisbon = TimeZone.create('Europe/Lisbon');

    expect(lisbon.instantOf('2026-10-25', '01:30').instance.toISOString()).toBe('2026-10-25T00:30:00.000Z');
  });

  test('instantOf rejects anything but a real YYYY-MM-DD date and an HH:mm 24h time', () => {
    const sp = TimeZone.create('America/Sao_Paulo');

    expect(sp.instantOf('2026-02-30', '19:00').errors).toEqual(['INVALID_LOCAL_DATE_TIME']);
    expect(sp.instantOf('2026-12-20', '24:00').errors).toEqual(['INVALID_LOCAL_DATE_TIME']);
    expect(sp.instantOf('2026-12-20', '7:5').errors).toEqual(['INVALID_LOCAL_DATE_TIME']);
    expect(sp.instantOf('2026-12-20', '19:60').errors).toEqual(['INVALID_LOCAL_DATE_TIME']);
  });
});
