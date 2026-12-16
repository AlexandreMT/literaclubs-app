import { DisplayedShelf, GetShelfStatus, ReadingStatus, type ShelfStatusDTO } from '../../../../index';
import { FakeShelfStatusQuery } from '../mock/fake-shelf-status.query';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const WORK_ID = '22222222-2222-4222-8222-222222222221';
const BOOK_ID = '33333333-3333-4333-8333-333333333331';

describe('GetShelfStatus', () => {
  let query: FakeShelfStatusQuery;
  let useCase: GetShelfStatus;

  beforeEach(() => {
    query = new FakeShelfStatusQuery();
    useCase = new GetShelfStatus(query);
  });

  test('returns null when the book was never added', async () => {
    const result = await useCase.execute({ accountId: ACCOUNT_ID, workId: WORK_ID });

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
    expect(query.calls).toEqual([{ accountId: ACCOUNT_ID, workId: WORK_ID }]);
  });

  test('returns the status the query found', async () => {
    const status: ShelfStatusDTO = {
      bookId: BOOK_ID,
      displayedShelf: DisplayedShelf.READING,
      reading: { status: ReadingStatus.READING, progressPercent: 34, updatedAt: '2026-12-01T10:00:00.000Z' },
    };
    query.status = status;

    const result = await useCase.execute({ accountId: ACCOUNT_ID, workId: WORK_ID });

    expect(result.instance).toEqual(status);
  });

  test('rejects an invalid id without querying', async () => {
    const badWork = await useCase.execute({ accountId: ACCOUNT_ID, workId: 'nope' });
    const badAccount = await useCase.execute({ accountId: '', workId: WORK_ID });

    expect(badWork.errors).toContain('INVALID_ID');
    expect(badAccount.errors).toContain('INVALID_ID');
    expect(query.calls).toEqual([]);
  });

  test('propagates a query failure', async () => {
    query.failWith = 'UNEXPECTED_ERROR';

    const result = await useCase.execute({ accountId: ACCOUNT_ID, workId: WORK_ID });

    expect(result.errors).toEqual(['UNEXPECTED_ERROR']);
  });
});
