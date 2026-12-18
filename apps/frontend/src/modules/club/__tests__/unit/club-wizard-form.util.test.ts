import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ClubErrors } from '@literaclubs/club';
import ptBR from '../../../../../messages/pt-BR.json';
import { stepBodyOf, validateStep, valuesOfDraft, type ClubWizardValues } from '../../data/club-wizard-form.util';

const DEFAULTS = { timeZone: 'America/Sao_Paulo', timeZoneDetected: true, primaryLanguage: 'pt', countryCode: 'BR' };

function accessValues(memberLimit: string): ClubWizardValues {
  return {
    ...valuesOfDraft(null, DEFAULTS),
    visibility: 'public',
    joinPolicy: 'open',
    rules: 'Respeito acima de tudo.',
    memberLimit,
  };
}

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
});

afterEach(() => {
  document.documentElement.lang = '';
});

describe('the member limit as typed', () => {
  test('pt-BR, en, and es group separators are read as grouping, not as decimals', async () => {
    expect(stepBodyOf('access', accessValues('10.000')).memberLimit).toBe(10000);
    expect(stepBodyOf('access', accessValues('10,000')).memberLimit).toBe(10000);
    expect(stepBodyOf('access', accessValues('1.000')).memberLimit).toBe(1000);
    expect(stepBodyOf('access', accessValues('1,000')).memberLimit).toBe(1000);
    expect(stepBodyOf('access', accessValues(' 1 000 ')).memberLimit).toBe(1000);
    expect(stepBodyOf('access', accessValues('40')).memberLimit).toBe(40);
    expect(stepBodyOf('access', accessValues('  ')).memberLimit).toBeNull();
    expect(await validateStep('access', accessValues('10.000'))).toEqual([]);
    expect(await validateStep('access', accessValues('10,000'))).toEqual([]);
  });

  test.each(['1e3', 'abc', '10,5', '-5', '0x10', '1.5', '1.5.', '10.00'])(
    '"%s" is a field error and is not sent',
    async (typed) => {
      const errors = await validateStep('access', accessValues(typed));
      expect(errors).toEqual([
        { field: 'memberLimit', required: false, message: ptBR.errors[ClubErrors.CLUB_MEMBER_LIMIT_INVALID] },
      ]);
    },
  );
});

describe('identity introVideoUrl serialization', () => {
  test('empty introVideoUrl serializes as null and populated URL trims', () => {
    const empty = valuesOfDraft(null, DEFAULTS);
    expect(stepBodyOf('identity', { ...empty, name: 'Clube' })).toEqual({
      name: 'Clube',
      description: null,
      introVideoUrl: null,
    });
    expect(
      stepBodyOf('identity', { ...empty, name: 'Clube', introVideoUrl: '  https://youtu.be/dQw4w9WgXcQ  ' }),
    ).toEqual({
      name: 'Clube',
      description: null,
      introVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    });
  });
});
