---
trigger: glob
globs: '**/modules/*/src/**/use-case/*.use-case.ts, **/modules/*/src/**/use-case/*.service.ts, **/apps/backend/src/modules/*/controller/*.request.ts'
description: 'An Edit Checked for Concurrent Changes Compares the Version the Client Loaded'
---

<!-- Generated from .claude/rules/domain/optimistic-check-client-version.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# An Edit Checked for Concurrent Changes Compares the Version the Client Loaded

When a command must refuse an edit made over someone else's change (`XXX_CONFLICT`), the version it compares is the one the person saw: the view exposes it (`updatedAt` or a `version`), the request sends it back as `expectedUpdatedAt`, and the use case compares it with the loaded aggregate **before** applying the change, then passes the same value to `save`. Comparing the aggregate with the `updatedAt` the server just read only catches two requests crossing within milliseconds; a form opened a minute ago silently overwrites the other person's save, and the tests pass because they build both edits from one loaded state. Say in the use case which commands carry the client version and which stay last-write-wins.

## Incorrect

The use case reloads the reading and checks it against itself: a stale form always passes.

```ts
const reading = (await this.readings.findLiveBySlug(clubId, input.readingSlug)).instance!;
const changed = reading.updateStage(input.stageId, stage, timeZone, now);
if (changed.isFailure) return Result.fail(changed.errors!);
return this.readings.save(changed.instance, reading.updatedAt);
```

## Correct

The client's `expectedUpdatedAt` is compared first, and the same value guards the save.

```ts
const reading = (await this.readings.findLiveBySlug(clubId, input.readingSlug)).instance!;
if (new Date(input.expectedUpdatedAt).getTime() !== reading.updatedAt.getTime())
  return Result.fail(ClubErrors.CLUB_READING_CONFLICT);
const changed = reading.updateStage(input.stageId, stage, timeZone, now);
if (changed.isFailure) return Result.fail(changed.errors!);
return this.readings.save(changed.instance, reading.updatedAt);
```

## Reference (example paths)

- `modules/club/src/app/use-case/club-reading-command-input.service.ts` (`loadManagedAt`)
- `modules/club/src/app/use-case/save-club-reading-stage.use-case.ts`
- `apps/backend/src/modules/club/provider/club-reading.prisma.ts` (`save` with `updateMany` on `updatedAt`)
