import { RecordSource } from '../../record-source.vo';

describe('RecordSource', () => {
  test('an external source needs its id', () =>
    expect(RecordSource.tryCreate({ provider: 'open_library' }).errors).toEqual(['RECORD_SOURCE_INVALID']));
  test('a manual source has no id', () =>
    expect(RecordSource.tryCreate({ provider: 'manual', externalId: 'x' }).errors).toEqual(['RECORD_SOURCE_INVALID']));
  test('an unknown provider fails', () =>
    expect(RecordSource.tryCreate({ provider: 'google_books', externalId: 'x' }).errors).toEqual([
      'RECORD_SOURCE_INVALID',
    ]));
  test('keeps provider and trimmed id', () =>
    expect(RecordSource.tryCreate({ provider: 'open_library', externalId: ' OL1M ' }).instance.value).toEqual({
      provider: 'open_library',
      externalId: 'OL1M',
    }));
});
