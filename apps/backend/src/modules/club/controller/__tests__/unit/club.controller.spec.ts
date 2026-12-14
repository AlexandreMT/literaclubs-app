import { ClubController } from '../../club.controller';

describe('ClubController', () => {
  it('answers the example payload', () => {
    expect(new ClubController().getExample()).toEqual({
      module: 'club',
      message: 'club endpoint is working',
    });
  });
});
