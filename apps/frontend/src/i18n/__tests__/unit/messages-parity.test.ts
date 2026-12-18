import { APP_LOCALES, type AppLocaleCode } from '@literaclubs/shared';
import { expect, test } from 'vitest';
import en from '../../../../messages/en.json';
import es from '../../../../messages/es.json';
import ptBR from '../../../../messages/pt-BR.json';
import { MESSAGES } from '../../messages';

const CATALOGS: Record<AppLocaleCode, Record<string, unknown>> = {
  'pt-BR': ptBR,
  en,
  es,
};

function collectLeaves(node: unknown, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  if (typeof node === 'string') {
    result.set(prefix, node);
    return result;
  }
  if (typeof node === 'object' && node !== null && !Array.isArray(node)) {
    for (const [key, value] of Object.entries(node)) {
      const next = prefix ? `${prefix}.${key}` : key;
      for (const [leafKey, leafValue] of collectLeaves(value, next)) {
        result.set(leafKey, leafValue);
      }
    }
  }
  return result;
}

/** Collects ICU argument names (`{name}`, `{count, plural, ...}`, `{mustBe, select, ...}`) across nested branches. */
function collectPlaceholders(template: string, names: Set<string>): void {
  let depth = 0;
  let start = -1;

  for (let i = 0; i < template.length; i += 1) {
    const ch = template[i];
    if (ch === '{') {
      if (depth === 0) start = i + 1;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        const inner = template.slice(start, i);
        const firstComma = inner.indexOf(',');
        const argName = (firstComma === -1 ? inner : inner.slice(0, firstComma)).trim();
        if (/^\w+$/.test(argName)) names.add(argName);

        if (firstComma !== -1) {
          const rest = inner.slice(firstComma + 1);
          const secondComma = rest.indexOf(',');
          const kind = (secondComma === -1 ? rest : rest.slice(0, secondComma)).trim();
          if (secondComma !== -1 && (kind === 'plural' || kind === 'select' || kind === 'selectordinal')) {
            const optionsBody = rest.slice(secondComma + 1);
            let branchDepth = 0;
            let branchStart = -1;
            for (let j = 0; j < optionsBody.length; j += 1) {
              const branchChar = optionsBody[j];
              if (branchChar === '{') {
                if (branchDepth === 0) branchStart = j + 1;
                branchDepth += 1;
              } else if (branchChar === '}') {
                branchDepth -= 1;
                if (branchDepth === 0 && branchStart !== -1) {
                  collectPlaceholders(optionsBody.slice(branchStart, j), names);
                  branchStart = -1;
                }
              }
            }
          }
        }
        start = -1;
      }
    }
  }
}

function extractPlaceholders(template: string): string[] {
  const names = new Set<string>();
  collectPlaceholders(template, names);
  return [...names].sort();
}

test('MESSAGES exports every locale in APP_LOCALES', () => {
  expect(Object.keys(MESSAGES).sort()).toEqual([...APP_LOCALES].sort());
});

test('pt-BR, en, and es have identical leaf keys, non-empty strings, and identical placeholders', () => {
  const baseLeaves = collectLeaves(CATALOGS['pt-BR']);
  expect(baseLeaves.has('errors.INVALID_APP_LOCALE')).toBe(true);

  const baseKeys = [...baseLeaves.keys()].sort();

  for (const locale of APP_LOCALES) {
    const leaves = collectLeaves(CATALOGS[locale]);
    const keys = [...leaves.keys()].sort();

    expect(keys, `key mismatch for locale ${locale}`).toEqual(baseKeys);

    for (const key of baseKeys) {
      const value = leaves.get(key)!;
      expect(value.trim().length, `empty string at ${locale}:${key}`).toBeGreaterThan(0);

      if (locale !== 'pt-BR') {
        expect(extractPlaceholders(value), `placeholder mismatch at ${locale}:${key}`).toEqual(
          extractPlaceholders(baseLeaves.get(key)!),
        );
      }
    }
  }
});
