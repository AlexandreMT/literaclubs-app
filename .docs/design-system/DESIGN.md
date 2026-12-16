# DESIGN.md · LiteraClubs

> Se este arquivo e o código discordarem, o código vale até a decisão da pessoa. Registre o conflito em Perguntas em aberto.

O brief de design e a referência técnica do estilo. O guia visual em HTML fica em [`style-guide/`](style-guide/index.html) (tokens em `style-guide/assets/tokens.css`); de onde veio o tema do frontend e como derivá-lo de novo, em [`style-source.md`](style-source.md).

## Produto

Rede social de clubes de leitura. Leitores entram ou criam clubes (organizados como cursos, com módulos, vídeos, textos e encontros ao vivo), mantêm uma biblioteca pessoal (lidos, não lidos, desejados, disponíveis para troca, lista do ano com metas) e trocam ou vendem livros entre si num marketplace com reputação.
Web responsiva / PWA, sem app nativo no MVP. Trabalho principal da tela mais usada (inferido): encontrar um clube e acompanhar a leitura dele.

## Público e voz

Adultos (18+, idade autodeclarada), leitores no Brasil. Português do Brasil, linguagem neutra quanto a gênero ("pessoas usuárias", "autoria"). Tom acolhedor, literário, frases curtas e concretas ("Procurando nas estantes…", "Leitura em companhia").
Formatos: datas 7 de agosto de 2026 ou 07/08; números e dinheiro pelo formatador do idioma ativo (pt-BR hoje: 4,8 · R$ 45,00; en-US: 4.8 · $45.00).

## Clima

Palavras: papel e tinta, editorial, acolhedor.
Nunca como:

- SaaS genérico: degradês roxo/azul, cartões muito arredondados, ícones 3D, cara de painel de startup.
- Gamificado infantil: cores saturadas, confete, mascotes, medalhas brilhantes (mesmo havendo níveis e conquistas).
- Classificados lotados: marketplace estilo OLX, preços gritando, banners, poluição visual.
- Feed de rede social: rolagem infinita, contador de curtidas em tudo, bolinhas vermelhas de notificação.

## Marca

Origem: `literaclubs-estilo-completo/src/styles.css` (Tailwind v4, tokens oklch, sem `tailwind.config.js`), extraído do projeto Lovable "Book Club Atlas", com os 46 componentes shadcn/ui (estilo new-york, cor base slate) em `src/components/ui/`. Essa pasta não está neste repositório: o guia em `style-guide/` é a cópia que ficou, e o tema do frontend foi derivado dele.

- Logo: wordmark em Fraunces, "Litera" em tinta + "Clubs" em verde-musgo.
- Tipografia: Fraunces 600 nos títulos (h1–h3, `letter-spacing: -0.02em`, classe `font-display`), Karla 400–700 no texto (`font-sans`, padrão do body).
- Forma: `rounded-sm` (2px) em tudo, o visual "papel"; `rounded-full` só em avatar, barra de progresso, rádio, bolinha de status, switch, marcador de requisito de senha, ícone em círculo e botão de avatar. `--radius` continua 0.375rem no tema, mas os componentes usam `rounded-sm` explicitamente.
- Superfícies: `surface-paper` (cartão + borda 1px + sombra de papel), `--shadow-lift` para elevação.
- Detalhes: `overline-label` (11px, caixa alta, 0,18em, peso 700), `<em>` em vinho dentro de h1/h2, seleção de texto em vinho.

