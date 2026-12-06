---
trigger: glob
globs: '**/modules/*/src/**/use-case/*.use-case.ts, **/modules/*/src/**/dto/*.dto.ts'
description: 'A Use Case That Spans Aggregates Lives in app/use-case'
---

<!-- Generated from .claude/rules/domain/cross-aggregate-use-case.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# A Use Case That Spans Aggregates Lives in `app/use-case`

A use case that loads or saves more than one aggregate (`SignIn` reads `User`, `Password` and `Profile`; `CreateUser` writes all three) belongs to no single aggregate, so it lives in `modules/<module>/src/app/use-case/`, with its DTOs in `app/dto/`. `app/index.ts` exports `./use-case` and `./dto`, and the module's `src/index.ts` exports `./app`. Put inside one aggregate, it makes that aggregate import the others and hides the flow where nobody looks for it. A use case that touches one aggregate stays in that aggregate's `use-case/`.

## Incorrect

The sign-in flow sits inside `user/` and pulls in the `password` and `profile` aggregates from there.

```text
modules/account/src/user/use-case/sign-in.use-case.ts
  import { PasswordRepository } from '../../password';
  import { ProfileRepository } from '../../profile';
modules/account/src/user/dto/account.dto.ts
```

## Correct

The flow lives in `app/`, which depends on the aggregates; no aggregate depends on another.

```text
modules/account/src/app/use-case/sign-in.use-case.ts
modules/account/src/app/use-case/create-user.use-case.ts
modules/account/src/app/dto/account.dto.ts
modules/account/src/app/index.ts      export * from './use-case'; export * from './dto';
modules/account/src/index.ts          export * from './app';
```

## Reference (example paths)

- `modules/account/src/app/use-case/sign-in.use-case.ts`
- `modules/account/src/app/use-case/create-user.use-case.ts`
