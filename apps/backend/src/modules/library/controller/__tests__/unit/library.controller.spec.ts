import { LibraryController } from '../../library.controller';

describe('LibraryController', () => {
  it('answers the example payload', () => {
    expect(new LibraryController().getExample()).toEqual({
      module: 'library',
      message: 'library endpoint is working',
    });
  });
});