### Fontes

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Karla:wght@400;500;600;700&display=swap"
/>
```

### Paleta (tema claro)

| Token                  | oklch           | Hex aprox. | Uso                                                                                  |
| ---------------------- | --------------- | ---------- | ------------------------------------------------------------------------------------ |
| `background`           | 0.951 0.019 88  | `#f4eee1`  | Creme/papel, fundo geral                                                             |
| `foreground` / `ink`   | 0.203 0.006 70  | `#191614`  | Tinta escura, texto                                                                  |
| `card` / `popover`     | 0.975 0.013 88  | `#faf6ed`  | Creme mais claro                                                                     |
| `primary` / `ring`     | 0.435 0.048 155 | `#3b5946`  | Verde-musgo (links, botão padrão)                                                    |
| `primary-foreground`   | 0.968 0.018 88  |            | Creme                                                                                |
| `secondary`            | 0.915 0.025 85  |            | Bege                                                                                 |
| `secondary-foreground` | 0.283 0.02 120  |            | Verde-escuro                                                                         |
| `muted`                | 0.915 0.022 85  |            | Bege                                                                                 |
| `muted-foreground`     | 0.475 0.021 75  |            | Marrom-acinzentado                                                                   |
| `accent`               | 0.665 0.107 71  | `#bd8844`  | Âmbar/dourado (fundo do CTA, aba ativa, barra de progresso; nunca texto sobre claro) |
| `accent-foreground`    | 0.203 0.006 70  |            | Tinta                                                                                |
| `wine`                 | 0.36 0.12 20    | `#6f1821`  | Vinho (seleção de texto, `<em>` em títulos)                                          |
| `wine-foreground`      | 0.968 0.018 88  |            | Creme                                                                                |
| `destructive`          | 0.505 0.17 27   | `#b12d29`  | Vermelho                                                                             |
| `border` / `input`     | 0.865 0.024 82  | `#dbd1c1`  | Bege médio                                                                           |

O `.dark` da origem é o padrão do shadcn (azul-ardósia) e não foi adaptado à paleta.

### Tokens extras e utilitários

- `--gradient-hero`: véu escuro sobre a foto da capa (78% → 45% → 88% de tinta).
- `hero-veil`: `--gradient-hero` como utilitário (`background-image`), para o véu sobre a foto do hero.
- `--shadow-paper`: linha de 1px + sombra suave (usado por `surface-paper`).
- `--shadow-lift`: sombra mais profunda para elevação (menu, popover, toast, diálogo, sheet); o hover do cartão-link só o desloca, sem trocar a sombra.
- `surface-paper`: fundo `card`, borda de 1px, `--shadow-paper`.
- `overline-label`: 11px, maiúsculas, `letter-spacing: 0.18em`, peso 700.
- `profile-cover`: a capa do perfil sem foto, o `.ex-cover-img` dos mockups de conta (listras de tinta a 10% sobre o gradiente `primary` → `primary` 55% com tinta). É a única exceção a "sem gradientes": vem do mockup, que tem precedência sobre a receita.
- `section-open`: seção aberta do perfil (`.b-sec--open`), com `--shadow-lift` e borda `primary` 40% misturada à `border`; aplicada junto com `surface-paper`, depois dela na saída do CSS, para a sombra valer.
- `::selection` em vinho com texto creme; `<em>` dentro de `h1`/`h2` fica vinho (ex.: `<h2>Leia <em>junto</em></h2>`).

### Padrões de uso (página inicial da origem)

```tsx
{/* Hero: foto + véu */}
<img className="absolute inset-0 -z-10 h-full w-full object-cover" ... />
<div className="absolute inset-0 -z-10" style={{ backgroundImage: "var(--gradient-hero)" }} aria-hidden />
<div className="mx-auto max-w-6xl px-5 py-28 md:py-40">
  <p className="overline-label text-accent">Leitura em companhia</p> {/* só sobre o hero escuro */}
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
  <p className="overline-label text-muted-foreground">{club.genre}</p>
  <h3 className="mt-3 font-display …">…</h3>
</Link>
```

## Referências

O próprio design system em código, o guia em [`style-guide/`](style-guide/index.html), é a referência visual. Onde duas fontes discordam, vale: mockup da tela (`.docs/mockups/`), receita (`style-guide/assets/lc.css`), `shadcn.css`.

## Restrições

