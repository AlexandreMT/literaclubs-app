---
trigger: glob
globs: '**/apps/frontend/src/proxy.ts, **/apps/frontend/src/app/**/layout.tsx, **/apps/frontend/src/app/**/page.tsx'
description: 'Decide a Status That Matters Before Rendering'
---

<!-- Generated from .claude/rules/frontend/decide-status-before-render.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Decide a Status That Matters Before Rendering

With `cacheComponents: true`, the static shell is flushed before the dynamic part runs, so a `notFound()` or `redirect()` inside a layout or page answers **200** and the 404 or the redirect arrives by streaming. When the status itself matters (a hidden area must look like a missing route, a redirect should be a real 307), decide in `proxy.ts` before anything renders, and keep the layout's check as a second line. Production only: `next dev` answers the 404.

## Incorrect

The layout alone hides the area: in production the status is 200 and reveals that it exists.

```tsx
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePanelAccess(); // notFound() after the shell went out
  return <AdminPanelShell>{children}</AdminPanelShell>;
}
```

## Correct

The proxy answers the 404 first; the layout still checks.

```ts
// proxy.ts, for /admin* with a session
const permissions = await fetchPlatformPermissions(sessionToken);
if (permissions === null) return NextResponse.next(); // unreadable: the layout decides
const access = adminRouteAccess(pathname, permissions);
if (access.kind === 'notFound') return NextResponse.rewrite(new URL(ADMIN_HIDDEN_ROUTE, request.url));
```

## Reference (example paths)

- `apps/frontend/src/proxy.ts`
- `apps/frontend/src/modules/access/data/admin-route-access.util.ts`
