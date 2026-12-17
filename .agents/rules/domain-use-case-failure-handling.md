---
trigger: glob
globs: '**/modules/*/src/**/use-case/*.use-case.ts'
description: 'Use Cases Check Every Result and Fail With an Exported Constant'
---

<!-- Generated from .claude/rules/domain/use-case-failure-handling.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Use Cases Check Every `Result` and Fail With an Exported Constant

`execute` returns `Promise<Result<OUT>>` and never throws in the normal flow. Every `Result` from an entity, VO, repository, or query is checked before `.instance` is read. Failures return early with `Result.fail(r.errors!)`, or with a constant from an exported `XxxErrors` object (`as const`), because the controller compares these codes to pick the HTTP status. Both styles already in the project are fine: early return on `isFailure`, or `Result.tryAsync` + `validator.throwsIfFailed()`.

## Incorrect

The use case reads `.instance` without checking for failure and throws a loose string the controller cannot map.

```ts
async execute(input: SaveProjectInput): Promise<Result<void>> {
  const existing = (await this.projectRepository.findById(input.id)).instance;
  if (existing?.isArchived) {
    throw new Error('Archived');
  }
  const project = Project.tryCreate({ ...input, isActive: true }).instance;
  return this.projectRepository.save(project);
}
```

## Correct

Every `Result` is checked, and failures come out as `Result.fail` with an exported code.

```ts
export const SaveProjectErrors = { PROJECT_ARCHIVED: 'PROJECT_ARCHIVED' } as const;

async execute(input: SaveProjectInput): Promise<Result<void>> {
  const notArchived = await this.ensureNotArchived(input.id);
  if (notArchived.isFailure) return Result.fail(notArchived.errors!);

  const projectResult = Project.tryCreate({ ...input, isActive: true });
  if (projectResult.isFailure) return Result.fail(projectResult.errors!);
  return this.projectRepository.save(projectResult.instance);
}

private async ensureNotArchived(id: string): Promise<Result<void>> {
  const existingResult = await this.projectRepository.findById(id);
  if (existingResult.isFailure) return Result.fail(existingResult.errors!);
  if (existingResult.instance?.isArchived) return Result.fail(SaveProjectErrors.PROJECT_ARCHIVED);
  return Result.ok();
}
```

## Inside a Transaction, a Failure After a Write Throws

`runInTransaction` commits whatever the operation returns and rolls back only on a throw. So inside it, run every check that can fail **before** the first write; a step that can still fail after a write throws (`result.validator.throwsIfFailed()`), and `Result.tryAsync` around `runInTransaction` turns the throw back into `Result.fail` with the same code. Returning `Result.fail` after a write commits the half-done change.

```ts
// Incorrect: the log entry fails after the delete, and the delete is committed anyway
return this.transactions.runInTransaction(async (tx) => {
  await this.assignments.delete(accountId, role.id, tx);
  const change = AccessChange.record(RoleChangeLog.unassigned(role, accountId, input));
  if (change.isFailure) return Result.fail(change.errors!);
  return this.changes.append(change.instance, tx);
});

// Correct: checks first; a failure after a write throws and rolls back
return Result.tryAsync(() =>
  this.transactions.runInTransaction(async (tx) => {
    const change = unwrap(AccessChange.record(RoleChangeLog.unassigned(role, accountId, input)));
    unwrap(await this.assignments.delete(accountId, role.id, tx));
    unwrap(await this.changes.append(change, tx));
  }),
);
```

## A Refusal That Carries Parameters Is an Outcome, Not a Bare Code

`Result.fail` carries codes only. When the person must see values to fix the input ("A etapa 1 vai até a página 72. Comece a etapa 2 na 73."), the use case returns `Result.ok` of a union tagged by `outcome` (`{ outcome: 'saved'; … } | { outcome: 'rejected'; violation: { code, details } }`), and the controller turns the refusal into a 4xx with `message: [code]` and `details: [details]`. Refusals without values stay `Result.fail(XxxErrors.CODE)`. Encoding the values into the code string, or dropping them, leaves the frontend unable to translate the message.

```ts
// Incorrect: the overlap is refused, but the stage and page the message needs are lost
if (outcome.instance.kind === 'violation') return Result.fail(outcome.instance.violation.code);

// Correct: the refusal is an outcome that keeps its parameters
if (outcome.instance.kind === 'violation')
  return Result.ok({ outcome: 'rejected', violation: outcome.instance.violation });
return Result.ok({ outcome: 'saved', stageId: savedStage.id });
```

## Reference (example paths)

- `modules/project/src/project/use-case/save-project.use-case.ts`
- `modules/club/src/app/use-case/save-club-reading-stage.use-case.ts` (`outcome: 'rejected'` with its violation)
- `modules/task/src/task/use-case/create-task.use-case.ts` (`Result.tryAsync` style)
- `modules/access/src/app/use-case/unassign-role.use-case.ts` (`unwrap` inside `runInTransaction`)
