import { AuthController } from '../../auth.controller';

describe('AuthController', () => {
  it('answers the example payload', () => {
    expect(new AuthController().getExample()).toEqual({
      module: 'auth',
      message: 'auth endpoint is working',
    });
  });
});
