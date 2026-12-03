#!/usr/bin/env node
/**
 * Syncs Claude Code path-scoped rules from `.claude/rules/**\/*.md` into
 * Antigravity flat workspace rules in `.agents/rules/*.md`.
 *
 * Usage:
 *   node .agents/scripts/sync-claude-rules.mjs          # generate / update rules
 *   node .agents/scripts/sync-claude-rules.mjs --check  # exit 1 if out of sync
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const SOURCE_DIR = path.join(ROOT_DIR, '.claude', 'rules');
const TARGET_DIR = path.join(ROOT_DIR, '.agents', 'rules');
const GENERATED_MARKER_PREFIX = '<!-- Generated from .claude/rules/';
const MAX_RULE_BYTES = 24_000;

async function listMarkdownFiles(dir, baseDir = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listMarkdownFiles(fullPath, baseDir)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(path.relative(baseDir, fullPath).split(path.sep).join('/'));
    }
  }

  return files.sort();
}

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function stripInlineYamlComment(raw) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && raw[i - 1] !== '\\') {
      inDouble = !inDouble;
    } else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(raw[i - 1]))) {
      return raw.slice(0, i).trim();
    }
  }
  return raw.trim();
}

function parseFrontmatter(content, relPath) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { title: '', paths: [], body: content };
  }

  const [, rawFm, body] = match;
  const lines = rawFm.split(/\r?\n/);
  let title = '';
  const paths = [];
  let inPathsList = false;

  for (const line of lines) {
    if (/^\s*$/.test(line) || /^\s*#/.test(line)) {
      continue;
    }

    if (inPathsList) {
      const itemMatch = line.match(/^\s*-\s+(.+)$/);
      if (itemMatch) {
        const cleaned = stripInlineYamlComment(itemMatch[1]);
        if (cleaned) paths.push(unquoteYamlScalar(cleaned));
        continue;
      }
      if (/^\S/.test(line)) {
        inPathsList = false;
      } else {
        throw new Error(`Unsupported nested frontmatter line in .claude/rules/${relPath}: ${line}`);
      }
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kvMatch) {
      throw new Error(`Could not parse frontmatter line in .claude/rules/${relPath}: ${line}`);
    }

    const [, key, rawValue] = kvMatch;
    const value = stripInlineYamlComment(rawValue);

    if (key === 'title') {
      title = unquoteYamlScalar(value);
    } else if (key === 'paths') {
      if (!value) {
        inPathsList = true;
      } else if (value.startsWith('[') && value.endsWith(']')) {
        const inner = value.slice(1, -1).trim();
        if (inner) {
          for (const part of inner.split(',')) {
            const item = unquoteYamlScalar(part);
            if (item) paths.push(item);
          }
        }
      } else {
        paths.push(unquoteYamlScalar(value));
      }
    }
  }

  return { title, paths, body: body.replace(/^\r?\n+/, '') };
}

function expandBraces(pattern) {
  const match = pattern.match(/\{([^{}]+)\}/);
  if (!match) return [pattern];

  const prefix = pattern.slice(0, match.index);
  const suffix = pattern.slice(match.index + match[0].length);
  const alternatives = match[1].split(',').map((item) => item.trim());
  const expanded = [];

  for (const alt of alternatives) {
    expanded.push(...expandBraces(`${prefix}${alt}${suffix}`));
  }

  return expanded;
}

function toAntigravityGlobs(claudePaths) {
  const result = [];
  const seen = new Set();

  for (const rawPattern of claudePaths) {
    for (const expanded of expandBraces(rawPattern)) {
      const normalized = expanded.startsWith('**/') || expanded.startsWith('/') ? expanded : `**/${expanded}`;
      if (!seen.has(normalized)) {
        seen.add(normalized);
        result.push(normalized);
      }
    }
  }

  return result;
}

