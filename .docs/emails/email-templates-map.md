# Mapa dos e-mails do LiteraClubs e prompts para os templates

Levantamento de 2026-12-15. Tarefa do board: **LC-79 · E-mails transacionais** (Ref. PRD 7.19 e 7.1; REQ-1 para cadastro, login e recuperação).

## Como o envio funciona hoje

- Contrato: `MailSenderProvider.send({ to, template, params })` em `modules/notification/src/email/provider/mail-sender.provider.ts`.
- Implementação: `QueuedMailSender` (enfileira) em `apps/backend/src/modules/notification/provider/queued-mail-sender.provider.ts`; o `MailDeliveryWorker` envia via `SmtpMailTransport` (nodemailer). Em desenvolvimento cai no Mailpit (`SMTP_HOST=localhost`, `SMTP_PORT=1025`).
- Remetente: `MAIL_FROM="LiteraClubs <nao-responda@literaclubs.local>"`.
- Texto dos e-mails: `apps/backend/src/modules/account/messages/pt-BR.json`, registrado no boot pelo `AccountModule` no `MailTemplateRegistry`.
- Formato de um template: `subject`, uma lista de `paragraphs` e uma `action` opcional (`label` + `url`). Os parâmetros entram como `{nome}`; um parâmetro que falta faz o envio falhar com `MAIL_TEMPLATE_PARAM_MISSING`.
- O HTML gerado segue o layout "Carta" (`mail-layout.provider.ts`): cabeçalho com a marca, cartão de até 600 px, título, parágrafos, botão de 48 px, link em texto, rodapé e pré-cabeçalho (preheader). A versão em texto puro sai junto.
- Entrega: `send` só aceita o e-mail e o grava na fila `mail.send` (pg-boss, no próprio Postgres, atrás de `JobQueueProvider`); `Result.ok()` significa "aceito para envio". O `MailDeliveryWorker` envia em segundo plano, com 6 tentativas e espera crescente a partir de 30 segundos (cerca de 30 minutos no total) e validade de 24 horas. O job que esgota as tentativas vai para a fila morta `mail.send.dead`, guardada por 7 dias; o job concluído é apagado na hora. A entrega é **pelo menos uma vez**: se o processo cair no meio de um envio, o e-mail é tentado de novo e um duplicado raro é aceito. O conteúdo do job fica no banco sem criptografia, e nenhum log leva endereço, parâmetros, texto ou chave do template.
- Hoje todo contexto da aplicação (API, `mail:samples`, outros comandos) sobe o worker de entrega; uma chave para ligar ou desligar o worker vem com a separação planejada do worker.

## Inventário

| #   | Chave do template                 | Situação  | Disparo                                           | Destinatário                      | Parâmetros                                           |
| --- | --------------------------------- | --------- | ------------------------------------------------- | --------------------------------- | ---------------------------------------------------- |
| 1   | `account.emailChangeConfirmation` | Existe    | Pedido de troca de e-mail, endereço novo livre    | E-mail **novo**                   | `name`, `link`                                       |
| 2   | `account.emailChangeNotice`       | Existe    | Pedido de troca de e-mail (sempre)                | E-mail **atual**                  | `name`, `maskedEmail`                                |
| 3   | `account.emailInUseNotice`        | Existe    | Pedido de troca para um endereço que já tem conta | Dono do endereço pedido           | nenhum                                               |
| 4   | `account.passwordChangedNotice`   | Existe    | Troca de senha no perfil                          | E-mail da conta                   | `name`                                               |
| 5   | `account.emailVerification`       | **Falta** | Cadastro                                          | E-mail cadastrado                 | `name`, `link`                                       |
| 6   | `account.passwordReset`           | **Falta** | "Esqueci minha senha"                             | E-mail informado (se tiver conta) | `name`, `link`                                       |
| 7   | `club.joinRequestReceived`        | **Falta** | Pedido de entrada em clube com aprovação          | Moderação do clube                | `moderatorName`, `requesterName`, `clubName`, `link` |
| 8   | `club.joinRequestApproved`        | **Falta** | Pedido aprovado                                   | Quem pediu                        | `name`, `clubName`, `link`                           |

