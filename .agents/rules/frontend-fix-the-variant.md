---
trigger: glob
globs: '**/apps/frontend/src/**/*.tsx'
description: 'Fix the Shared Component, Not the Call Site'
---

<!-- Generated from .claude/rules/frontend/fix-the-variant.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Fix the Shared Component, Not the Call Site

When a shared component looks wrong, correct its variant or size in the component (`Button` has the variants `default | cta | destructive | secondary | outline | ghost | link | onDark` and the sizes `sm | default | tall | lg | block | icon`). A call-site `className` is for layout only (width, margin, grid), never for undoing color, radius, hover or focus. Overrides there drift from the recipe and repeat in every screen.

## Incorrect

The sign-in button re-styles the component to get full width, radius and hover.

```tsx
<Button type="submit" className="w-full rounded-sm text-sm font-medium bg-primary hover:bg-primary hover:opacity-90">
  {t('submit')}
</Button>
```

## Correct

The `block` size gives the full width; the variant already carries the rest.

```tsx
<Button type="submit" size="block">
  {t('submit')}
</Button>
```

## Reference (example paths)

- `apps/frontend/src/shared/components/ui/button.tsx`
- `apps/frontend/src/modules/auth/components/sign-in-form.component.tsx`
