# Style source

- Source: Guia de estilo do LiteraClubs em `.docs/design-system/` (trazido de app-craft): tokens em oklch de `design-sync.json` e `style-guide/assets/tokens.css`, descritos em `GUIA-DE-ESTILO.md` e `DESIGN.md`. Só tema claro, Karla no texto e raio de 6px (o raio dos componentes shadcn). O contrato do tema não tem fonte de títulos, então a Fraunces fica de fora dele. As cores de gráfico (`chart-*`) e da barra lateral (`sidebar-*`) foram derivadas da paleta da marca (verde-musgo, âmbar, vinho, verde-escuro, marrom-acinzentado, creme e bege), porque as da origem são o padrão do shadcn, fora da paleta (pergunta em aberto no DESIGN.md).
- Derived on: 2026-12-01
- Theme file: `.claude/skills/.env/theme.json`

## Tokens that kept the kit default

- `fonts.mono`

## Re-derive

Read the source again, update the theme file, then run from the project root:

```bash
node .claude/skills/config-theme/scripts/apply-theme.mjs --theme .claude/skills/.env/theme.json --source 'Guia de estilo do LiteraClubs em `.docs/design-system/` (trazido de app-craft): tokens em oklch de `design-sync.json` e `style-guide/assets/tokens.css`, descritos em `GUIA-DE-ESTILO.md` e `DESIGN.md`. Só tema claro, Karla no texto e raio de 6px (o raio dos componentes shadcn). O contrato do tema não tem fonte de títulos, então a Fraunces fica de fora dele. As cores de gráfico (`chart-*`) e da barra lateral (`sidebar-*`) foram derivadas da paleta da marca (verde-musgo, âmbar, vinho, verde-escuro, marrom-acinzentado, creme e bege), porque as da origem são o padrão do shadcn, fora da paleta (pergunta em aberto no DESIGN.md).'
```