Os nomes das chaves 5 a 8 são sugestões; seguem o padrão `<módulo>.<camelCase>`.

O que **não existe** no código hoje: o cadastro (`POST /api/v1/auth/sign-up`, `CreateUser`) não envia nada e não pede confirmação; não há fluxo de recuperação de senha (nem rota, nem use case, nem link na tela de entrar); o módulo `club` tem o status `requested` na `Membership`, mas nenhum use case de pedir entrada ou aprovar, e nenhum e-mail.

## Problemas encontrados

1. **Sem identidade visual**: o HTML é cru. LC-79 pede "Modelos com a identidade visual da marca". Precisa de um layout base (cabeçalho com o wordmark, corpo, botão, rodapé) aplicado a todos os templates.
2. ~~**Envio síncrono e sem nova tentativa**~~ (feito no LC-79, agora em fila): o listener chama o SMTP dentro do evento em processo e só registra um aviso se falhar; o e-mail de confirmação (1) é enviado dentro da requisição, que responde `MAIL_DELIVERY_FAILED`. LC-79 pede envio em segundo plano com nova tentativa.
3. **Becos sem saída no texto**: o aviso de senha alterada (4) diz "recupere o acesso", e não há recuperação de senha; o aviso de troca de e-mail (2) diz "troque sua senha", sem link para o perfil. Os dois precisam de um botão e dependem do fluxo de recuperação (6).
4. **Remetente `.local`**: `nao-responda@literaclubs.local` não entrega fora do Mailpit. Falta o domínio real com SPF, DKIM e DMARC e a escolha do provedor (SendGrid ou Brevo, segundo a página "Notificações e e-mail"), atrás do contrato `.provider.ts`.
5. **Sem pré-cabeçalho e sem rodapé**: nenhum template diz por que a pessoa recebeu o e-mail nem como falar com o suporte.
6. **Só pt-BR**: a cópia está num JSON só; LC-79 pede textos prontos para tradução. A estrutura já permite um arquivo por idioma, mas o envio não escolhe idioma.

---

## Contexto comum a todos os prompts

Cole este bloco antes de qualquer prompt abaixo.

```text
Você vai desenhar o template de um e-mail transacional do LiteraClubs, uma rede social de clubes de leitura para leitores adultos no Brasil.

Marca e voz
- Português do Brasil, linguagem neutra quanto a gênero ("pessoa", "quem pediu"), tom acolhedor e literário, frases curtas e concretas. Nada de "Prezado(a)".
- Clima: papel e tinta, editorial. Nunca SaaS genérico (degradê roxo/azul, cartões muito arredondados), nunca infantil (confete, mascote), nunca marketing gritante.
- Logo: wordmark em Fraunces 600, "Litera" em tinta #191614 e "Clubs" em verde-musgo #3b5946.
- Títulos em Fraunces 600 (letter-spacing -0.02em); corpo em Karla 400. Fallback para clientes que não carregam fontes: Georgia, serif para títulos; Arial, Helvetica, sans-serif para o corpo.
- Cores: fundo creme #f4eee1; cartão #faf6ed com borda 1px #dbd1c1; texto #191614; texto secundário marrom-acinzentado (~#6f675c); link e botão padrão verde-musgo #3b5946 com texto creme #f7f2e6; âmbar #bd8844 só como fundo (nunca texto sobre claro); vinho #6f1821 para ênfase rara; vermelho #b12d29 só para alertas de segurança.
- Cantos de 2px (visual "papel"), sem sombras fortes, sem gradientes, sem imagens decorativas pesadas.

Restrições técnicas de e-mail
- HTML de e-mail: tabelas, CSS inline, largura máxima 600px, um botão "à prova de bala" (tabela com link), sem JavaScript, sem fontes obrigatórias, funcional sem imagens (logo também em texto).
- Contraste WCAG AA, alvo de toque do botão com pelo menos 44px de altura, legível em celular primeiro.
- Inclua um pré-cabeçalho (preheader) oculto e uma versão em texto puro.
- Sempre mostre o link do botão também em texto, abaixo dele ("Se o botão não funcionar, copie este endereço: ...").
- Rodapé: por que a pessoa recebeu o e-mail, "Este é um e-mail automático; não responda." e um contato de suporte (placeholder {supportUrl}).
- Variáveis entre chaves, exatamente com estes nomes: {name}, {link} etc. Não invente variáveis além das listadas no prompt, exceto {supportUrl} e {appUrl} do rodapé.
- Todo texto visível precisa estar em um arquivo de tradução (pt-BR primeiro), nada fixo no HTML: entregue a cópia separada em JSON com as chaves subject, preheader, title, paragraphs[], action.label, footer.
- Nunca coloque no e-mail o endereço completo de outra pessoa, senhas, tokens visíveis ou dados que não sejam do destinatário.

Entregue: (1) o HTML do template com as variáveis, (2) a versão em texto puro, (3) o JSON de cópia em pt-BR, (4) uma pré-visualização com valores de exemplo.
```

