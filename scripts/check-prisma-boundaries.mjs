#!/usr/bin/env node
/**
 * Dynamic Prisma module-boundary fitness function:
 *   Rule A (cross-module-relation): no model in <A>.model.prisma may reference a model defined in <B>.model.prisma.
 *   Rule B (cross-module-table-access): no production file in apps/backend/src/modules/<A> may access a Prisma
 *     delegate belonging to <B>: any `.<delegate>.<method>` or `['<delegate>'].<method>` chain (optional chaining
 *     included) on a foreign model's delegate, whatever the receiver.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MODEL_FILE_SUFFIX = '.model.prisma';
const PRISMA_DELEGATE_METHOD = '(?:find\\w*|create\\w*|update\\w*|upsert|delete\\w*|count|aggregate|groupBy)\\b';

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function toDelegateName(modelName) {
  return modelName[0].toLowerCase() + modelName.slice(1);
}

// Receiver-agnostic: matches `.<delegate>.<method>` and `['<delegate>'].<method>` (with optional `?.` links)
// wherever the receiver comes from (prisma.client, this.clientOf(tx), a $transaction callback, an alias, ...).
function delegateAccessPattern(delegate) {
  return new RegExp(
    `(?:\\.\\s*${delegate}\\s*\\??\\.|\\[\\s*['"]${delegate}['"]\\s*\\]\\s*\\??\\.)\\s*${PRISMA_DELEGATE_METHOD}`,
    'g',
  );
}

function stripCommentsPreservingLines(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, '');
}

export function discoverModelOwners(modelsDir) {
  const owners = new Map();
  if (!existsSync(modelsDir)) return owners;

  const files = readdirSync(modelsDir)
    .filter((name) => name.endsWith(MODEL_FILE_SUFFIX))
    .sort();

  for (const fileName of files) {
    const moduleName = fileName.slice(0, -MODEL_FILE_SUFFIX.length);
    const content = stripCommentsPreservingLines(readFileSync(path.join(modelsDir, fileName), 'utf8'));
    for (const match of content.matchAll(/^\s*model\s+([A-Z][A-Za-z0-9_]*)\s*\{/gm)) {
      owners.set(match[1], moduleName);
    }
  }

  return owners;
}

export function checkSchemaRelations(modelsDir, owners, rootDir) {
  const violations = [];
  if (!existsSync(modelsDir)) return violations;

  const files = readdirSync(modelsDir)
    .filter((name) => name.endsWith(MODEL_FILE_SUFFIX))
    .sort();

  for (const fileName of files) {
    const moduleName = fileName.slice(0, -MODEL_FILE_SUFFIX.length);
    const fullPath = path.join(modelsDir, fileName);
    const relPath = toPosix(path.relative(rootDir, fullPath));
    const lines = stripCommentsPreservingLines(readFileSync(fullPath, 'utf8')).split('\n');

    let currentModel = null;
    for (let index = 0; index < lines.length; index += 1) {
      const trimmed = lines[index].trim();
      const modelMatch = trimmed.match(/^model\s+([A-Z][A-Za-z0-9_]*)\s*\{/);
      if (modelMatch) {
        currentModel = modelMatch[1];
        continue;
      }
      if (currentModel && trimmed === '}') {
        currentModel = null;
        continue;
      }
      if (!currentModel || !trimmed || trimmed.startsWith('@@')) continue;

      const fieldMatch = trimmed.match(/^[a-zA-Z_][a-zA-Z0-9_]*\s+([A-Z][A-Za-z0-9_]*)(?:\[\]|\?)?/);
      if (!fieldMatch) continue;

      const referencedModel = fieldMatch[1];
      const owner = owners.get(referencedModel);
      if (owner && owner !== moduleName) {
        violations.push({
          rule: 'cross-module-relation',
          file: relPath,
          line: index + 1,
          message: `Model "${currentModel}" in "${moduleName}" references model "${referencedModel}" owned by "${owner}"`,
        });
      }
    }
  }

  return violations;
}

function listProductionTsFiles(moduleDir) {
  if (!existsSync(moduleDir)) return [];
  return readdirSync(moduleDir, { recursive: true })
    .filter((rel) => {
      const normalized = toPosix(String(rel));
      if (!normalized.endsWith('.ts')) return false;
      if (/(^|\/)__tests__(\/|$)/.test(normalized)) return false;
      if (/\.(?:spec|e2e-spec|test)\.ts$/.test(normalized)) return false;
      return true;
    })
    .sort()
    .map((rel) => path.join(moduleDir, String(rel)));
}

export function checkModuleTableAccess(modulesDir, owners, rootDir) {
  const violations = [];
  if (!existsSync(modulesDir)) return violations;

  const delegateOwner = new Map();
  for (const [modelName, owner] of owners.entries()) {
    delegateOwner.set(toDelegateName(modelName), { modelName, owner });
  }

  const moduleEntries = readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of moduleEntries) {
    const moduleName = entry.name;
    const files = listProductionTsFiles(path.join(modulesDir, moduleName));

    for (const fullPath of files) {
      const relPath = toPosix(path.relative(rootDir, fullPath));
      const content = stripCommentsPreservingLines(readFileSync(fullPath, 'utf8'));

      const hits = [];
      for (const [delegate, target] of delegateOwner.entries()) {
        if (target.owner === moduleName) continue;
        for (const match of content.matchAll(delegateAccessPattern(delegate))) {
          hits.push({ offset: match.index, delegate, target });
        }
      }
      hits.sort((a, b) => a.offset - b.offset);

      for (const { offset, delegate, target } of hits) {
        violations.push({
          rule: 'cross-module-table-access',
          file: relPath,
          line: content.slice(0, offset).split('\n').length,
          message: `Module "${moduleName}" accesses Prisma delegate "${delegate}" (${target.modelName}), owned by "${target.owner}"`,
        });
      }
    }
  }

  return violations;
}

export function checkPrismaBoundaries(rootDir) {
  const modelsDir = path.join(rootDir, 'apps/backend/prisma/models');
  const modulesDir = path.join(rootDir, 'apps/backend/src/modules');
  const owners = discoverModelOwners(modelsDir);
  return [
    ...checkSchemaRelations(modelsDir, owners, rootDir),
    ...checkModuleTableAccess(modulesDir, owners, rootDir),
  ];
}

function main() {
  const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rootDir = process.argv[2] ? path.resolve(process.argv[2]) : defaultRoot;
  const violations = checkPrismaBoundaries(rootDir);

  for (const violation of violations) {
    console.log(`${violation.file}:${violation.line}  ${violation.rule}  ${violation.message}`);
  }

  if (violations.length > 0) {
    console.error(`${violations.length} Prisma boundary violation(s)`);
    process.exitCode = 1;
    return;
  }

  console.log('OK: Prisma schema and module table boundaries are clean.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
