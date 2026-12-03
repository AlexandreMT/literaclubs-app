import { describe, expect, test } from 'vitest';
import { AccessErrors } from '@literaclubs/access';
import { PERMISSION_AREAS, PERMISSION_CATALOG, PERMISSION_FLAGS } from '@literaclubs/shared';
import ptBR from '../../../../../messages/pt-BR.json';

type ErrorCode = keyof typeof ptBR.errors;

/** Walks the messages by the dot-separated segments of a key, the way next-intl reads them. */
function at(messages: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, segment) => {
    if (typeof node !== 'object' || node === null) return undefined;
    return (node as Record<string, unknown>)[segment];
  }, messages);
}

function errorText(code: string): unknown {
  return code in ptBR.errors ? ptBR.errors[code as ErrorCode] : undefined;
}

describe('access messages in pt-BR', () => {
  test.each(PERMISSION_CATALOG.map((permission) => permission.key))('%s has a name and a description', (key) => {
    expect(typeof at(ptBR, `access.permissions.${key}.name`)).toBe('string');
    expect(typeof at(ptBR, `access.permissions.${key}.description`)).toBe('string');
  });

  test.each(PERMISSION_AREAS)('area %s has a label', (area) => {
    expect(typeof at(ptBR, `access.areas.${area}`)).toBe('string');
  });

  test.each(PERMISSION_FLAGS)('flag %s has a label', (flag) => {
    expect(typeof at(ptBR, `access.flags.${flag}`)).toBe('string');
  });

  test.each(Object.values(AccessErrors))('error %s is translated', (code) => {
    expect(typeof errorText(code)).toBe('string');
  });
});
