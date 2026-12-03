---
name: create-rule
description: Use when you or an implementation agent hit a gap or a repeated mistake that a standing convention would prevent — especially whenever you catch yourself saying "You're absolutely right, I should have done it differently" — so a `.claude/rules` file (synced to `.agents/rules`) stops it from happening again.
---

# Create Rule

## Overview

A rule is a small file whose canonical source lives in `.claude/rules/` and is synced to `.agents/rules/` for Antigravity via `node .agents/scripts/sync-claude-rules.mjs`. It fixes one behavior with a contrastive pair: the Incorrect code an agent really produces, and the Correct code next to it. Rules are constraints; a multi-step procedure belongs in a skill, and broad project context belongs in `CLAUDE.md` / `GEMINI.md`.

|       | Rule (`.claude/rules/` -> `.agents/rules/`) | Skill (`.claude/skills/` / `.agents/skills/`) | `CLAUDE.md` / `GEMINI.md` |
| ----- | ------------------------------------------- | --------------------------------------------- | ------------------------- |
| Loads | Every session, or on matching globs         | When triggered                                | Every session             |
| Holds | One convention, Incorrect vs Correct        | A workflow and its scripts                    | Project overview          |
| Size  | 50–200 words plus two code blocks           | As needed                                     | Short                     |

## When to Create One

Create a rule when an agent did X and should have done Y, the right and wrong forms can be shown in code, and the convention applies beyond the current task. Do not create one for a one-off instruction, a procedure, or anything a script or test can enforce (fix the script instead).

## File Shape (canonical source in `.claude/rules/`)

````markdown
---
title: Short Rule Name Stating the Convention
impact: HIGH # CRITICAL | HIGH | MEDIUM | LOW
paths: # leave out only for rules that apply to every file
  - 'modules/*/src/**/use-case/*.use-case.ts'
---

# Short Rule Name Stating the Convention

What the rule requires and why it matters, in 1–3 sentences.

## Incorrect

One line on what is wrong.

```ts
// the code an agent really writes
```

## Correct

One line on what changed.

```ts
// the same code, fixed
```

## Reference (example paths)

- `modules/<module>/src/...`
````

Write the canonical file in `.claude/rules/` using `title`, `impact`, and `paths`. `impact`: CRITICAL for data loss or security holes, HIGH for broken behavior, MEDIUM for quality and maintainability, LOW for style.

Then run `node .agents/scripts/sync-claude-rules.mjs`. The sync script flattens subfolders (`backend/foo.md` -> `.agents/rules/backend-foo.md`) and converts the frontmatter for Antigravity:

- No `paths:` -> `trigger: always_on`
- With `paths:` -> `trigger: glob`, `globs: "..."` (comma-separated, workspace-relative paths prefixed with `**/`, `{ts,tsx}` braces expanded), and `description` from `title`.

Good examples in this repository: `.claude/rules/domain/use-case-small-steps.md`, `.claude/rules/naming.md` (and their synced mirrors in `.agents/rules/`).

## Writing the Pair

- **Incorrect** is the mistake you observed, or what an agent writes when the rule is absent, never contrived or broken code. Take it from the session that triggered the rule.
- **Correct** is the same code with the minimal change. If the fix also changes unrelated code, the reader cannot see which part is the lesson.
- **Description**: when the mistake is the _shape_ of the output (a long method, a missing decorator, a file in the wrong folder), state the shape the code must have as a recipe ("`execute` calls one private method per step"). A bare "don't do X" invites "X, except here". For a rule agents know but skip under pressure, add the reason the shortcut breaks.
- One concept per file. Code blocks under ~20 lines each.

## Templates in the Kit

When the repository is the starter kit itself (it has `scripts/kit-hygiene.test.mjs`), rules are templates that `/new-project` renders into each project:

- Write the shared kernel's package as `__NAMESPACE__/shared`, never a concrete `@name/shared`.
- Wrap text that depends on the auth answer in `<!-- if:auth=jwt -->` … `<!-- endif -->` and `<!-- if:auth=none -->` … `<!-- endif -->`. A rule that assumes a logged-in user needs a `none` variant, or the whole file is jwt-only (like `backend/controller-auth.md`, which `/new-project` deletes for `none`; register a new jwt-only file in `new-project/scripts/render-project-files.mjs`).
- Example paths name the generated layout (`apps/backend/src/modules/<module>/controller/...`), and the scaffolds in `.claude/skills/` must already follow the rule: a template that contradicts a rule teaches the opposite. Fix the template, or change the rule, in the same change.

In a generated project, write concrete names and only the variant that project uses.

## Process

1. **State the gap**: "The agent does X; it should do Y", with the code that showed it.
2. **Check for overlap**: `ls -R .claude/rules` and grep the topic. If a rule already covers it, update that rule instead of adding a second one.
3. **Pick the scope**: the narrowest `paths` globs that match the files where the mistake happens (brace expansion like `src/**/*.{ts,tsx}` is supported in `.claude/rules/` and expanded automatically for Antigravity by the sync script).
4. **Write the pair first**, then the title and description, saving to `.claude/rules/<group>/<name>.md` (or `.claude/rules/<name>.md` for cross-cutting rules).
5. **Sync to Antigravity**: run `node .agents/scripts/sync-claude-rules.mjs` so `.agents/rules/` is created/updated and verify with `node .agents/scripts/sync-claude-rules.mjs --check`.
6. **Check it**: one concept, a plausible Incorrect, a minimal Correct, description within budget (each rule file must stay under Antigravity's 24 KB cap), globs that match the intended files, no conflict with `CLAUDE.md`, `GEMINI.md`, or another rule's examples (examples in other rules must not show the pattern this rule forbids).
7. **Approval**: when a user is in the conversation, show the rule and iterate until they approve it. When you run as a subagent with no user to ask, stop after step 6 and report the rule's paths (both `.claude/rules/...` and `.agents/rules/...`) and the gap it closes to the agent that dispatched you.

## How Antigravity and Claude Code Load Rules

- **Antigravity**: scans `.agents/rules/*.md` one level deep (flat files). Rules with `trigger: always_on` load every turn (sharing a 20,000-token budget); rules with `trigger: glob` load when interacting with matching files (`globs` matches full paths, hence the `**/` prefix). Each rule file is capped at 24 KB.
- **Claude Code**: scans `.claude/rules/**/*.md` recursively; subfolders (`domain/`, `backend/`, `frontend/`) are for grouping, rules without `paths` load at launch, and rules with `paths` load when reading matching files.
- Never hand-edit generated files in `.agents/rules/`; always edit `.claude/rules/` and run `node .agents/scripts/sync-claude-rules.mjs` so both agents stay in sync.
