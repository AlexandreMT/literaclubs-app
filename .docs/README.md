# Documentação do LiteraClubs

Material de produto e design do LiteraClubs, trazido de `app-craft` (o guia de estilo e os mockups de telas feitos antes do código). O código ainda não segue tudo o que está aqui: as decisões e as perguntas em aberto ficam em `design-system/DESIGN.md`.

## Produto

- [`product/literaclubs-prd.pdf`](product/literaclubs-prd.pdf): o PRD. Rede social de clubes de leitura: clubes organizados como cursos (módulos, vídeos, textos, encontros ao vivo), biblioteca pessoal com metas do ano e um marketplace de troca e venda de livros com reputação.

## Design system

- [`design-system/DESIGN.md`](design-system/DESIGN.md): **leia primeiro.** Produto, público e voz (pt-BR, linguagem neutra), clima ("papel e tinta", editorial), marca com a referência técnica (fontes Fraunces e Karla, paleta em oklch, tokens extras, utilitários `surface-paper` e `overline`, padrões de uso), restrições, registro de decisões e perguntas em aberto.
- [`design-system/style-guide/`](design-system/style-guide/index.html): o guia em HTML e CSS puros (16 páginas: cores, tipografia, forma, layout, botões, campos, cartões, seleção, progresso, voz, componentes shadcn). Os padrões das telas usam as classes `.lc-*` e os componentes shadcn, `.ui-*`; os tokens ficam em `assets/tokens.css`.
- `design-system/style-source.md`: escrito pelo `config-theme`, diz de onde veio o tema do frontend e como derivá-lo de novo.

## Mockups de telas

Propostas de layout para telas novas ou redesenhadas, feitas durante o desenvolvimento, antes de virarem código. São temporárias e não são o produto nem o design system: usam o design system, mas não o definem.

- [`mockups/library/`](mockups/library/index.html): a tela **Biblioteca**. Três opções para organizar a estante em Lendo / A ler / Lidos, cada uma com sua tela de estados:
  - **A · Três prateleiras** (recomendada): `a-prateleiras.html`, `a-estados.html`
  - **B · Abas e lista densa**: `b-lista.html`, `b-estados.html`
  - **C · Diário de leitura**: `c-diario.html`, `c-estados.html`
  - `current.html` é a tela como está hoje; `index.html` é o quadro que compara tudo (celular 390 px e desktop 1280 px), com o problema, a recomendação e o que fica em aberto (o modelo de dados ainda não tem o estado "lendo").
- [`mockups/reading/`](mockups/reading/index.html): o **controle de leitura** (LC-34, LC-53 a LC-57), direção **A · Página do livro**. Cada livro tem uma página com as leituras dele (datas, progresso, nota por leitura, observações, citações e releituras). O mockup inclui também adicionar livro, Todos os livros em grade e em lista, e a aba Leituras do clube com o histórico e a meta coletiva:
  - `a-livro.html` e `a-estados.html`: a página do livro e seus estados (lendo sem clube, editar, citar, mudar de estante, reler, leitura anterior)
  - `todos-os-livros.html`, `clube-leituras.html` e `estados-gerais.html`: as telas e os estados que completam a funcionalidade

Os mockups usam os tokens e os padrões do guia (`../../design-system/style-guide/assets/`), então abrir pelo servidor mantém o visual.

## Como abrir

Os dois servidores estáticos estão em `.claude/launch.json`:

- `style-guide`: o guia em http://localhost:4321
- `mockups`: a pasta `.docs` em http://localhost:4322, com os mockups em `/mockups/library/`

Para um mockup novo, crie `mockups/<tela-em-ingles>/` com um `index.html` que compare as opções, e importe os estilos de `../../design-system/style-guide/assets/`.
