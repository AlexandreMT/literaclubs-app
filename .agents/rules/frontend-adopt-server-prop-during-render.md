---
trigger: glob
globs: '**/apps/frontend/src/**/*.tsx'
description: 'A Form Adopts a New Server Prop During Render, Not in an Effect'
---

<!-- Generated from .claude/rules/frontend/adopt-server-prop-during-render.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# A Form Adopts a New Server Prop During Render, Not in an Effect

When a form keeps its own state from a server prop and `router.refresh()` brings a newer prop (after saving), it adopts the new value **during render**: it stores the prop it was built from, compares, and calls `setState` right there. An effect does the same one render late: the screen first shows the old baseline with the new prop, flickers, and the linter flags `setState` in an effect.

## Incorrect

The effect copies the prop into state after the stale render.

```tsx
const [saved, setSaved] = useState(() => knownDefaults(defaults));
useEffect(() => {
  setSaved(knownDefaults(defaults));
}, [defaults]);
```

## Correct

The state remembers its source and adopts a newer one while rendering.

```tsx
const [state, setState] = useState(() => ({ source: defaults, saved: knownDefaults(defaults), draft: {} }));
if (state.source !== defaults) {
  const saved = knownDefaults(defaults);
  setState({ source: defaults, saved, draft: enabledChangesOf(saved, state.draft) });
}
```

## Reference (example paths)

- `apps/frontend/src/modules/access/components/club-moderator-defaults-form.component.tsx`