---

## 1. Confirmação do e-mail novo · `account.emailChangeConfirmation`

```text
E-mail: confirmação do endereço novo na troca de e-mail.

Quando é enviado: a pessoa, logada, pede no perfil para trocar o e-mail da conta, digitando o endereço novo e a senha atual. Se o endereço novo não pertence a nenhuma conta, este e-mail vai para o endereço NOVO.
Destinatário: o endereço novo (que ainda não está na conta).
Variáveis: {name} (nome da pessoa no perfil), {link} (URL https://<app>/confirm-email?token=<token de 43 caracteres>).
Regras de negócio que o texto precisa respeitar:
- O link vale por 24 horas e só uma vez. Um pedido novo invalida o anterior.
- Abrir o link não confirma sozinho: a página tem um botão "Confirmar e-mail". O e-mail deve dizer "abra o link e confirme", não "clique para confirmar automaticamente".
- Até confirmar, o e-mail antigo continua valendo para entrar.
- Se não foi a pessoa, basta ignorar: nada muda na conta.
Ação principal: botão "Confirmar e-mail novo" → {link}.
Tom: direto, tranquilizador. Não é alerta de segurança.
Cópia atual (pode melhorar):
  Assunto: "Confirme seu e-mail novo no LiteraClubs"
  "Olá, {name}." / "Você pediu para usar este endereço na sua conta do LiteraClubs. Confirme pelo botão abaixo; o link vale por 24 horas." / "Se não foi você, ignore esta mensagem: nada muda na conta."
```

## 2. Aviso de pedido de troca ao e-mail atual · `account.emailChangeNotice`

```text
E-mail: aviso de segurança ao endereço ATUAL de que alguém pediu para trocar o e-mail da conta.

Quando é enviado: sempre que a conta pede uma troca de e-mail, tanto quando o endereço novo está livre quanto quando já pertence a outra conta (o texto é o mesmo nos dois casos, de propósito, para não revelar se o endereço existe).
Destinatário: o e-mail atual da conta.
Variáveis: {name}, {maskedEmail} (o endereço novo mascarado, por exemplo "jo***@g***.com"; nunca o endereço completo).
Regras de negócio:
- O e-mail atual continua valendo até a confirmação do novo.
- Se não foi a pessoa, alguém conhece a senha: o e-mail precisa levar à troca de senha.
Ação principal: botão "Trocar minha senha" → {securityUrl} (página de segurança do perfil: https://<app>/profile). Hoje o template não tem botão; esta variável é nova e precisa ser adicionada no backend.
Ação secundária (texto): se a pessoa não lembra a senha, "Esqueci minha senha" → {passwordResetUrl} (depende do fluxo do e-mail 6).
Tom: alerta de segurança calmo; destaque discreto (borda ou faixa vermelha #b12d29 fina), sem alarmismo.
Cópia atual:
  Assunto: "Pedido de troca de e-mail no LiteraClubs"
  "Olá, {name}." / "Pediram para trocar o e-mail desta conta para {maskedEmail}. Este endereço continua valendo até a confirmação." / "Se não foi você, troque sua senha."
```

