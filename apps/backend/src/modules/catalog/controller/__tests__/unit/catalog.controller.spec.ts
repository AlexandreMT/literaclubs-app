import { CatalogController } from '../../catalog.controller';

describe('CatalogController', () => {
  it('answers the example payload', () => {
    expect(new CatalogController().getExample()).toEqual({
      module: 'catalog',
      message: 'catalog endpoint is working',
    });
  });
});
