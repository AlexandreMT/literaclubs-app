---
trigger: glob
globs: '**/apps/backend/src/**/*.ts, **/apps/frontend/src/**/*.ts, **/apps/frontend/src/**/*.tsx, **/modules/*/src/**/*.ts'
description: 'Code Checks a Permission, Never a Role Name'
---

<!-- Generated from .claude/rules/access-check-by-permission.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Code Checks a Permission, Never a Role Name

Access is checked by asking for a permission key from the catalog in `@literaclubs/shared` (`PlatformPermission`, `ClubPermission`), never by comparing a role name (`super_admin`, `moderator`, `owner`). Roles and their permissions live in the database and the Super admin edits them without a deploy. A check on a role name ignores those edits, so a role created by the team (`catalog_curator`) or a permission removed from `ops_admin` never reaches the code. The backend locks with `@RequirePermission(...)` on the route, or with `AccessQuery` / `clubPermissionsOf` inside a use case. The frontend mirrors the lock with `requirePermission(...)` in server layouts and `useCan` / `<Can>` in components. This is the same idea as non-negotiable rule 8 (ask for the feature, never the plan).

## Incorrect

The route and the button ask which role the person has.

```ts
@Get('metrics')
async metrics(@CurrentUser() user: AuthUser) {
  if (!user.roles.includes('super_admin')) throw new ForbiddenException();
  return this.metricsQuery.summary();
}

{user.roles.includes('super_admin') && <Link href="/admin/metrics">{t('admin.metrics')}</Link>}
```

## Correct

The route and the button ask for the permission; whichever roles carry it today are a database concern.

```ts
@Get('metrics')
@RequirePermission('metrics.view')
async metrics() {
  return this.metricsQuery.summary();
}

<Can permission="metrics.view"><Link href="/admin/metrics">{t('admin.metrics')}</Link></Can>
```

The only code that may name a role is the `access` module itself: the locks on system roles (`super_admin` always keeps `roles.manage`, the last Super admin never leaves) and the boot sync that creates the system roles.

## Reference (example paths)

- `.docs/superpowers/specs/2026-12-03-access-control-design.md` (sections "Travas" and "Verificação")
- `packages/shared/src/access/` (permission catalog and `clubPermissionsOf`)
- `apps/backend/src/modules/access/` (`PermissionGuard`, `@RequirePermission`)
