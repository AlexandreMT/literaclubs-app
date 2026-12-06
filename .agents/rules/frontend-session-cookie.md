---
trigger: glob
globs: '**/apps/frontend/src/**/*.ts, **/apps/frontend/src/**/*.tsx'
description: 'The JWT Lives Only in the HttpOnly Session Cookie'
---

<!-- Generated from .claude/rules/frontend/session-cookie.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# The JWT Lives Only in the HttpOnly Session Cookie

The access token never reaches browser code. A `server-only` helper (`establishSession`, never exported from a `'use server'` file or a barrel) calls the backend and stores the token with `setSessionCookie`, which writes the `HttpOnly` cookie `lc_session`; the sign-in Server Action `signInAndResolveRouteAction` (in `app/(public)/sign-in/actions.ts`) returns only `{ ok, redirectTo }` or error codes. The sign-in form takes that action as a required prop: there is no default sign-in action in the `account` module. Every call that needs the user goes, on the server, through `authenticatedFetch` or `authenticatedJson` from `@/shared/api/authenticated-api.client` (imported by path, it is `server-only`), which adds the `Authorization` header and redirects to `/sign-in` or `/sign-out` when the session is missing or refused. A token in `localStorage`, `sessionStorage`, a readable cookie, client state or the return value of a Server Action can be stolen by any injected script.

## Incorrect

A client hook calls the API, keeps the token in `localStorage`, and builds the header by hand.

```ts
'use client';
const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/sign-in`, { method: 'POST', body });
const { accessToken } = await response.json();
localStorage.setItem('token', accessToken);

const clubs = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/clubs`, {
  headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
});
```

## Correct

The `server-only` helper stores the cookie; the Server Action returns only the redirect route; server code calls the API through the shared helper.

```ts
// app/(public)/sign-in/actions.ts ('use server')
const session = await establishSession(input);
if (!session.ok) return { ok: false, errors: session.errors };
const permissions = await fetchPlatformPermissions(session.token);
return { ok: true, redirectTo: postAuthRoute(permissions) };

// a server component or server action
import { authenticatedFetch } from '@/shared/api/authenticated-api.client';
const response = await authenticatedFetch('/clubs');
```

## Reference (example paths)

- `apps/frontend/src/modules/account/data/establish-session.ts`
- `apps/frontend/src/app/(public)/sign-in/actions.ts`
- `apps/frontend/src/shared/session/session.ts`
- `apps/frontend/src/shared/api/authenticated-api.client.ts`
