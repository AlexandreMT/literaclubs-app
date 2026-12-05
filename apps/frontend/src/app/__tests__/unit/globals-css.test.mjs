import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compile } from 'tailwindcss';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(new URL('../../globals.css', import.meta.url), 'utf8');

const css = await (async () => {
  const compiler = await compile(source, {
    base: here,
    loadStylesheet: async (id, base) => {
      if (id === 'tailwindcss') {
        const path = require.resolve('tailwindcss/index.css');
        return { path, base: dirname(path), content: readFileSync(path, 'utf8') };
      }
      throw new Error(`Unexpected stylesheet import: ${id} from ${base}`);
    },
  });
  return compiler.build([
    'surface-paper',
    'hero-veil',
    'shadow-lift',
    'notice-error',
    'border-destructive/45',
    'profile-cover',
    'section-open',
  ]);
})();

/** Every `selector { block }` pair, flattened out of nested at-rules. */
function rules(text) {
  const found = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const match of text.matchAll(pattern)) {
    found.push({ selector: match[1].trim(), block: match[2] });
  }
  return found;
}

/** Declaration block (nested at-rules included) of the first rule whose selector starts with `selector`. */
function rule(text, selector) {
  const pattern = new RegExp(`(^|[{};]\\s*)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^{]*\\{`);
  const start = text.match(pattern);
  assert.ok(start, `no rule starting with ${selector}`);
  const open = start.index + start[0].length;
  let depth = 1;
  let end = open;
  while (depth > 0 && end < text.length) {
    if (text[end] === '{') depth += 1;
    if (text[end] === '}') depth -= 1;
    end += 1;
  }
  return text.slice(open, end - 1);
}

function cssRuleWith(text, selector, declaration) {
  return rules(text).some((r) => r.selector.includes(selector) && r.block.includes(declaration));
}

test('surface-paper sets width and style but no colour, so tone borders win', () => {
  const block = rule(css, '.surface-paper');
  assert.match(block, /border-width:\s*1px/);
  assert.doesNotMatch(block, /border-color|border:\s/);
});

test('hero-veil draws the hero gradient', () => {
  assert.match(rule(css, '.hero-veil'), /background-image:\s*var\(--gradient-hero\)/);
});

test('shadow-lift maps to the token', () => {
  assert.match(rule(css, '.shadow-lift'), /var\(--shadow-lift\)/);
});

test('tokens from the guide', () => {
  assert.match(css, /--shadow-lift:\s*0 24px 60px -32px oklch\(0\.203 0\.006 70 \/ 55%\)/);
  assert.match(css, /--gradient-hero:\s*linear-gradient\(\s*180deg/);
});

test('notice-error mixes destructive into border and card', () => {
  const block = rule(css, '.notice-error');
  assert.match(block, /color-mix\(in oklab,\s*var\(--destructive\) 45%,\s*var\(--border\)\)/);
  assert.match(block, /color-mix\(in oklab,\s*var\(--destructive\) 6%,\s*var\(--card\)\)/);
});

test('text selection is wine', () => {
  assert.match(rule(css, '::selection'), /var\(--wine\)/);
});

test('clickable controls get the hand', () => {
  for (const s of [
    'button:not(:disabled)',
    "[role='tab']",
    "[role='menuitem']",
    "[role='option']",
    'summary',
    'select',
    "input[type='checkbox']",
    'label:has(',
  ]) {
    assert.ok(cssRuleWith(css, s, 'cursor: pointer'), s);
  }
});

test('disabled native controls and their labels do not', () => {
  for (const s of ['input:disabled', 'select:disabled', 'label:has(input:disabled)']) {
    assert.ok(cssRuleWith(css, s, 'cursor: not-allowed'), s);
  }
});

test('sonner toast gets readable description, close hover and visible focus on ink', () => {
  assert.ok(cssRuleWith(source, "[data-sonner-toast][data-styled='true'] [data-description]", 'var(--background)'));
  assert.ok(cssRuleWith(source, '[data-close-button]:hover', 'var(--ink)'));
  assert.ok(cssRuleWith(source, '[data-close-button]:focus-visible', 'outline: 2px solid var(--background)'));
  assert.ok(cssRuleWith(source, '[data-button]:focus-visible', 'outline-offset: 2px'));
});

test('profile-cover draws the mockup cover: ink stripes over a primary-to-ink gradient', () => {
  const block = rule(css, '.profile-cover');
  assert.match(block, /repeating-linear-gradient\(90deg/);
  assert.match(block, /linear-gradient\(160deg,\s*var\(--primary\)/);
});

test('section-open lifts the section and tints its border, after surface-paper so its shadow wins', () => {
  const block = rule(css, '.section-open');
  assert.match(block, /box-shadow:\s*var\(--shadow-lift\)/);
  assert.match(block, /color-mix\(in oklab,\s*var\(--primary\) 40%,\s*var\(--border\)\)/);
  assert.ok(css.indexOf('.surface-paper {') < css.indexOf('.section-open {'));
});