## 3. Aviso de tentativa de uso de e-mail já cadastrado · `account.emailInUseNotice`

```text
E-mail: aviso ao dono de um endereço que outra conta tentou usar.

Quando é enviado: uma pessoa logada em OUTRA conta pediu para trocar o e-mail dela para este endereço, que já pertence a uma conta. A troca não acontece e nenhum link é gerado.
Destinatário: o endereço pedido (dono da conta existente).
Variáveis: nenhuma. Não há nome (a outra conta não pode revelar quem é este destinatário nem vice-versa). Não cite quem tentou.
Regras de negócio:
- Nada mudou na conta do destinatário.
- Pode ter sido engano de digitação de outra pessoa; não precisa de ação.
Ação: nenhuma obrigatória. Opcional: link discreto "Entrar no LiteraClubs" → {appUrl}/sign-in.
Tom: informativo, curto, sem alarme.
Cópia atual:
  Assunto: "Alguém tentou usar seu e-mail no LiteraClubs"
  "Alguém pediu para usar este endereço em outra conta do LiteraClubs. Nada mudou na sua conta." / "Se não foi você, pode ignorar esta mensagem."
Observação: a segunda frase não faz sentido (quem pediu foi outra conta, não o destinatário). Reescreva.
```

## 4. Aviso de senha alterada · `account.passwordChangedNotice`

```text
E-mail: aviso de que a senha da conta foi alterada.

Quando é enviado: logo depois que a pessoa troca a senha no perfil (informando a senha atual). No futuro também depois de redefinir a senha pelo fluxo "Esqueci minha senha".
Destinatário: o e-mail da conta.
Variáveis: {name}; novas sugeridas: {changedAt} (data e hora em Brasília, formato "15 de dezembro de 2026, 14:32"; o backend guarda em UTC e converte só na hora de exibir), {passwordResetUrl}.
Regras de negócio:
- Se foi a pessoa, não precisa fazer nada.
- Se não foi, a conta pode estar comprometida: precisa de um caminho para recuperar o acesso.
Ação principal: botão "Não fui eu: recuperar acesso" → {passwordResetUrl}. Hoje o texto manda "recuperar o acesso", mas o fluxo não existe: depende do e-mail 6.
Tom: alerta de segurança calmo, como o e-mail 2.
Cópia atual:
  Assunto: "Sua senha do LiteraClubs foi alterada"
  "Olá, {name}." / "A senha da sua conta acabou de ser alterada." / "Se não foi você, recupere o acesso e fale com a gente."
```

## 5. Verificação de conta no cadastro · `account.emailVerification` (falta)

```text
E-mail: boas-vindas com verificação do endereço, logo depois do cadastro.

Quando é enviado: a pessoa cria a conta (nome, e-mail, senha) em /sign-up. Hoje o cadastro não envia nada e o e-mail nunca é verificado; este é um fluxo novo (LC-79, REQ-1 "Autenticação por e-mail").
Destinatário: o e-mail cadastrado.
Variáveis: {name}, {link} (sugestão: https://<app>/verify-email?token=<token>, mesmo gerador de token seguro da troca de e-mail, guardado só como hash).
Regras de negócio a decidir antes do layout (deixe placeholders se não souber):
- Validade do link (sugestão: 24 horas, como a troca de e-mail) e opção de reenviar pela tela.
- O que a pessoa pode fazer antes de verificar (sugestão: entrar e navegar, mas não publicar clube nem entrar em clube).
- Se o endereço já tem conta, o cadastro hoje responde EMAIL_ALREADY_IN_USE; avaliar mandar o e-mail 3 ou um aviso "você já tem conta" em vez de revelar isso na tela.
Ação principal: botão "Confirmar meu e-mail" → {link}.
Conteúdo extra opcional (curto): uma frase de boas-vindas e o próximo passo ("Encontre um clube" → {appUrl}/clubs). Nada de lista longa de recursos.
Tom: acolhedor, celebração discreta. "Leitura em companhia" combina com a voz da marca.
```

