import { describe, expect, test } from 'vitest';
import type { ClubViewDTO } from '@literaclubs/club';
import { clampStep, formatByteSize } from '../../data/club-display.util';

const draftAt = (furthestStep: string) => ({ furthestStep }) as ClubViewDTO;

describe('clampStep', () => {
  test('no draft always shows the first step', () => {
    expect(clampStep(undefined, null)).toBe('identity');
    expect(clampStep('review', null)).toBe('identity');
    expect(clampStep('nonsense', null)).toBe('identity');
  });

  test('a step past the furthest one shows the furthest', () => {
    expect(clampStep('access', draftAt('audience'))).toBe('audience');
    expect(clampStep('colors', draftAt('meetings'))).toBe('meetings');
  });

  test('a step reached is kept, and no step means the furthest', () => {
    expect(clampStep('identity', draftAt('access'))).toBe('identity');
    expect(clampStep('meetings', draftAt('access'))).toBe('meetings');
    expect(clampStep(undefined, draftAt('meetings'))).toBe('meetings');
  });
});

describe('formatByteSize', () => {
  test('writes megabytes and kilobytes in the locale', () => {
    expect(formatByteSize(9437184, 'pt-BR')).toBe('9 MB');
    expect(formatByteSize(5 * 1024 * 1024, 'pt-BR')).toBe('5 MB');
    expect(formatByteSize(1572864, 'pt-BR')).toBe('1,5 MB');
    expect(formatByteSize(2048, 'pt-BR')).toBe('2 KB');
    expect(formatByteSize(512, 'pt-BR')).toBe('512 B');
  });

  test('rounds up, so a file just over the limit never reads as the limit', () => {
    expect(formatByteSize(5 * 1024 * 1024 + 1, 'pt-BR')).toBe('5,1 MB');
    expect(formatByteSize(5 * 1024 * 1024 + 200 * 1024, 'pt-BR')).toBe('5,2 MB');
  });
});
