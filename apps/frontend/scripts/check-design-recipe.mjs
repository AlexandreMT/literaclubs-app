import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIRECTION = '(?:t|r|b|l|s|e|tl|tr|bl|br|ss|se|ee|es)';

const rules = [
  {
    id: 'radius',
    patterns: [
      // Sized radii and directional forms; `sm`, `full` and `none` are allowed.
      new RegExp(`(?<![\\w-])rounded(?:-${DIRECTION})?-(?:xs|md|lg|xl|2xl|3xl|4xl)(?![\\w-])`),
      new RegExp(`(?<![\\w-])rounded-${DIRECTION}(?![\\w-])`),
    ],
  },
  {
    id: 'accent-hover',
    patterns: [/(?:hover|focus|focus-visible|active):bg-accent(?![\w-])/],
  },
  {
    id: 'gradient',
    patterns: [/(?<![\w-])bg-linear-/, /(?<![\w-])bg-gradient-/, /gradient\(/, /(?<![\w-])bg-clip-text(?![\w-])/],
  },
  { id: 'font-black', patterns: [/(?<![\w-])font-black(?![\w-])/] },
  {
    id: 'shadow',
    patterns: [/(?<![\w-])shadow-(?!paper(?![\w-])|lift(?![\w-])|none(?![\w-]))[\w[]/],
  },
  { id: 'inset-shadow', patterns: [/(?<![\w-])inset-shadow-/] },
  { id: 'ring-offset', patterns: [/(?<![\w-])ring-offset-/] },
  {
    id: 'raw-color',
    patterns: [/-\[(?:#[0-9a-fA-F]{3,8}|oklch\(|color-mix\()/],
  },
  { id: 'amber-text', patterns: [/(?<![\w-])text-accent(?!-foreground)(?![\w-])/] },
  {
    id: 'fixed-locale',
    patterns: [/(?:toLocale\w*|Intl\.\w+)\(\s*["'`][A-Za-z]{2,3}(?:-[A-Za-z]+)*["'`]/],
  },
];

const exemption = /design-recipe-allow:\s*[A-Za-z]/;

const stringLiteral = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const bareRounded = /(?<![\w-])rounded(?![\w-])/;

function hasBareRounded(line) {
  return (line.match(stringLiteral) ?? []).some((literal) => bareRounded.test(literal));
}

export function findViolations(source) {
  const lines = source.split('\n');
  const violations = [];
  lines.forEach((line, index) => {
    if (exemption.test(line) || (index > 0 && exemption.test(lines[index - 1]))) return;
    for (const rule of rules) {
      if (rule.patterns.some((pattern) => pattern.test(line)) || (rule.id === 'radius' && hasBareRounded(line))) {
        violations.push({ line: index + 1, rule: rule.id, text: line.trim() });
      }
    }
  });
  return violations;
}

function walk(directory) {
  return readdirSync(directory, { recursive: true })
    .filter((file) => /\.tsx?$/.test(file) && !/(^|[\\/])(node_modules|\.next)([\\/]|$)/.test(file))
    .sort()
    .map((file) => path.join(directory, file));
}

function expandTargets(targets) {
  return targets.flatMap((target) => {
    if (!existsSync(target)) {
      console.error(`check-design-recipe: no such file or folder: ${target}`);
      process.exit(2);
    }
    return statSync(target).isDirectory() ? walk(target) : [target];
  });
}

function main() {
  const defaultDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
  const targets = process.argv.length > 2 ? process.argv.slice(2) : [defaultDir];
  const files = expandTargets(targets);
  let count = 0;
  for (const file of files) {
    const relative = path.relative(process.cwd(), path.resolve(file));
    for (const violation of findViolations(readFileSync(file, 'utf8'))) {
      console.log(`${relative}:${violation.line}  ${violation.rule}  ${violation.text}`);
      count += 1;
    }
  }
  if (count > 0) {
    console.error(`${count} design-recipe violation(s)`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
