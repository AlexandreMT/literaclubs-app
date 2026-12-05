---
trigger: glob
globs: '**/apps/backend/src/**/*.controller.ts'
description: 'Controllers Delegate to Use Cases and Map Error Codes to HTTP Exceptions'
---

<!-- Generated from .claude/rules/backend/controller-error-mapping.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Controllers Delegate to Use Cases and Map Error Codes to HTTP Exceptions

A controller turns HTTP into use case input and `Result` into an HTTP response. It holds no business rules and does not touch Prisma directly. Writes go through the use case. Reads go through the adapter's `*Query`. On failure, compare `result.errors` against the exported `XxxErrors` constants and throw the matching Nest exception (`NotFoundException` 404, `ForbiddenException` 403, `ConflictException` 409); another code of the module's `XxxErrors` answers `BadRequestException` 400. A code that is **not** in the module's `XxxErrors` (the raw text of a Prisma or infrastructure failure that `Result.tryAsync` turned into a "code") is unexpected: `throw unexpectedError(this.logger, 'Could not …', errors)` from `apps/backend/src/shared/errors`, which logs it and answers 500 `UNEXPECTED_ERROR`. Sending it as a 400 leaks the database text to the client and labels a server fault as the client's. Rules in the controller are lost when the use case is reused, and a single generic exception hides the real status from the frontend.

## Incorrect

The controller checks the duplicate itself, calls Prisma directly, and answers 500 for any failure.

```ts
@Post()
async create(@Body() body: SaveProjectBody, @CurrentUser() user: AuthUser) {
  const dup = await this.prisma.client.project.findFirst({ where: { name: body.name, userId: user.id } });
  if (dup) throw new Error('duplicate');
  const result = await new SaveProject(this.projectPrisma).execute({ id: randomUUID(), userId: user.id, ...body });
  if (result.isFailure) throw new InternalServerErrorException();
  return { success: true };
}
```

## Correct

The rule lives in the use case. The controller translates its module's codes to a status, and anything else is a logged 500.

```ts
@Post()
@HttpCode(HttpStatus.CREATED)
async create(@Body() body: SaveProjectBody, @CurrentUser() user: AuthUser) {
  const result = await new SaveProject(this.projectPrisma).execute({ id: randomUUID(), userId: user.id, ...body });
  if (result.isFailure) {
    const errors = result.errors ?? [];
    if (!errors.every(isSaveProjectErrorCode)) throw unexpectedError(this.logger, 'Could not save the project', errors);
    throw new BadRequestException({ message: errors });
  }
  return { success: true };
}
```

## Reference (example paths)

- `apps/backend/src/modules/access/controller/access.controller.ts` (`exceptionOf`, `STATUS_OF`)
- `apps/backend/src/shared/errors/unexpected-error.exception.ts`
