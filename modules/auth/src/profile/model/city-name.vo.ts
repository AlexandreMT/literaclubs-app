import { Text } from '@literaclubs/shared';

export class CityName extends Text {
  protected static override readonly TOO_SHORT: string = 'CITY_TOO_SHORT';
  protected static override readonly TOO_LONG: string = 'CITY_TOO_LONG';
  protected static override readonly DEFAULT_MAX_LENGTH = 100;
}
