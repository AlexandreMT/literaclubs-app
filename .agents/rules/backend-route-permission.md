---
trigger: glob
globs: '**/apps/backend/src/**/*.controller.ts'
description: 'A Route Is Protected Only With @RequirePermission, Which Brings Its Guard'
---

<!-- Generated from .claude/rules/backend/route-permission.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# A Route Is Protected Only With `@RequirePermission`, Which Brings Its Guard

`@RequirePermission(...keys)` sets the metadata, adds `UseGuards(PermissionGuard)` and documents the 403, so one decorator on the class or the handler protects the route. A route guard always runs after the global `JwtGuard`, which is why the guard comes with the decorator instead of being an `APP_GUARD` (Nest does not order two global guards from different modules). Writing `@UseGuards(PermissionGuard)` by hand, or `SetMetadata` alone, either runs the check twice or not at all, and drops the Swagger 403.

## Incorrect

The guard and the metadata are assembled by hand, and the 403 is not documented.

```ts
@Controller('access')
@UseGuards(PermissionGuard)
@SetMetadata(REQUIRED_PERMISSIONS, ['roles.manage'])
export class AccessController {}
```

## Correct

The decorator carries the metadata, the guard and the 403 documentation.

```ts
@Controller('access')
@RequirePermission('roles.manage')
export class AccessController {}
```

## Reference (example paths)

- `apps/backend/src/modules/access/guard/require-permission.decorator.ts`
- `apps/backend/src/modules/access/controller/access.controller.ts`
