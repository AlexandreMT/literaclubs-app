import { expect, test } from 'vitest';
import ptBR from '../../../../messages/pt-BR.json';
import { pickClientMessages } from '../../messages';

test('the site header messages reach client components, the landing and footer stay on the server', () => {
  const picked = pickClientMessages(ptBR);

  expect('siteHeader' in picked).toBe(true);
  expect('dashboard' in picked).toBe(true);
  expect('admin' in picked).toBe(true);
  expect('navigation' in picked).toBe(false);
  expect('landing' in picked).toBe(false);
  expect('siteFooter' in picked).toBe(false);
});

test('profile messages reach client components', () => {
  expect('profile' in pickClientMessages(ptBR)).toBe(true);
});

test('library messages reach client components', () => {
  expect('library' in pickClientMessages(ptBR)).toBe(true);
});

test('catalog messages reach client components', () => {
  expect('catalog' in pickClientMessages(ptBR)).toBe(true);
});

test('goals messages reach client components', () => {
  expect('goals' in pickClientMessages(ptBR)).toBe(true);
});

test('club messages reach client components', () => {
  expect('club' in pickClientMessages(ptBR)).toBe(true);
});
