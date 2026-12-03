import { getModuleName } from '../..';

describe('getModuleName', () => {
  it('returns module name', () => {
    expect(getModuleName()).toBe('access');
  });
});
