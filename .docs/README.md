# Documentação do LiteraClubs

Material de produto e design do LiteraClubs, trazido de `app-craft` (o guia de estilo e as explorações feitas antes do código). O código ainda não segue tudo o que está aqui: as decisões e as perguntas em aberto ficam em `design-system/DESIGN.md`.

## Produto

- [`product/literaclubs-prd.pdf`](product/literaclubs-prd.pdf): o PRD. Rede social de clubes de leitura: clubes organizados como cursos (módulos, vídeos, textos, encontros ao vivo), biblioteca pessoal com metas do ano e um marketplace de troca e venda de livros com reputação.

## Design system

- [`design-system/DESIGN.md`](design-system/DESIGN.md): **leia primeiro.** Produto, público e voz (pt-BR, linguagem neutra), clima ("papel e tinta", editorial), marca, restrições, registro de decisões e perguntas em aberto.
- [`design-system/GUIA-DE-ESTILO.md`](design-system/GUIA-DE-ESTILO.md): a referência técnica: fontes (Fraunces e Karla), paleta em oklch, tokens extras (`--shadow-paper`, `--gradient-hero`), utilitários (`surface-paper`, `overline`) e padrões de uso.
- [`design-system/design-sync.json`](design-system/design-sync.json): o registro de sincronização entre os tokens do código de origem e o guia em HTML.
- [`design-system/style-guide/`](design-system/style-guide/index.html): o guia em HTML e CSS puros (16 páginas: cores, tipografia, forma, layout, botões, campos, cartões, seleção, progresso, voz, componentes shadcn). Os padrões das telas usam as classes `.lc-*` e os componentes shadcn, `.ui-*`; os tokens ficam em `assets/tokens.css`.
- `design-system/style-source.md`: escrito pelo `config-theme`, diz de onde veio o tema do frontend e como derivá-lo de novo.

## Explorações de telas

Propostas para telas novas ou redesenhadas, antes de virarem código. São temporárias e não são o produto.

- [`explorations/library/`](explorations/library/index.html): a tela **Biblioteca**. Três opções para organizar a estante em Lendo / A ler / Lidos, cada uma com sua tela de estados:
  - **A · Três prateleiras** (recomendada): `a-prateleiras.html`, `a-estados.html`
  - **B · Abas e lista densa**: `b-lista.html`, `b-estados.html`
  - **C · Diário de leitura**: `c-diario.html`, `c-estados.html`
  - `current.html` é a tela como está hoje; `index.html` é o quadro que compara tudo (celular 390 px e desktop 1280 px), com o problema, a recomendação e o que fica em aberto (o modelo de dados ainda não tem o estado "lendo").

As explorações usam os tokens e os padrões do guia (`../../design-system/style-guide/assets/`), então abrir pelo servidor mantém o visual.

## Como abrir

Os dois servidores estáticos estão em `.claude/launch.json`:

- `style-guide`: o guia em http://localhost:4321
- `explorations`: a pasta `.docs` em http://localhost:4322, com as explorações em `/explorations/library/`

Para uma exploração nova, crie `explorations/<tela-em-ingles>/` com um `index.html` que compare as opções, e importe os estilos de `../../design-system/style-guide/assets/`.
