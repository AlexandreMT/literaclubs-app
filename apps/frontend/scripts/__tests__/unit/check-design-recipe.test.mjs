import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  `cn('a', rounded)`,
  `const label = t('x'); const rounded = 1;`,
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

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../check-design-recipe.mjs');

test('the CLI walks a folder, skips node_modules, and exits 1 on violations', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'recipe-'));
  mkdirSync(path.join(root, 'ui/node_modules'), { recursive: true });
  writeFileSync(path.join(root, 'ui/bad.tsx'), `const a = 'rounded-lg';\n`);
  writeFileSync(path.join(root, 'ui/node_modules/skip.tsx'), `const a = 'rounded-lg';\n`);
  const result = spawnSync('node', [cli, 'ui'], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^ui\/bad\.tsx:1 {2}radius/);
  assert.doesNotMatch(result.stdout, /node_modules/);
});

test('the CLI exits 2 with a one-line error for a missing path', () => {
  const result = spawnSync('node', [cli, 'nope-does-not-exist'], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.equal(result.stderr.trim().split('\n').length, 1);
});