## 6. Recuperação de senha · `account.passwordReset` (falta)

```text
E-mail: link para criar uma senha nova ("Esqueci minha senha").

Quando é enviado: a pessoa, deslogada, informa o e-mail na tela "Esqueci minha senha" (a ser criada, com link na tela /sign-in). O fluxo inteiro é novo (REQ-1 "Login e recuperação de senha").
Destinatário: o e-mail informado, só se tiver conta. A tela responde a mesma coisa nos dois casos ("Se houver uma conta com este e-mail, enviamos um link"), para não revelar quem tem conta.
Variáveis: {name}, {link} (sugestão: https://<app>/reset-password?token=<token>), {expiresInMinutes} (sugestão: 60).
Regras de negócio:
- Link de uso único, curto (sugestão: 1 hora), guardado só como hash; um pedido novo invalida o anterior.
- Ao definir a senha nova, as sessões abertas devem cair, e o e-mail 4 é enviado.
- Se não foi a pessoa, ignorar: a senha atual continua valendo.
Ação principal: botão "Criar senha nova" → {link}.
Tom: objetivo e tranquilizador. Não usar vermelho: não é alerta, é um pedido da própria pessoa.
```

## 7. Pedido de entrada recebido (moderação) · `club.joinRequestReceived` (falta)

```text
E-mail: aviso à moderação de um clube de que alguém pediu para entrar.

Quando é enviado: num clube com política de entrada "com aprovação" (JoinPolicy.APPROVAL), uma pessoa pede para entrar; a participação fica com status "requested". O use case de pedir entrada ainda não existe (LC-79: "solicitação recebida").
Destinatário: quem modera o clube (dono e moderação com a permissão de aprovar). Um e-mail por pessoa.
Variáveis: {moderatorName}, {requesterName}, {clubName}, {link} (sugestão: https://<app>/clubs/<slug>/requests).
Regras a decidir:
- Agrupar vários pedidos num resumo (por exemplo, no máximo um e-mail por hora por clube) para não lotar a caixa da moderação; se agrupar, a variável vira {requestCount} e uma lista curta de nomes.
- Não mostrar o e-mail de quem pediu, só o nome público.
Ação principal: botão "Ver pedido" → {link}. A aprovação acontece no app, não no e-mail (sem botões "Aprovar" e "Recusar" que agem direto).
Tom: neutro e útil, sem urgência artificial.
```

## 8. Entrada aprovada · `club.joinRequestApproved` (falta)

```text
E-mail: aviso de que o pedido para entrar num clube foi aprovado.

Quando é enviado: a moderação aprova o pedido; a participação passa de "requested" para "active". O use case de aprovar ainda não existe (LC-79: "aprovação em clube").
Destinatário: quem pediu para entrar.
Variáveis: {name}, {clubName}, {link} (https://<app>/clubs/<slug>), opcional {clubCoverUrl} (capa do clube 16:7; sem capa, usar a capa padrão; precisa de texto alternativo e o e-mail deve funcionar sem imagem).
Ação principal: botão "Ir para o clube" → {link}.
Tom: acolhedor, a pessoa está chegando num grupo de leitura. Celebração discreta, sem confete.
Observação: recusa não manda e-mail no escopo do LC-79; se for decidido mandar, é um template separado e neutro.
```

---

## Ajustes no código para os e-mails ficarem funcionais

Para cada template mockado, a implementação precisa:

