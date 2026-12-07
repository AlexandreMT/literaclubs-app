import { ExternalProvider } from '../../../../record';
import { Work, WorkProps } from '../../work.entity';

const AUTHOR_A = '11111111-1111-4111-8111-111111111111';
const EDITION = '22222222-2222-4222-8222-222222222222';

function props(overrides: Partial<WorkProps> = {}): WorkProps {
  return {
    title: 'O Alienista',
    authorIds: [AUTHOR_A],
    externalRefs: [],
    reviewStatus: 'unreviewed',
    source: { provider: 'manual' },
    ...overrides,
  };
}

describe('Work', () => {
  test('a work without authors fails with WORK_AUTHOR_REQUIRED', () =>
    expect(Work.tryCreate(props({ authorIds: [] })).errors).toEqual(['WORK_AUTHOR_REQUIRED']));

  test('21 authors fail with WORK_AUTHORS_TOO_MANY', () => {
    const ids = Array.from({ length: 21 }, (_, i) => `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`);
    expect(Work.tryCreate(props({ authorIds: ids })).errors).toEqual(['WORK_AUTHORS_TOO_MANY']);
  });

  test('a repeated author id is kept once', () =>
    expect(Work.tryCreate(props({ authorIds: [AUTHOR_A, AUTHOR_A] })).instance.authorIds).toEqual([AUTHOR_A]));

  test('a 501-character title fails with WORK_TITLE_TOO_LONG', () =>
    expect(Work.tryCreate(props({ title: 'a'.repeat(501) })).errors).toEqual(['WORK_TITLE_TOO_LONG']));

  test('a title with no letters or digits fails with WORK_TITLE_TOO_SHORT', () =>
    expect(Work.tryCreate(props({ title: '???' })).errors).toEqual(['WORK_TITLE_TOO_SHORT']));

  test('a blank title fails with WORK_TITLE_TOO_SHORT', () =>
    expect(Work.tryCreate(props({ title: ' ' })).errors).toEqual(['WORK_TITLE_TOO_SHORT']));

  test('derives the normalized title', () =>
    expect(Work.tryCreate(props()).instance.normalizedTitle).toBe('alienista'));

  test('an invalid review status fails with REVIEW_STATUS_INVALID', () =>
    expect(Work.tryCreate(props({ reviewStatus: 'maybe' })).errors).toEqual(['REVIEW_STATUS_INVALID']));

  test('an invalid original language fails', () =>
    expect(Work.tryCreate(props({ originalLanguage: 'por' })).errors).toEqual(['INVALID_LANGUAGE_CODE']));

  test('an external ref needs a known provider and an id', () => {
    const bad = { provider: 'nope' as ExternalProvider, externalId: 'x' };
    expect(Work.tryCreate(props({ externalRefs: [bad] })).errors).toEqual(['EXTERNAL_PROVIDER_INVALID']);
    const blank = { provider: ExternalProvider.OPEN_LIBRARY, externalId: ' ' };
    expect(Work.tryCreate(props({ externalRefs: [blank] })).errors).toEqual(['EXTERNAL_ID_INVALID']);
  });

  test('addExternalRef twice with the same ref keeps one', () => {
    const ref = { provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1W' };
    const once = Work.tryCreate(props()).instance.addExternalRef(ref).instance;
    const twice = once.addExternalRef(ref);
    expect(twice.instance).toBe(once);
    expect(twice.instance.externalRefs).toEqual([ref]);
  });

  test('withDefaultEdition sets the edition and validates it', () => {
    const work = Work.tryCreate(props()).instance;
    expect(work.withDefaultEdition(EDITION).instance.defaultEditionId).toBe(EDITION);
    expect(work.withDefaultEdition('nope').errors).toEqual(['INVALID_ID']);
    expect(work.defaultEditionId).toBeUndefined();
  });
});