- Celular primeiro e desktop; container `mx-auto max-w-6xl px-5` (1152px, 20px de margem lateral).
- Só tema claro por enquanto.
- WCAG AA para texto.
- Ícones: lucide (configurado no shadcn); as telas atuais quase não usam ícones.
- Movimento discreto: hover com `-translate-y-0.5` nos cartões, opacidade 90% nos botões.
- A stack do produto é Next.js + NestJS; a documentação de estilo precisa ser independente de framework (HTML + CSS puros).

## Registro de decisões

- 2026-11-17 — A documentação de estilo cobre primeiro os padrões que as telas usam e, em seguida, uma seleção de componentes shadcn com a paleta — as telas não usam os 46 componentes shadcn, mas eles serão úteis.
- 2026-11-17 — Só tema claro na documentação — o `.dark` do Lovable é o padrão azul-ardósia do shadcn e não combina com a marca.
- 2026-11-17 — Nunca como SaaS genérico, gamificado infantil, classificados lotados ou feed de rede social — escolha da pessoa.
- 2026-11-17 — Importado para um guia HTML local em `.docs/design-system/style-guide/` (16 páginas): 45 tokens com os nomes do código, 20 padrões das telas (`.lc-*`) e 21 dos 46 componentes shadcn (`.ui-*`); os outros 25 estão listados como "só no código" — HTML e CSS puros servem a qualquer framework (a stack é Next.js).
- 2026-11-17 — Estados que o código não define (foco visível, erro em campo, dica, `aria-pressed`/`role="tab"`) desenhados como "Proposto" no guia, sem mudar o código.
- 2026-11-30 — `GUIA-DE-ESTILO.md` fundido neste arquivo; `design-sync.json` removido (o registro do craft-sync apontava para a origem Lovable, que não está no repositório, e repetia `tokens.css`); `explorations/` virou `.docs/mockups/`.

