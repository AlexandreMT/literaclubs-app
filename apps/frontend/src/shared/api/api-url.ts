// Pure: no Next.js imports, so both `proxy.ts` and the server code can use it.

/** The backend URL of an API path; `API_URL` (server) wins over `NEXT_PUBLIC_API_URL`. */
export function apiUrl(path: string): string {
  const base = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '';
  return `${base.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}
