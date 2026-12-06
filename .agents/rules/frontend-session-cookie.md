---
trigger: glob
globs: '**/apps/frontend/src/**/*.ts, **/apps/frontend/src/**/*.tsx'
description: 'The JWT Lives Only in the HttpOnly Session Cookie'
---

<!-- Generated from .claude/rules/frontend/session-cookie.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# The JWT Lives Only in the HttpOnly Session Cookie

The access token never reaches browser code. A server action (`signInAction`) calls the backend and stores the token with `setSessionCookie`, which writes the `HttpOnly` cookie `lc_session`; it returns only `{ ok }` or error codes. Every call that needs the user goes, on the server, through `authenticatedFetch` from `@/modules/account/data/auth-api.client` (imported by path, it is `server-only`), which adds the `Authorization` header and redirects to `/sign-in` or `/sign-out` when the session is missing or refused. A token in `localStorage`, `sessionStorage`, a readable cookie or client state can be stolen by any injected script.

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

The server action stores the cookie; server code calls the API through the helper.

```ts
// auth.actions.ts ('use server')
const result = await signInRequest({ email: input.email, password: input.password });
if (!result.ok) return { ok: false, errors: result.errors };
await setSessionCookie(result.data.accessToken, input.rememberMe === true);
return { ok: true };

// a server component or server action
import { authenticatedFetch } from '@/modules/account/data/auth-api.client';
const response = await authenticatedFetch('/clubs');
```

## Reference (example paths)

- `apps/frontend/src/modules/account/data/auth.actions.ts`
- `apps/frontend/src/modules/account/data/session.ts`
- `apps/frontend/src/modules/account/data/auth-api.client.ts`