1. ~~**Layout base no `MailRenderer`**~~ (feito no LC-79): trocar o HTML de `<p>` soltos por um layout com cabeçalho, título, parágrafos, botão, link em texto e rodapé, e acrescentar `preheader` e `title` ao formato `MailTemplateCopy`. Continuar escapando todo parâmetro.
2. **Variáveis novas**: `securityUrl`, `passwordResetUrl`, `changedAt`, `appUrl`, `supportUrl` montados no backend a partir de `APP_URL` (como já é feito com `/confirm-email` no `MeProfileController`).
3. **Fluxos que faltam**: verificação de conta (5), recuperação de senha (6) com páginas no frontend, e pedir entrada e aprovar no clube (7, 8), cada um com sua tarefa no board.
4. ~~**Envio em segundo plano com nova tentativa**~~ (feito no LC-79, fila pg-boss), para o SMTP lento ou fora do ar não travar a requisição nem perder o e-mail.
5. **Provedor real** no lugar das configurações SMTP atrás de `SmtpMailTransport` (qualquer provedor SMTP, via `.env`; SendGrid ou Brevo, decisão a registrar em _Tecnologias e Decisões Técnicas_), domínio próprio com SPF, DKIM e DMARC e `MAIL_FROM` no domínio real.
6. **Idioma**: escolher o arquivo de cópia pelo idioma da conta quando houver mais de um.
7. ~~**Testes**~~ (feito no LC-79): um teste por template que renderiza com valores de exemplo e confere que nenhuma variável fica sem valor; conferência visual no Mailpit (`http://localhost:8025`).

---

## Verificação (2026-12-15)

Os 8 e-mails de exemplo (`npm --workspace apps/backend run mail:samples`) foram enfileirados com o `npm run dev` no ar e chegaram ao Mailpit pelo worker.

**Visual (HTML, medido no navegador embutido em 320, 414 e 900 px):** em todos os 8, sem rolagem horizontal; cartão de 296 px (320), 390 px (414) e 600 px (900), centralizado, com 12 px de margem em tela estreita e 150 px de cada lado em 900 px; botão de 48 px de altura em todos os que têm botão (os dois avisos sem botão são o 3, tentativa de uso do e-mail, e o 4, senha alterada); barra de alerta vermelha na senha alterada; link em texto nos que têm botão; capa no e-mail 8, e com as imagens desligadas a célula mantém a cor `#ebe2d1` e mostra o texto alternativo. Ajuste feito: o texto "Se o botão não funcionar…" quebrava no meio da palavra (`word-break: break-all` no parágrafo); agora só o endereço quebra em qualquer ponto.

**HTML Check (Mailpit, 188 testes por mensagem):**

| Mensagem                  | Suportado | Parcial | Não suportado |
| ------------------------- | --------- | ------- | ------------- |
| Entrada aprovada (8)      | 92,2%     | 4,6%    | 3,2%          |
| Pedido de entrada (7)     | 92,6%     | 4,2%    | 3,2%          |
| Senha nova (6)            | 92,4%     | 4,5%    | 3,1%          |
| Boas-vindas (5)           | 92,7%     | 4,3%    | 3,0%          |
| Senha alterada (4)        | 91,7%     | 4,9%    | 3,4%          |
| Tentativa de uso (3)      | 91,7%     | 4,7%    | 3,6%          |
| Aviso de troca (2)        | 92,7%     | 4,5%    | 2,8%          |
| Confirmar e-mail novo (1) | 92,7%     | 4,3%    | 3,0%          |

Os recursos abaixo são os que o Mailpit marca como "não suportado" (n) ou "parcial" (p) em clientes do objetivo 1 (Gmail web, Android e iOS; Outlook Windows, web e apps; Apple Mail e iOS Mail; Yahoo; Thunderbird). Os dados vêm do `html-check` do e-mail 8; os 8 e-mails têm o mesmo conjunto de avisos. Nenhum quebra o layout, e cada um tem uma alternativa que o mantém:

