---
trigger: glob
globs: '**/apps/frontend/src/modules/access/**/*.tsx'
description: 'Back From a Review Step Uses router.back()'
---

<!-- Generated from .claude/rules/frontend/review-back-with-router-back.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Back From a Review Step Uses `router.back()`

"Voltar e editar" on a review step (the role's `/review`) returns to its draft with `router.back()`. The draft page is the previous history entry, kept mounted with the draft in it; going back neither adds a history entry nor fires the leave prompt. A `router.push` to the draft adds an entry, so the browser's Back then returns to the review, and the leave guard of the draft treats the push as leaving. Widen this rule's `paths` when another flow repeats the draft → review pattern.

## Incorrect

Pushing the draft route stacks history and trips the leave guard.

```tsx
<Button variant="outline" onClick={() => router.push(`/admin/roles/${role.ref}`)}>
  {t('review.back')}
</Button>
```

## Correct

Back returns to the draft that is already in history.

```tsx
<Button variant="outline" onClick={() => router.back()}>
  {t('review.back')}
</Button>
```

## Reference (example paths)

- `apps/frontend/src/modules/access/components/role-review.component.tsx`
