---
trigger: glob
globs: '**/apps/frontend/src/**'
description: "Shared UI Follows the Guide's One Recipe"
---

<!-- Generated from .claude/rules/frontend/design-recipe.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Shared UI Follows the Guide's One Recipe

Every component and screen uses the design system's single `lc-*` recipe, not shadcn defaults:

- `rounded-sm` corners; `rounded-full` only for avatar, progress bar, radio, status dot, switch, password-rule marker, round icon and avatar button.
- `hover:opacity-90` on filled buttons; `hover:bg-muted` on outline, ghost and menu items (never `bg-accent`).
- Focus: `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`.
- Disabled: `disabled:opacity-60 disabled:cursor-not-allowed`; every clickable control has `cursor-pointer`.
- Transition: `transition-[opacity,background-color,color] duration-150`.
- Only `shadow-paper` and `shadow-lift`; headings from the base Fraunces rule; no gradients; amber never as text on a light background.
- Numbers and dates go through the active locale's formatter, never a fixed locale or `toFixed` for display.
- Theme tokens only: no hex, oklch or color-mix in `className`; a mix becomes a `@utility`.

A component the guide does not draw applies the recipe and gets a line in `DESIGN.md`. `npm run lint` in `apps/frontend` enforces this through `scripts/check-design-recipe.mjs`; the only exemption is a `design-recipe-allow: <reason>` comment on the same line or the line before.

## Incorrect

The shadcn defaults: a larger radius, an accent hover, a ring focus, and a gradient title.

```tsx
<button className="rounded-md hover:bg-accent focus-visible:ring-2">Filtrar</button>
<h2 className="bg-gradient-to-r from-primary to-accent bg-clip-text font-black">Estante</h2>
```

## Correct

The same elements on the recipe.

```tsx
<button className="rounded-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Filtrar</button>
<h2>Estante</h2>
```

## Reference (example paths)

- `apps/frontend/src/shared/components/ui/button.tsx`
- `apps/frontend/scripts/check-design-recipe.mjs`
- `.docs/design-system/DESIGN.md`