| Recurso                                                                                                                                    | Onde é "não suportado" (n) ou "parcial" (p)                                                                                | O que mantém o layout                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@media`                                                                                                                                   | n: Outlook Windows e Windows Mail, Thunderbird, Gmail web no celular; p: Outlook, Gmail, Yahoo                             | Só ajusta telas pequenas; o estilo em linha já dá uma coluna de até 600 px com `width="100%"`                                                                                                                                     |
| `<style>`                                                                                                                                  | n: Gmail web no celular; p: Outlook Windows, Gmail, Yahoo                                                                  | Todo o layout está em estilo em linha e em atributos de tabela; o `<style>` só tem `@media` e reset                                                                                                                               |
| `<link>` e `@font-face`                                                                                                                    | n: Gmail (menos web no desktop, parcial), Outlook (macOS, web, apps, Windows Mail), Yahoo, Thunderbird; p: Outlook Windows | Pilhas de fontes `Fraunces, Georgia, serif` e `Karla, Arial, sans-serif`; a fonte web é só um acréscimo                                                                                                                           |
| `max-width`                                                                                                                                | n: Outlook Windows 2007 a 2016; p: Outlook Windows Mail, Yahoo iOS, iOS Mail                                               | Tabela fantasma de 600 px dentro de comentário condicional `mso`; a tabela interna é `width="100%"`                                                                                                                               |
| `background`                                                                                                                               | n: Outlook Windows Mail (2019); p: Outlook Windows, Gmail web, Yahoo                                                       | Atributo `bgcolor` em `<body>`, tabelas e células, além do `background` em linha                                                                                                                                                  |
| `<body>`                                                                                                                                   | n: Outlook macOS, iOS e Android, Yahoo iOS e Android; p: Gmail, Outlook web, Yahoo web                                     | A cor de fundo e o texto ficam na tabela externa e na célula, não dependem do `<body>`                                                                                                                                            |
| `white-space`                                                                                                                              | n: Outlook Windows e Windows Mail; p: Gmail, Yahoo, Outlook macOS e apps                                                   | Só mantém "e-mail" junto; sem ele a palavra pode quebrar no hífen. O botão do Outlook Windows é VML (`v:roundrect`)                                                                                                               |
| `word-break`                                                                                                                               | n: Outlook Windows Mail, Yahoo (web, iOS, Android); p: Gmail, Outlook, Apple Mail                                          | O endereço do link alternativo leva `<wbr>` depois de `/ ? & = . -` e a cada 20 caracteres; `break-all` fica como reforço                                                                                                         |
| `opacity`, `max-height`, `overflow`, `display:none`                                                                                        | n: Outlook Windows e Windows Mail, Yahoo, Gmail web no celular (conforme o recurso); p: demais                             | Só escondem o pré-cabeçalho: `display:none` + `mso-hide:all` + `max-height:0` + `overflow:hidden` + `opacity:0` juntos, de modo que basta um funcionar; sem eles o pré-cabeçalho aparece como texto discreto, sem mexer no layout |
| `margin`, `padding`, `text-align`, `display`, `font-weight`, `letter-spacing`, `text-decoration`, `border`, `border-radius`, `line-height` | só p, no Outlook Windows e, em alguns, Yahoo ou Gmail                                                                      | O espaçamento usa `padding` de célula e atributos de tabela; `border-radius` de 2 px é só enfeite                                                                                                                                 |

**Resiliência (por conta de teste local):** com o Mailpit parado (`docker stop literaclubs-mailpit`), o pedido de troca de e-mail em `POST /api/v1/me/email-change` respondeu 204. Os jobs ficaram em `retry` no `pgboss.job` com o erro `ECONNREFUSED` (sem endereço no campo de saída). O log do API mostrou, sem nenhum endereço, chave de template ou parâmetro:

```text
WARN [PgBossJobQueue] Job 971d35d7-… on mail.send failed, will retry: AggregateError ESOCKET
```

Com o Mailpit de volta (`docker start`), a confirmação e o aviso chegaram na tentativa seguinte, cerca de 100 segundos depois, e a tabela de jobs esvaziou. O Mailpit guarda as mensagens só em memória, então elas somem quando o contêiner reinicia.
