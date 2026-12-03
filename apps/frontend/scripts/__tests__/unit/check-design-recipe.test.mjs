import assert from 'node:assert/strict';
import test from 'node:test';
import { findViolations } from '../../check-design-recipe.mjs';

const flagged = [
  ['radius', `<div className="rounded-md border" />`],
  ['radius', `cn('h-5 rounded bg-muted')`],
  ['radius', `className="rounded-t-lg"`],
  ['accent-hover', `'hover:bg-accent hover:text-accent-foreground'`],
  ['accent-hover', `'focus:bg-accent'`],
  ['gradient', `'bg-linear-to-r from-card'`],
  ['gradient', `'bg-gradient-to-r'`],
  ['gradient', `'bg-[radial-gradient(circle,red,transparent)]'`],
  ['gradient', `'bg-clip-text text-transparent'`],
  ['font-black', `'text-lg font-black'`],
  ['shadow', `'shadow-md'`],
  ['shadow', `wrapperClassName="shadow-xl"`],
  ['inset-shadow', `'inset-shadow-2xs'`],
  ['ring-offset', `'ring-offset-background'`],
  ['raw-color', `'border-[color-mix(in_oklab,var(--destructive)_45%,var(--border))]'`],
  ['raw-color', `'bg-[#f4eee1]'`],
  ['raw-color', `'text-[oklch(0.5_0.1_70)]'`],
  ['amber-text', `'overline-label text-accent'`],
  ['fixed-locale', `value.toLocaleString('pt-BR')`],
  ['fixed-locale', `new Intl.NumberFormat("en-US").format(n)`],
];

const clean = [
  `const rounded = Math.round(value);`,
  `'size-8 rounded-full border'`,
  `'rounded-sm surface-paper shadow-lift shadow-paper'`,
  `'bg-accent text-accent-foreground'`,
  `'text-ink bg-accent'`,
  `'text-sidebar-accent-foreground bg-sidebar-accent'`,
  `new Intl.NumberFormat(locale).format(value)`,
  `const fallback = '#000000';`,
  `style={{ color: '#0F172A' }}`,
  `'drop-shadow-none'`,
];

for (const [rule, source] of flagged) {
  test(`flags ${rule}: ${source}`, () => {
    assert.deepEqual(
      findViolations(source).map((v) => v.rule),
      [rule],
    );
  });
}

for (const source of clean) {
  test(`passes: ${source}`, () => assert.deepEqual(findViolations(source), []));
}

test('reports the 1-based line', () => {
  assert.equal(findViolations(`const a = 1;\n'rounded-lg'`)[0].line, 2);
});

test('an exemption with a reason on the same line or the line before passes', () => {
  assert.deepEqual(findViolations(`'text-accent' // design-recipe-allow: amber on the dark hero`), []);
  assert.deepEqual(findViolations(`{/* design-recipe-allow: amber on the dark hero */}\n'text-accent'`), []);
});

test('an exemption without a reason, or two lines above, does not pass', () => {
  assert.equal(findViolations(`'text-accent' // design-recipe-allow:`).length, 1);
  assert.equal(findViolations(`// design-recipe-allow: hero\n\n'text-accent'`).length, 1);
});
