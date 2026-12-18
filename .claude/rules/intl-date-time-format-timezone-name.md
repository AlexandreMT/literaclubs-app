---
title: Use Explicit Fields With timeZoneName in Intl.DateTimeFormat
impact: HIGH
paths:
  - 'apps/backend/src/**/*.ts'
  - 'apps/frontend/src/**/*.{ts,tsx}'
---

# Use Explicit Fields With `timeZoneName` in `Intl.DateTimeFormat`

When formatting an instant with `Intl.DateTimeFormat` and `timeZoneName` (for example in transactional e-mails or timezone-aware labels), specify explicit date/time component fields (`year`, `month`, `day`, `hour`, `minute`) instead of `dateStyle` or `timeStyle`. ECMA-402 forbids combining `dateStyle`/`timeStyle` with component options such as `timeZoneName`, so Node.js throws `TypeError: Invalid option : option` at runtime when they appear together.

## Incorrect

Combining `dateStyle`/`timeStyle` with `timeZoneName` throws `TypeError` in Node.js.

```ts
function formatChangedAt(occurredAt: Date, locale: AppLocaleCode, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: timeZone ?? 'UTC',
    dateStyle: 'long',
    timeStyle: 'short',
    timeZoneName: 'short',
  }).format(occurredAt);
}
```

## Correct

Use explicit date and time fields alongside `timeZoneName`.

```ts
function formatChangedAt(occurredAt: Date, locale: AppLocaleCode, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: timeZone ?? 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(occurredAt);
}
```

## Reference (example paths)

- `apps/backend/src/modules/account/listener/account-mail.listener.ts`