function toFlatFileName(relPath) {
  return relPath.replace(/\//g, '-');
}

function formatYamlString(value) {
  if (!value.includes("'") && !/[\r\n\t\\]/.test(value)) {
    return `'${value}'`;
  }
  return JSON.stringify(value);
}

function renderAntigravityRule(relPath, parsed) {
  const frontmatterLines = ['---'];

  if (parsed.paths.length === 0) {
    frontmatterLines.push('trigger: always_on');
  } else {
    const globs = toAntigravityGlobs(parsed.paths);
    frontmatterLines.push('trigger: glob');
    frontmatterLines.push(`globs: ${formatYamlString(globs.join(', '))}`);
    if (parsed.title) {
      frontmatterLines.push(`description: ${formatYamlString(parsed.title)}`);
    }
  }

  frontmatterLines.push('---');

  const marker = `${GENERATED_MARKER_PREFIX}${relPath} by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->`;
  const normalizedBody = parsed.body.endsWith('\n') ? parsed.body : `${parsed.body}\n`;

  return `${frontmatterLines.join('\n')}\n\n${marker}\n\n${normalizedBody}`;
}

async function main() {
  const checkOnly = process.argv.includes('--check');
  const sourceFiles = await listMarkdownFiles(SOURCE_DIR);
  const expectedFiles = new Map();

  for (const relPath of sourceFiles) {
    const targetName = toFlatFileName(relPath);
    if (expectedFiles.has(targetName)) {
      throw new Error(`Flat rule name collision for "${targetName}" from ".claude/rules/${relPath}"`);
    }

    const raw = await fs.readFile(path.join(SOURCE_DIR, relPath), 'utf8');
    const parsed = parseFrontmatter(raw, relPath);
    const rendered = renderAntigravityRule(relPath, parsed);
    const byteLength = Buffer.byteLength(rendered, 'utf8');

    if (byteLength > MAX_RULE_BYTES) {
      throw new Error(
        `Generated rule ".agents/rules/${targetName}" is ${byteLength} bytes, exceeding Antigravity's ${MAX_RULE_BYTES}-byte limit.`,
      );
    }

    expectedFiles.set(targetName, rendered);
  }

  if (!checkOnly) {
    await fs.mkdir(TARGET_DIR, { recursive: true });
  }

  let existingEntries = [];
  try {
    existingEntries = await fs.readdir(TARGET_DIR, { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const staleFiles = [];
  for (const entry of existingEntries) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    if (expectedFiles.has(entry.name)) continue;

    const currentContent = await fs.readFile(path.join(TARGET_DIR, entry.name), 'utf8');
    if (currentContent.includes(GENERATED_MARKER_PREFIX)) {
      staleFiles.push(entry.name);
    }
  }

  const changedFiles = [];
  for (const [targetName, rendered] of expectedFiles.entries()) {
    const targetPath = path.join(TARGET_DIR, targetName);
    let current = null;
    try {
      current = await fs.readFile(targetPath, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    if (current !== rendered) {
      changedFiles.push(targetName);
      if (!checkOnly) {
        await fs.writeFile(targetPath, rendered, 'utf8');
      }
    }
  }

  if (!checkOnly) {
    for (const stale of staleFiles) {
      await fs.unlink(path.join(TARGET_DIR, stale));
    }
  }

  if (checkOnly) {
    if (changedFiles.length > 0 || staleFiles.length > 0) {
      if (changedFiles.length > 0) {
        console.error(`Out of sync (${changedFiles.length}): ${changedFiles.join(', ')}`);
      }
      if (staleFiles.length > 0) {
        console.error(`Stale generated rules (${staleFiles.length}): ${staleFiles.join(', ')}`);
      }
      console.error('Run: node .agents/scripts/sync-claude-rules.mjs');
      process.exit(1);
    }
    console.log(`OK: ${expectedFiles.size} Antigravity rules are in sync with .claude/rules/.`);
    return;
  }

  console.log(
    `Synced ${expectedFiles.size} rules to .agents/rules/ (written: ${changedFiles.length}, removed: ${staleFiles.length}).`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
