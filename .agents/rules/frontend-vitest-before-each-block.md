---
trigger: glob
globs: '**/apps/frontend/src/**/__tests__/**/*.test.ts, **/apps/frontend/src/**/__tests__/**/*.test.tsx'
description: 'Vitest Hooks Take a Block Body'
---

<!-- Generated from .claude/rules/frontend/vitest-before-each-block.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Vitest Hooks Take a Block Body

`beforeEach` and `beforeAll` get a block body (`() => { … }`), never an arrow that returns a value. Vitest treats a function returned by the hook as its teardown, and a mock's `mockReset()` returns the mock itself, which is a function: Vitest then calls it after each test as a cleanup, with surprising effects.

## Incorrect

The arrow returns the mock, which Vitest runs as a teardown.

```ts
beforeEach(() => push.mockReset());
```

## Correct

The block body returns nothing.

```ts
beforeEach(() => {
  push.mockReset();
});
```

## Reference (example paths)

- `apps/frontend/src/modules/access/__tests__/unit/role-draft.test.tsx`
