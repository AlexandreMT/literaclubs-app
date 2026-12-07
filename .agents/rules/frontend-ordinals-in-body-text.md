---
trigger: glob
globs: '**/apps/frontend/messages/*.json, **/apps/frontend/src/**/*.tsx, **/.docs/mockups/**/*.html'
description: 'Ordinals in Body Text Are Spelled Out'
---

<!-- Generated from .claude/rules/frontend/ordinals-in-body-text.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# Ordinals in Body Text Are Spelled Out

In text set in Karla (`font-sans`, the body default: paragraphs, labels, meta lines, buttons, overlines), write ordinals as words ("segunda leitura", "terceira"), never "2ª" or "3º". Karla draws "ª" and "º" as a plain lowercase "a" or "o", so "2ª leitura" reads "2a leitura" on screen. Headings in Fraunces (`font-display`, h1–h3) render the glyph correctly and may keep "2ª".

## Incorrect

A meta line in Karla uses the ordinal sign and shows "2a leitura".

```json
"quoteMeta": "Página {page} · {ordinal}ª leitura"
```

## Correct

The body text spells the ordinal out; only the Fraunces heading keeps "2ª".

```json
"quoteMeta": "Página {page} · {readingName}",
"readingName": "{n, plural, =1 {primeira leitura} =2 {segunda leitura} =3 {terceira leitura} other {leitura #}}",
"readingTitle": "{n}ª leitura"
```

## Reference (example paths)

- `.docs/mockups/reading/a-livro.html` (quote footers "Página 9 · segunda leitura"; heading "2ª leitura")
- `apps/frontend/messages/pt-BR.json`
