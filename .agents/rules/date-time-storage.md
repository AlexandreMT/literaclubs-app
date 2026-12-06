---
trigger: glob
globs: '**/apps/backend/prisma/**, **/apps/backend/src/**/*.prisma.ts, **/modules/*/src/**/*.entity.ts, **/modules/*/src/**/*.vo.ts, **/modules/*/src/**/*.dto.ts, **/packages/shared/src/vo/*.vo.ts, **/apps/frontend/src/modules/*/data/*.ts, **/apps/frontend/src/**/*.tsx'
description: 'Instants Are timestamptz in UTC, Calendar Dates Are date Strings'
---

<!-- Generated from .claude/rules/date-time-storage.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Instants Are `timestamptz` in UTC, Calendar Dates Are `date` Strings

Every date field is one of three kinds:

- **Instant** (account created, post published): `DateTime @db.Timestamptz(3)`, a `Date` in UTC.
- **Scheduled appointment** (club meeting): the instant above plus the IANA zone name (`America/Sao_Paulo`), never a fixed offset, because daylight saving time changes it.
- **Calendar date** (birth date, reading started): `DateTime @db.Date` and the shared `DateOnly` VO. It travels as a `YYYY-MM-DD` string, never as a JS `Date`.

A bare `DateTime` becomes `timestamp without time zone`, which records the value but not the zone, so a raw `DEFAULT` or SQL on a server set to `America/Sao_Paulo` writes Brasília time without anyone noticing. A `Date` serialized from the browser is converted to UTC and can move a calendar date to the day before or the day after. Convert to the viewer's zone only when displaying, with `Intl.DateTimeFormat` and `timeZone`.

## Incorrect

Bare `DateTime`, a fixed offset, and a calendar date sent as a `Date`.

```prisma
model ClubMeeting {
  id        String   @id
  startsAt  DateTime @map("starts_at")
  utcOffset Int      @map("utc_offset")
  startedOn DateTime @map("started_on")
}
```

```ts
body: JSON.stringify({ startedOn: selectedDate }), // "2026-12-02T23:00:00.000Z" in Lisbon
```

## Correct

Each field declares its kind, and the calendar date stays a string.

```prisma
model ClubMeeting {
  id        String   @id
  startsAt  DateTime @map("starts_at") @db.Timestamptz(3)
  timeZone  String   @map("time_zone")
  startedOn DateTime @map("started_on") @db.Date
}
```

```ts
body: JSON.stringify({ startedOn: '2026-12-03' }), // the entity builds DateOnly.create(startedOn)
```

## Showing an Instant in the Frontend

Every instant on screen goes through next-intl's formatter (`useFormatter().dateTime`, `format.relativeTime`), which carries the app's display zone `DISPLAY_TIME_ZONE` (`America/Sao_Paulo`, set once in `src/i18n/request.ts` and on `NextIntlClientProvider`). A bare `toLocaleDateString` or `Intl.DateTimeFormat` without `timeZone` renders in the server's zone (UTC in production) during SSR and in the browser's after hydration.

```tsx
// Incorrect: UTC on the server, the browser's zone on the client
<time dateTime={role.updatedAt}>{new Date(role.updatedAt).toLocaleDateString('pt-BR')}</time>

// Correct: one display zone, through the formatter
<time dateTime={role.updatedAt}>{format.dateTime(new Date(role.updatedAt), { day: 'numeric', month: 'short' })}</time>
```

## Reference (example paths)

- `apps/backend/prisma/models/account.model.prisma`
- `packages/shared/src/vo/date-only.vo.ts`
- `apps/frontend/src/i18n/locales.ts` (`DISPLAY_TIME_ZONE`)
