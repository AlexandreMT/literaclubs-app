# LiteraClubs — Guia de estilo

Tudo aqui foi copiado de `src/` do projeto. O arquivo principal é `src/styles.css`, copiado na íntegra.

## Stack de estilo

- **Tailwind CSS v4** (configuração direto no CSS, sem `tailwind.config.js`)
- **tw-animate-css** (animações usadas pelos componentes shadcn/ui)
- **shadcn/ui** em `src/components/ui/` (Radix + `class-variance-authority` + `cn()` de `@/lib/utils`)
- Cores todas em **oklch**

Dependências: `tailwindcss @tailwindcss/vite tw-animate-css class-variance-authority clsx tailwind-merge @radix-ui/react-slot`

## Fontes (carregadas em `src/routes/__root.tsx`)

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Karla:wght@400;500;600;700&display=swap"
/>
```

| Papel                | Fonte                                   | Classe                       |
| -------------------- | --------------------------------------- | ---------------------------- |
| Títulos (h1, h2, h3) | Fraunces 600, `letter-spacing: -0.02em` | `font-display`               |
| Texto                | Karla                                   | `font-sans` (padrão do body) |

## Paleta (tema claro — é o que o site usa)

| Token                  | oklch           | Uso                                         |
| ---------------------- | --------------- | ------------------------------------------- |
| `background`           | 0.951 0.019 88  | Creme/papel, fundo geral                    |
| `foreground` / `ink`   | 0.203 0.006 70  | Tinta escura, texto                         |
| `card` / `popover`     | 0.975 0.013 88  | Creme mais claro                            |
| `primary` / `ring`     | 0.435 0.048 155 | Verde-musgo (links, botão padrão)           |
| `primary-foreground`   | 0.968 0.018 88  | Creme                                       |
| `secondary`            | 0.915 0.025 85  | Bege                                        |
| `secondary-foreground` | 0.283 0.02 120  | Verde-escuro                                |
| `muted`                | 0.915 0.022 85  | Bege                                        |
| `muted-foreground`     | 0.475 0.021 75  | Marrom-acinzentado                          |
| `accent`               | 0.665 0.107 71  | Âmbar/dourado (CTA principal, overlines)    |
| `accent-foreground`    | 0.203 0.006 70  | Tinta                                       |
| `wine`                 | 0.36 0.12 20    | Vinho (seleção de texto, `<em>` em títulos) |
| `wine-foreground`      | 0.968 0.018 88  | Creme                                       |
| `destructive`          | 0.505 0.17 27   | Vermelho                                    |
| `border` / `input`     | 0.865 0.024 82  | Bege médio                                  |

Raio base: `--radius: 0.375rem` (6px). O site usa muito `rounded-sm` (2px) para o visual "papel".

O bloco `.dark` existe, mas é o padrão do shadcn (azul-ardósia) — não foi adaptado à paleta do LiteraClubs.

## Tokens extras

- `--gradient-hero`: véu escuro sobre a foto da capa (78% → 45% → 88% de tinta)
- `--shadow-paper`: linha de 1px + sombra suave (usado por `surface-paper`)
- `--shadow-lift`: sombra mais profunda para hover/elevação

## Utilitários próprios

- `surface-paper` → fundo `card`, borda de 1px, `--shadow-paper`
- `overline` → 11px, maiúsculas, `letter-spacing: 0.18em`, peso 700

## Regras de base

- `::selection` em vinho com texto creme
- `<em>` dentro de `h1`/`h2` fica vinho (ex.: `<h2>Leia <em>junto</em></h2>`)

## Padrões de uso no código (página inicial)

```tsx
{/* Hero: foto + véu */}
<img className="absolute inset-0 -z-10 h-full w-full object-cover" ... />
<div className="absolute inset-0 -z-10" style={{ backgroundImage: "var(--gradient-hero)" }} aria-hidden />
<div className="mx-auto max-w-6xl px-5 py-28 md:py-40">
  <p className="overline text-accent">Leitura em companhia</p>
  <h1 className="mt-5 max-w-3xl font-display text-4xl leading-[1.05] text-background md:text-6xl">…</h1>
  <p className="mt-6 max-w-xl text-lg text-background/80">…</p>
</div>

{/* CTA principal */}
<Link className="inline-flex rounded-sm bg-accent px-6 py-3 font-medium text-ink transition-opacity hover:opacity-90">Encontrar um clube</Link>

{/* Títulos de seção e links */}
<h2 className="font-display text-3xl">Clubes lendo agora</h2>
<Link className="text-sm text-primary underline underline-offset-4">Ver todos</Link>

{/* Card de clube */}
<Link className="surface-paper group rounded-sm p-6 transition-transform hover:-translate-y-0.5">
  <p className="overline text-muted-foreground">{club.genre}</p>
  <h3 className="mt-3 font-display …">…</h3>
</Link>
```

Layout: container `mx-auto max-w-6xl px-5`.

## Componentes de UI

`src/components/ui/` traz os 46 componentes shadcn/ui do projeto, copiados como estão (estilo "new-york", cor base "slate" — ver `components.json`). Eles herdam a paleta pelos tokens acima.
