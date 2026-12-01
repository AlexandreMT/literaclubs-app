# DESIGN.md · LiteraClubs

> Se este arquivo e o código discordarem, o código vale até a decisão da pessoa. Registre o conflito em Perguntas em aberto.

## Produto

Rede social de clubes de leitura. Leitores entram ou criam clubes (organizados como cursos, com módulos, vídeos, textos e encontros ao vivo), mantêm uma biblioteca pessoal (lidos, não lidos, desejados, disponíveis para troca, lista do ano com metas) e trocam ou vendem livros entre si num marketplace com reputação.
Web responsiva / PWA, sem app nativo no MVP. Trabalho principal da tela mais usada (inferido): encontrar um clube e acompanhar a leitura dele.

## Público e voz

Adultos (18+, idade autodeclarada), leitores no Brasil. Português do Brasil, linguagem neutra quanto a gênero ("pessoas usuárias", "autoria"). Tom acolhedor, literário, frases curtas e concretas ("Procurando nas estantes…", "Leitura em companhia").
Formatos: datas 7 de agosto de 2026 ou 07/08, números com `toLocaleString("pt-BR")`, dinheiro R$ 45,00.

## Clima

Palavras: papel e tinta, editorial, acolhedor (assumed: vêm do código, não da pessoa).
Nunca como:

- SaaS genérico: degradês roxo/azul, cartões muito arredondados, ícones 3D, cara de painel de startup.
- Gamificado infantil: cores saturadas, confete, mascotes, medalhas brilhantes (mesmo havendo níveis e conquistas).
- Classificados lotados: marketplace estilo OLX, preços gritando, banners, poluição visual.
- Feed de rede social: rolagem infinita, contador de curtidas em tudo, bolinhas vermelhas de notificação.

## Marca

Fonte do design system: `literaclubs-estilo-completo/src/styles.css` (Tailwind v4, tokens oklch), extraído do projeto Lovable "Book Club Atlas". Componentes shadcn/ui em `literaclubs-estilo-completo/src/components/ui/` (46, estilo new-york). O guia em HTML `.docs/design-system/style-guide/` espelha essa fonte (registro em `design-sync.json`).

- Logo: wordmark em Fraunces, "Litera" em tinta + "Clubs" em verde-musgo (`site-header.tsx`).
- Cores: fundo creme `#f4eee1`, tinta `#191614`, cartão `#faf6ed`, primary verde-musgo `#3b5946`, accent âmbar `#bd8844`, vinho `#6f1821`, destrutivo `#b12d29`, borda bege `#dbd1c1`.
- Tipografia: Fraunces 600 (títulos, `letter-spacing -0.02em`), Karla 400–700 (texto).
- Forma: `rounded-sm` (2px) é o padrão das telas; `--radius` 6px só nos componentes shadcn.
- Superfícies: `surface-paper` (cartão + borda 1px + sombra de papel), `--shadow-lift` para elevação.
- Detalhes: `overline` (11px, caixa alta, 0,18em), `<em>` em vinho dentro de h1/h2, seleção de texto em vinho.

## Referências

Nenhuma ainda (ver Perguntas em aberto).

## Restrições

- Celular primeiro e desktop; container `max-w-6xl` (1152px) com 20px de margem lateral.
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

## Perguntas em aberto

- Referências visuais: nenhuma escolhida. Pedir 2–5 com o que pegar e o que evitar.
- Tema escuro: criar um da marca ou não ter?
- Contraste: o âmbar (`text-accent`) sobre o creme dá 2,7:1, abaixo do AA (4,5:1 texto, 3:1 texto grande). Hoje é usado em `overline` sobre creme e nos números das seções legais. Escurecer o âmbar para texto ou usá-lo só sobre fundo escuro?
- Raio: as telas usam 2px e o shadcn usa 6px. Unificar em 2px?
- Tokens de gráfico (`--chart-*`) e de sidebar (`--sidebar-*`) são os padrões do shadcn (laranja, azul-ardósia), fora da paleta. Adaptar?
- Telas 404 e de erro em `__root.tsx` estão em inglês e com `rounded-md`; traduzir e alinhar.
- Foto do hero (`hero-reading-community.jpg`) não veio na extração.
- Foco visível: botões, abas, chips e cartões feitos à mão não têm estilo de foco. Adotar o proposto (contorno 2px em `--ring`)?
- Campos: três receitas diferentes (fundo `bg-card`/`bg-background`, foco ausente/`border-ring`/`border-primary`). Unificar na primeira?
- Três desenhos de abas (segmentado, sublinhado, Tabs do shadcn). Qual fica?
- No shadcn, `outline` e `ghost` ficam âmbar no hover porque `--accent` é âmbar. Trocar o hover para `bg-muted`?
- O cabeçalho esconde a navegação abaixo de 768px e não tem menu no celular.
- A nota do anunciante usa ponto decimal ("4.8"); em pt-BR seria "4,8".
- Palavras do clima marcadas como (assumed).
