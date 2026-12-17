---
trigger: glob
globs: '**/apps/frontend/src/modules/**/*.tsx, **/apps/frontend/src/shared/components/ui/**'
description: 'A Component Two Frontend Modules Need Moves to shared/components/ui'
---

<!-- Generated from .claude/rules/frontend/shared-ui-component.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# A Component Two Frontend Modules Need Moves to `shared/components/ui`

A frontend module never imports another (`module-boundaries.md`). When a second module needs a presentational component that lives in a module (a cover, a badge, a rating) and the component imports nothing from a business domain (no `@literaclubs/*` other than `@literaclubs/shared`, no module data or actions), move the file with `git mv` to `apps/frontend/src/shared/components/ui/`, update every import, and drop it from the old module's barrel. Never copy it: two copies drift, and the next fix lands in one. A component that needs domain types, data or actions stays in its module, and the screen that needs both modules composes them in `apps/frontend/src/app/**/_compose/`.

## Incorrect

The club module copies the library's cover to avoid the cross-module import.

```text
apps/frontend/src/modules/library/components/book-cover.component.tsx
apps/frontend/src/modules/club/components/club-book-cover.component.tsx   // copy
```

## Correct

One file in shared UI, imported by both modules.

```text
apps/frontend/src/shared/components/ui/book-cover.component.tsx
  ← modules/library/components/reading-card.component.tsx
  ← modules/club/components/club-reading-header.component.tsx
```

## Reference (example paths)

- `apps/frontend/src/shared/components/ui/book-cover.component.tsx` (moved from `modules/library`)
- `apps/frontend/src/app/(site)/clubs/[slug]/readings/_compose/reading-shelf-card.component.tsx` (domain-bound, composed instead)
