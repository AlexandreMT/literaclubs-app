import { COUNTRY_CODES } from '@literaclubs/shared';
import { expect, test } from 'vitest';
import { countryOptions, initialsOf, languageOptions, languagesListOf, placeOf } from '../../data/profile-display.util';

test.each([
  ['Helena Duarte', 'HD'],
  ['maria da silva souza', 'MS'],
  ['Prince', 'P'],
  ['  Ana   Lúcia  ', 'AL'],
])('initialsOf(%p) = %p', (name, initials) => {
  expect(initialsOf(name)).toBe(initials);
});

test('placeOf omits what is empty', () => {
  expect(placeOf({ city: 'Belo Horizonte', countryCode: 'BR' }, 'pt-BR')).toBe('Belo Horizonte, Brasil');
  expect(placeOf({ city: null, countryCode: 'BR' }, 'pt-BR')).toBe('Brasil');
  expect(placeOf({ city: 'Belo Horizonte', countryCode: null }, 'pt-BR')).toBe('Belo Horizonte');
  expect(placeOf({ city: null, countryCode: null }, 'pt-BR')).toBeNull();
});

test('languagesListOf joins with "e"', () => {
  expect(languagesListOf(['pt', 'es'], 'pt-BR')).toBe('português e espanhol');
  expect(languagesListOf(['pt', 'es', 'en'], 'pt-BR')).toBe('português, espanhol e inglês');
  expect(languagesListOf([], 'pt-BR')).toBe('');
});

test('countryOptions lists every code, sorted by pt-BR name', () => {
  const options = countryOptions('pt-BR');
  expect(options).toHaveLength(249);
  expect(options).toHaveLength(COUNTRY_CODES.length);
  const labels = options.map((option) => option.label);
  expect(labels.indexOf('África do Sul')).toBeLessThan(labels.indexOf('Brasil'));
  expect(options.find((option) => option.value === 'BR')?.label).toBe('Brasil');
});

test('languageOptions names each language in pt-BR, sorted, starting with a capital', () => {
  const options = languageOptions('pt-BR');
  expect(options.find((option) => option.value === 'es')?.label).toBe('Espanhol');
  const labels = options.map((option) => option.label);
  expect(labels.indexOf('Alemão')).toBeLessThan(labels.indexOf('Português'));
});
