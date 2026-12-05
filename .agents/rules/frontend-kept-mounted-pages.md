---
trigger: glob
globs: '**/apps/frontend/src/**/*.tsx'
description: 'Pages Stay Mounted After the Person Leaves Them'
---

<!-- Generated from .claude/rules/frontend/kept-mounted-pages.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Pages Stay Mounted After the Person Leaves Them

With Cache Components, Next 16 keeps the page the person left mounted and hidden, so it can come back instantly. Write client components for that: ids come from `useId()` (a fixed `id` repeats in the DOM when the hidden copy is still there); a dialog closes **and resets** its state on success (coming back must find it fresh, not with the last answer); a draft is discarded before navigating away; and an effect that reads state guards against running on the hidden page with stale values.

## Incorrect

A fixed id, and a dialog that only closes: the hidden page keeps the old e-mail and result.

```tsx
<Input id="assign-email" value={email} onChange={…} />
// on success
setOpen(false);
router.refresh();
```

## Correct

The id is unique per instance, and success clears what the dialog held.

```tsx
const emailId = useId();
<Input id={emailId} value={email} onChange={…} />
// on success
setOpen(false);
reset();
router.refresh();
```

## Reference (example paths)

- `apps/frontend/src/modules/access/components/assign-role-dialog.component.tsx` (`reset`)
- `apps/frontend/src/modules/access/data/use-leave-guard.ts`
