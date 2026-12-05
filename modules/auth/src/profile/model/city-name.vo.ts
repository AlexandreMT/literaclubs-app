import { Text } from '@literaclubs/shared';

export const CityNameErrors = { CITY_TOO_SHORT: 'CITY_TOO_SHORT', CITY_TOO_LONG: 'CITY_TOO_LONG' } as const;

export class CityName extends Text {
  protected static override readonly TOO_SHORT: string = CityNameErrors.CITY_TOO_SHORT;
  protected static override readonly TOO_LONG: string = CityNameErrors.CITY_TOO_LONG;
  protected static override readonly DEFAULT_MAX_LENGTH = 100;
}
