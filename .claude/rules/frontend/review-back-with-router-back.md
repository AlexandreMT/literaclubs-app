---
title: Back From a Review Step Uses router.back()
impact: MEDIUM
paths:
  - 'apps/frontend/src/modules/access/**/*.tsx'
---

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
