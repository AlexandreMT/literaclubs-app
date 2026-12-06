---
trigger: glob
globs: '**/packages/shared/**, **/modules/**, **/apps/backend/src/**, **/apps/frontend/src/**'
description: 'Respect Module Boundaries, Public Barrels, and Layer Direction'
---

<!-- Generated from .claude/rules/module-boundaries.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Respect Module Boundaries, Public Barrels, and Layer Direction

Every bounded context owns its domain package (`modules/<m>`), its Prisma models (`apps/backend/prisma/models/<m>.model.prisma`), its backend module (`apps/backend/src/modules/<m>`), and its frontend module (`apps/frontend/src/modules/<m>`). Dependencies flow inward, and cross-module edges stay few and explicit:

- **Zero cycles** across `packages/shared`, `modules/*`, `apps/backend/src`, and `apps/frontend/src`, type-only imports included. When two files need the same type, move it to the file that owns it, or import the leaf file instead of a barrel that leads back to the importer.
- **Pure kernel and domain:** `packages/shared/src` and `modules/*/src` never import `apps/*` or framework and infrastructure libraries (`@nestjs/*`, `@prisma/*`, `next`, `react`, `bcrypt`, `nodemailer`).
- **Domain cross-module imports are type-only:** inside `modules/<A>/src` (tests excluded), an import from another domain module (`@literaclubs/<B>`) is an `import type` of a public contract. `modules/notification/src` never imports another business domain module.
- **Backend public API through the barrel:** a file in `apps/backend/src/modules/<A>` imports from `apps/backend/src/modules/<B>` only through its root barrel (`../<B>`, `../../<B>`), never a deep path (`provider/`, `controller/`, `guard/`, `command/`, `listener/`). `<B>Module.exports` lists only the cross-module contracts.
- **No cross-module imports in the frontend:** `apps/frontend/src/modules/<A>` never imports `apps/frontend/src/modules/<B>`. Composition of several modules happens only in `apps/frontend/src/app/` or `apps/frontend/src/proxy.ts`.
- **Shared code never depends on modules:** `apps/backend/src/shared`, `apps/backend/src/db`, and `apps/frontend/src/shared` never import a module or a business domain package (any `@literaclubs/*` other than `@literaclubs/shared`).
- **Table ownership:** no Prisma `@relation` across `*.model.prisma` files, and no Prisma client access to another module's table in production code.

`npm run lint` enforces these rules through `check:arch` (`dependency-cruiser`) and `check:prisma-boundaries`; a task is not finished until it passes.

## Incorrect

```ts
// apps/backend/src/modules/access/controller/access.controller.ts: deep import into another module
import { AccountDirectoryPrisma } from '../../account/provider/account-directory.prisma';

// apps/frontend/src/modules/account/data/auth.actions.ts: one frontend module imports another
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';

// apps/frontend/src/shared/template/site-header.component.tsx: shared code imports a module
import { SIGN_IN_ROUTE } from '@/modules/account/data/auth.constant';
```

## Correct

```ts
// apps/backend/src/modules/access/controller/access.controller.ts: public barrel only
import { AccountDirectoryPrisma } from '../../account';

// apps/frontend/src/app/(public)/sign-in/actions.ts: the app layer composes both modules
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { establishSession } from '@/modules/account/data/establish-session';

// apps/frontend/src/shared/template/site-header.component.tsx: shared code imports shared code
import { SIGN_IN_ROUTE } from '@/shared/routes.constant';
```

## Reference (example paths)

- `.dependency-cruiser.cjs`
- `scripts/check-prisma-boundaries.mjs`
- `apps/backend/src/modules/account/index.ts`
- `apps/backend/src/modules/access/controller/access.controller.ts`
- `apps/frontend/src/app/(public)/sign-in/actions.ts` (`signInAndResolveRouteAction`)
- `apps/frontend/src/shared/routes.constant.ts`
