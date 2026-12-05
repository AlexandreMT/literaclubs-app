---
title: pt-BR Plurals Use =1, Not one
impact: MEDIUM
paths:
  - 'apps/frontend/messages/*.json'
---

# pt-BR Plurals Use `=1`, Not `one`

In an ICU plural, write the singular as `=1 {…}` and, when zero reads differently, `=0 {…}`, with `other {…}` for the rest. CLDR puts both 0 and 1 in pt-BR's `one` category, so `one` turns "0 pessoas" into "0 pessoa" and "nenhuma" cases into a singular sentence.

## Incorrect

`one` also matches 0, so an empty list reads "0 pessoa".

```json
"count": "{count, plural, one {# pessoa} other {# pessoas}}"
```

## Correct

`=1` matches only 1; 0 goes to `other` (or to its own `=0`).

```json
"count": "{count, plural, =1 {1 pessoa} other {# pessoas}}"
```

## Reference (example paths)

- `apps/frontend/messages/pt-BR.json` (`access.team.count`, `access.draft.bar.people`)
