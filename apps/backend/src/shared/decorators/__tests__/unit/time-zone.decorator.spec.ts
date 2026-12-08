import { extractTimeZoneHeader } from '../../time-zone.decorator';

describe('extractTimeZoneHeader', () => {
  test('returns trimmed header value when present as a string', () => {
    expect(extractTimeZoneHeader({ 'x-time-zone': '  Asia/Tokyo  ' })).toBe(
      'Asia/Tokyo',
    );
  });

  test('returns the first non-empty entry when header is an array', () => {
    expect(
      extractTimeZoneHeader({
        'x-time-zone': ['  ', 'Europe/Lisbon', 'UTC'],
      }),
    ).toBe('Europe/Lisbon');
  });

  test('returns undefined when missing or blank', () => {
    expect(extractTimeZoneHeader(undefined)).toBeUndefined();
    expect(extractTimeZoneHeader({})).toBeUndefined();
    expect(extractTimeZoneHeader({ 'x-time-zone': '   ' })).toBeUndefined();
    expect(extractTimeZoneHeader({ 'x-time-zone': [] })).toBeUndefined();
  });
});
