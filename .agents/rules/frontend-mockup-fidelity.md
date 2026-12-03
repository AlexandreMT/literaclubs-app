---
trigger: glob
globs: '**/apps/frontend/src/**'
description: 'Screens Match Their Mockup and the Style Guide Tokens'
---

<!-- Generated from .claude/rules/frontend/mockup-fidelity.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Screens Match Their Mockup and the Style Guide Tokens

When a screen has a mockup in `.docs/mockups/<screen>/`, check font, color, spacing and component against the mockup's HTML/CSS before calling it done. A guide token or font the theme lacks (`--wine`, Fraunces) is added to the theme (or to the `config-theme` contract), never swapped for a similar one such as `chart-3`. A generic kit component that differs from the guide (pill tabs) is adjusted to the guide. A guide utility whose name collides with a Tailwind built-in gets a non-colliding name (`.overline` became `overline-label`) instead of an `!important` override.

Beyond the mockup, every component is also checked against the recipe in `design-recipe.md`. When sources disagree, the order is mockup, then recipe (`lc.css`), then `shadcn.css`: the mockup is the latest approved drawing of a screen, and the recipe covers what it does not draw. The guide's "PROPOSTO" states are decisions already taken, not suggestions to skip.

## Incorrect

A nearby token stands in for the wine color, and the kit's pill tabs stay.

```tsx
<h1 className="text-chart-3">Entrar</h1>
<TabsList className="rounded-full bg-muted">
  <TabsTrigger value="sign-in">Entrar</TabsTrigger>
</TabsList>
```

## Correct

The heading's `<em>` takes the wine color from the base rule (`h1 em, h2 em` in `globals.css`), and the tabs are the underlined ones from the mockup.

```tsx
<h1>Abra sua <em>estante</em></h1>
<LinkTabs ariaLabel={t('tabs')} items={[{ href: '/sign-in', label: t('signIn') }]} />
```

## Reference (example paths)

- `apps/frontend/src/shared/components/ui/link-tabs.component.tsx`
- `apps/frontend/src/app/globals.css` (`--wine`, `surface-paper`, `overline-label`)
- `.docs/mockups/<screen>/`
