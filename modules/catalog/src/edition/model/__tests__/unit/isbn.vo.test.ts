import { Isbn } from '../../isbn.vo';

describe('Isbn', () => {
  test.each([
    ['978-0-306-40615-7', '9780306406157', '0306406152'],
    ['0306406152', '9780306406157', '0306406152'],
    ['0 8044 2957 x', '9780804429573', '080442957X'],
    ['9791000000008', '9791000000008', undefined],
  ])('%s → %s / %s', (raw, isbn13, isbn10) => {
    const isbn = Isbn.tryCreate(raw).instance;
    expect(isbn.isbn13).toBe(isbn13);
    expect(isbn.isbn10).toBe(isbn10);
  });

  test.each(['9780306406158', '0306406153', '12345', '', 'ISBN9780306406157', '9770306406150'])(
    '%s is INVALID_ISBN',
    (raw) => expect(Isbn.tryCreate(raw).errors).toEqual(['INVALID_ISBN']),
  );

  test.each([
    ['9788535902778', true],
    ['8535902775', true],
    ['9786500000016', true],
    ['9780306406157', false],
  ])('%s isBrazilian = %s', (raw, expected) => expect(Isbn.tryCreate(raw).instance.isBrazilian).toBe(expected));
});