- 2026-12-02 — Uma receita só, a do `lc-*`; do `shadcn.css` fica a estrutura dos componentes que o `lc-*` não cobre — coerência entre todos os componentes, em vez de dois sistemas (2px e 6–10px) lado a lado. Precedência: mockup, receita, `shadcn.css`. Escolha da pessoa.
- 2026-12-02 — Raio: `rounded-sm` (2px) em tudo, `rounded-full` só nas formas redondas listadas em Forma. Fecha a pergunta "unificar em 2px?".
- 2026-12-02 — Hover: preenchidos `hover:opacity-90`; outline, ghost, item de menu e opção de lista `hover:bg-muted`, nunca `bg-accent` (âmbar); link discreto, aba e chip só mudam a cor do texto; cartão-link `hover:-translate-y-0.5`.
- 2026-12-02 — Foco visível: contorno de 2px em `--ring` a 2px de distância (abas: -2px); campos com `border-ring` e anel de 1px. Desabilitado: opacidade 60% e cursor `not-allowed`; cursor `pointer` em todo controle clicável.
- 2026-12-02 — Campos: uma receita só (`bg-card`, borda `input`, foco `border-ring ring-1`, `aria-invalid` com borda `destructive`).
- 2026-12-02 — Abas: o desenho sublinhado (`.lc-tab`) é o único para navegar entre vistas; o segmentado (`.lc-segment`, `aria-pressed`) continua, mas só para filtros e escolhas, não para abas; o pílula do shadcn sai. Escolha minha.
- 2026-12-02 — Elevação e sobreposição: só `--shadow-paper` e `--shadow-lift`, sem `shadow-sm/md/lg` nem `inset-shadow`; véu de modal `foreground` a 40%; toast com fundo tinta, texto creme, 2px, sombra de elevação e ação sublinhada, sem as cores ricas do Sonner (o sentido vem do texto e do ícone); avisos em `Notice` com tons padrão, erro e aguarde.
- 2026-12-02 — Referências visuais: o próprio design system (`style-guide/`, em código) é a referência.
- 2026-12-02 — Palavras do clima (papel e tinta, editorial, acolhedor) confirmadas pela pessoa.
- 2026-12-02 — Tema escuro: não há no MVP.
- 2026-12-02 — Contraste do âmbar: âmbar nunca é texto sobre fundo claro (2,7:1, abaixo do AA); só fundo, borda ou texto sobre o hero escuro. Números de trilha, seções legais e selos usam `muted-foreground`. Não há âmbar escuro para texto.
- 2026-12-02 — Tokens de gráfico (`--chart-*`) e de sidebar (`--sidebar-*`): já derivados da paleta; a pergunta saiu.
- 2026-12-02 — Telas 404 e de erro: existem em pt-BR e seguem a receita (`not-found.tsx` e `error.tsx` do frontend); a pergunta sobre `__root.tsx` saiu, pois o arquivo era do Lovable e não existe aqui.
- 2026-12-02 — Menu no celular: o painel já tem gaveta; o cabeçalho público terá menu no celular (feito: `SiteHeader`, 2026-12-05).
- 2026-12-02 — Formato de números ("4,8"): sempre pelo formatador do idioma ativo, nunca locale fixo nem `toFixed` para exibir.
- 2026-12-02 — A receita é verificada por `scripts/check-design-recipe.mjs`, ligado ao `npm run lint`; a única isenção é o comentário `design-recipe-allow: <motivo>`.
- 2026-12-04 — Switch (`ui/switch.tsx`, Radix): o desenho do `.sw` do mockup de papéis — trilho `rounded-full` 36×20px em `input` (desligado) ou `primary` (ligado), bolinha creme (`card`) de 16px que desliza 16px com a sombra pequena de tinta do mockup (`shadow-xs shadow-ink/30`, isenta na checagem da receita), foco, desabilitado e cursor da receita. O contraste do desligado (1,3:1, ver Lacunas no guia) segue como no mockup.
- 2026-12-05 — PersonAvatar (`modules/access/components/person-avatar.component.tsx`, o `.av` do mockup de papéis): iniciais (primeiro e último nome) num círculo `rounded-full` em Fraunces semibold; tom `default` (`secondary`) ou `wine` (a pessoa logada); tamanhos 32px (`text-xs`) e 40px (`lg`, a conta encontrada no diálogo de atribuir). Decorativo (`aria-hidden`): o nome sempre fica ao lado.
- 2026-12-05 — Chip de papel (lista da equipe): `rounded-sm bg-secondary text-secondary-foreground text-xs`, com "×" (`aria-label` "Remover {papel} de {nome}") para remover, ou cadeado com a nota da trava quando o papel não pode sair; data e autoria embaixo em `text-xs muted`.
- 2026-12-05 — RolePicker (`role-picker.component.tsx`): lista com borda `rounded-sm`, uma linha por papel separada por `border-t`; checkbox, nome em `text-sm` e o resumo ("6 permissões, 3 com dados pessoais") em `text-xs muted`; a linha inteira é o rótulo clicável.
- 2026-12-05 — Checkbox (`ui/checkbox.tsx`) ganha `tone`: `primary` (padrão), `wine` ou `destructive`, seguindo a caixa em volta (`ack--wine` e `ack` do mockup).
- 2026-12-05 — ConfirmationCheck (`confirmation-check.component.tsx`, o `ack` do mockup): caixa `rounded-sm` com borda `wine/35` e fundo `wine/5` para confirmar um ganho sensível, ou `destructive/40` e `destructive/5` para uma remoção; o checkbox usa o mesmo `tone`.
- 2026-12-05 — Dialog (`ui/dialog.tsx`) ganha `placement`: `center` (padrão) ou `top`, a 3rem do topo como o `.dlg-stage__veil` do mockup, com rolagem interna; `top` para diálogos que crescem conforme a pessoa responde (atribuir papel), para crescerem para baixo em vez de pular.
- 2026-12-05 — AdminShell sem `sidebar`: não desenha barra lateral nem o botão de alternar; a marca (`brand`: logo com o selo "Painel") vai para o topo. Usado pelo painel quando a pessoa ainda não tem nenhum item no menu.
- 2026-12-05 — Foto do hero: a da home do Lovable, `apps/frontend/public/images/hero-reading-community.jpg`, com o véu `hero-veil`.
- 2026-12-05 — SiteHeader (cabeçalho público): fixo no topo (sticky); navegação a partir de 768px; abaixo de 768px a navegação vai para o menu (`Sheet`), que leva também Entrar (visitante) ou Perfil, Minha biblioteca e Sair (logado), além de "Painel administrativo" (`/admin`) quando a conta logada possui alguma permissão de plataforma; na barra desktop (`sm+`), essas contas veem também o link discreto "Painel" (`/admin`) antes de Perfil; abaixo de 640px a barra de quem está logado mostra só a logo e o botão do menu, e a do visitante mostra Criar conta e o botão do menu; Sair é um botão de formulário (`<form action>`), não um link, para nada pré-carregar uma saída de sessão.
- 2026-12-05 — SiteFooter (rodapé público): marca, aviso, navegação legal e seletor de idioma.
- 2026-12-05 — Perfil (`/profile`, `b-perfil.html`): cartão de identidade `surface-paper` com a capa `profile-cover` de 7rem (`h-28`) e o avatar de iniciais (primeira letra do primeiro e do último nome) em `bg-wine text-wine-foreground`, Fraunces semibold `text-xl`, 4.5rem `rounded-full` com anel de 4px na cor do fundo (`ring-4 ring-background`, o `box-shadow` do `.ex-avatar--lg`), subindo 2.25rem sobre a capa; nome em Fraunces `text-lg` e "Cidade, País" em `text-xs muted` abaixo. Seções `surface-paper rounded-sm p-5`, título `text-lg`, "Editar" como link `text-sm primary` sublinhado; aberta, `section-open` e "Editando" em `text-xs muted`, com Cancelar (outline) e Salvar (primário) à direita. Alterações pendentes: `Notice` tom `wait` com o ícone de alerta, no lugar do formulário, com Salvar e Descartar pequenos.
- 2026-12-05 — Fichas de língua (perfil): o `.lc-tag` (`rounded-sm bg-secondary text-xs`) com um "×" (`aria-label` "Remover {língua}", hover só muda a cor do texto), seguidas do `Combobox` "Adicionar língua". O `Combobox` ganha `disabled` (no limite de 10 línguas) e `aria-label` (um `combobox` não tira o nome do texto).
- 2026-12-14 — Assistente de criar clube (`club-create/a-etapas.html`): barra lateral de passos a partir de 900px (número em círculo `rounded-full` 24px; feito em `primary` com ✓, atual com borda `accent` e fundo `step-current`, `accent` 18% sobre `card`; passos ainda não alcançados com opacidade 60% e cursor `not-allowed`) e, abaixo de 900px, o passo em barras de 4px (`primary` feito, `accent` atual, `muted` adiante) com "Passo N de 4 · Título". Escolhas curtas (`.ex-choice`) são chips `rounded-sm` com `aria-pressed`, a escolhida com borda `primary`, fundo `choice-selected` (`primary` 8% sobre `card`) e ✓ em `primary`; escolhas com explicação (`.ex-option`) são cartões de rádio com a escolhida em borda `primary` e fundo `option-selected` (`primary` 6%). Gêneros: fichas `bg-secondary` com "×", campo de busca dentro da mesma caixa e lista `bg-popover` com `shadow-lift`. Capa: área tracejada `border-muted-foreground` 16:7 (vazia ou recusada, com a borda `destructive`), foto 16:7 com Trocar e Remover no novo `Button` `variant="overlay"` (`bg-card`, borda `border`, `hover:bg-muted`) e, enviando, véu `foreground` a 45% com o percentual e a barra creme.
- 2026-12-14 — Capa padrão de clube (`apps/frontend/public/images/club-cover-default.webp`, 1600×700): ilustração plana com as cores da paleta (fundo `primary` com listras de tinta a 10%, sol âmbar, livros em vinho, creme, âmbar e tinta numa prateleira creme, livro aberto), sem gradiente.
- 2026-12-14 — Revisão, publicado e página do clube (`club-create/a-etapas.html`, telas 5 e 6): o cartão "como aparece na busca" (`.ex-club`, capa 16:7, overline, nome, descrição em 3 linhas e etiquetas `bg-secondary`) é o mesmo na página `/clubs/<slug>`, ampliado (nome em `h1`, descrição inteira), seguido de "Sobre o clube" em linhas `.ex-kv`. Os próximos passos ainda inexistentes do publicado são cartões `surface-paper` desabilitados (opacidade 60%, cursor `not-allowed`) com a etiqueta "Em breve" em `bg-secondary`, que o mockup não desenha. Na página, um rascunho abre com um aviso `wait` com a etiqueta "Rascunho" e o link "Continuar editando". O campo do link com "Copiar" junta a caixa e o botão (`.ex-copy`: cantos internos retos).
- 2026-12-15 — E-mails transacionais (LC-79): direção A, "Carta" (`.docs/mockups/emails/`), escolha da pessoa entre Carta, Ficha e Bilhete. Fundo `background`, wordmark acima de um cartão `card` com borda `border` e 2px; dentro, overline (11px, 0,18em, `muted-foreground`), título Fraunces 28px (24px no celular), corpo Karla 16/26, botão `primary` de 48px "à prova de bala" (largura total abaixo de 480px), o endereço do botão também em texto e uma linha final `muted` sob um filete. Segurança: filete `destructive` de 3px no topo do cartão, overline em `destructive` e o parágrafo "Não foi você?" com filete à esquerda; sem fundo vermelho. Rodapé fora do cartão: por que recebeu, "não responda", suporte (só com `SUPPORT_URL`) e o wordmark com "Leitura em companhia". Pré-cabeçalho oculto e versão em texto puro sempre. HTML de tabelas com estilos em linha e as cores em hex dos tokens (`apps/backend/src/modules/notification/provider/mail-layout.provider.ts`); fontes com fallback Georgia e Arial.
- 2026-12-16 — Leitura atual e cronograma do clube (LC-33): direção B, "Sumário" (`.docs/mockups/club-reading/`), escolha da pessoa entre "Esta etapa", "Sumário" e "Calendário", para quem participa e para quem cria. Cada leitura tem uma página (`/clubs/[slug]/readings/[readingSlug]`) com uma seção `surface-paper` por etapa: número em Fraunces `text-2xl` (`muted`; `wine` na etapa atual), o trecho como título (capítulos quando houver, senão páginas) e, embaixo, páginas, datas e discussão em `text-sm muted`. A etapa atual vem aberta, com materiais e comentários, a borda em `accent` 55% sobre `border` e a etiqueta "Agora" (`accent` 22% sobre `card`, texto tinta); as lidas mostram só as contagens e a etiqueta "Discutida"; as seguintes, fundo `muted` 45% sobre `card`, sem sombra, e um cadeado com "Comentários abrem em…". Faixa de etapas: as marcas da meta do LC-34 (`primary` lida, `accent` atual, `muted` a seguir), uma por etapa. Material: ícone numa caixa 36px `rounded-sm` com borda, título como link e a linha `text-xs muted`. Quem cria edita cada etapa no lugar (`section-open`, Cancelar e Salvar, "Remover etapa" como link `destructive`), com páginas obrigatórias, capítulos opcionais e discussão com data e hora; "Adicionar etapa" é um botão tracejado (`border-muted-foreground`) que sugere a próxima data pela periodicidade. Na página do clube, o cartão "Lendo agora" vai para a coluna da direita (arranjo do LC-29). Até o LC-29, "Lendo agora" é uma seção `surface-paper` acima de "Sobre o clube", com uma linha por leitura (capa `sm`, título, autoria, etapa e discussão em `text-xs muted`, a faixa e "Abrir a leitura"), e "Nova leitura" no cabeçalho da seção para quem gerencia. "Na sua estante", sem o livro na biblioteca, mostra "Adicionar à estante" como botão `outline` `sm`.

## Perguntas em aberto

Nenhuma no momento.
