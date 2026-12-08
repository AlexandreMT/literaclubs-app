import { GamificationController } from '../../gamification.controller';

describe('GamificationController', () => {
  it('answers the example payload', () => {
    expect(new GamificationController().getExample()).toEqual({
      module: 'gamification',
      message: 'gamification endpoint is working',
    });
  });
});
