---
trigger: glob
globs: '**/apps/frontend/src/**/*.ts, **/apps/frontend/src/**/*.tsx'
description: 'Client Components Import Only Types From Domain Packages'
---

<!-- Generated from .claude/rules/frontend/client-imports-types-only.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Client Components Import Only Types From Domain Packages

A `'use client'` file imports from a domain package (`@literaclubs/access`, `@literaclubs/account`) with `import type` only. A value import pulls the package's entities, use cases and their dependencies into the browser bundle, and a server-only piece breaks the build. The one exception is a value object or constant a form schema needs (`new-role.schema.ts` builds on `RoleName`): keep it to that VO or constant, and check that `next build` passes. Rules that need the domain (locks, effects) come ready from the API instead.

## Incorrect

The client component imports the domain policy to compute a lock in the browser.

```tsx
'use client';
import { RolePolicy, type RoleDetailDTO } from '@literaclubs/access';

const locked = RolePolicy.lockedPermissions(role.key);
```

## Correct

Only the type is imported; the lock comes in the DTO the API answered.

```tsx
'use client';
import type { RoleDetailDTO } from '@literaclubs/access';

const locked = role.lockedPermissions;
```

## Reference (example paths)

- `apps/frontend/src/modules/access/components/role-draft.component.tsx`
- `apps/frontend/src/modules/access/data/new-role.schema.ts` (the allowed VO import)
