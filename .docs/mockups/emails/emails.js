/*
 * Mockup · E-mails transacionais (LC-79), direção A "Carta", escolhida em 2026-12-15. Referência; não é o produto.
 * A cópia em pt-BR dos 8 e-mails do mapa (.docs/emails/email-templates-map.md), os valores
 * de exemplo e as funções comuns às direções. Uma cópia só: as direções mudam o layout,
 * não o texto. A direção B usa também `lede`, `facts` e `branches`.
 */

const TOKEN = "q7Vb3kZ0rT9wLx2mN8pS4dH6fJ1cY5uE0aG3iK7oQ2e"; // 43 caracteres, como o gerador real

// Cores do guia (oklch de tokens.css convertidas para hex: e-mail não lê variáveis CSS).
const C = {
  bg: "#f4eee1", // background
  card: "#faf6ed", // card
  ink: "#191614", // foreground
  muted: "#635b4f", // muted-foreground
  border: "#dbd1c1", // border
  secondary: "#ebe2d1", // secondary
  primary: "#3b5946", // primary
  primaryFg: "#f9f4e7", // primary-foreground
  accent: "#bd8844", // accent: só fundo ou borda, nunca texto sobre claro
  wine: "#6f1821",
  red: "#b12d29", // destructive: só alertas de segurança
};

const SAMPLE = {
  name: "Marina Couto",
  maskedEmail: "ma***@g***.com",
  changedAt: "15 de dezembro de 2026, 14:32",
  expiresInMinutes: "60",
  moderatorName: "Helena Prado",
  requesterName: "Joaquim Barreto",
  clubName: "Leituras de Domingo: clássicos brasileiros",
  appUrl: "https://literaclubs.com.br",
  supportUrl: "https://literaclubs.com.br/help",
  securityUrl: "https://literaclubs.com.br/profile",
  passwordResetUrl: "https://literaclubs.com.br/forgot-password",
  clubCoverUrl: "club-cover-default.webp",
};

const EMAILS = [
  {
    n: 1,
    key: "account.emailChangeConfirmation",
    label: "Confirmação do e-mail novo",
    exists: true,
    kind: "account",
    to: "marina.couto@gmail.com",
    sample: { link: `https://literaclubs.com.br/confirm-email?token=${TOKEN}` },
    current: {
      subject: "Confirme seu e-mail novo no LiteraClubs",
      paragraphs: [
        "Olá, {name}.",
        "Você pediu para usar este endereço na sua conta do LiteraClubs. Confirme pelo botão abaixo; o link vale por 24 horas.",
        "Se não foi você, ignore esta mensagem: nada muda na conta.",
      ],
      action: { label: "Confirmar e-mail", url: "{link}" },
    },
    subject: "Confirme seu e-mail novo no LiteraClubs",
    preheader: "Abra o link e confirme na página. Ele vale por 24 horas.",
    overline: "Sua conta",
    title: "Confirme seu e-mail novo",
    greeting: "Olá, {name}.",
    paragraphs: [
      "Você pediu para usar este endereço na sua conta do LiteraClubs. Abra o link abaixo e confirme na página; ele vale por 24 horas e uma só vez.",
      "Até lá, você continua entrando com o e-mail de sempre.",
    ],
    action: { label: "Confirmar e-mail novo", url: "{link}" },
    after: "Se não foi você, ignore esta mensagem: nada muda na conta.",
    lede: "Você pediu para usar este endereço na sua conta. Abra o link e confirme na página.",
    facts: [
      ["Validade", "24 horas, uma só vez"],
      ["Até confirmar", "Você entra com o e-mail de sempre"],
    ],
    footerReason: "Você recebeu este e-mail porque alguém pediu para usar este endereço numa conta do LiteraClubs.",
    signoff: "Equipe LiteraClubs",
  },
  {
    n: 2,
    key: "account.emailChangeNotice",
    label: "Aviso de troca ao e-mail atual",
    exists: true,
    kind: "security",
    to: "marina@exemplo.com.br",
    sample: {},
    current: {
      subject: "Pedido de troca de e-mail no LiteraClubs",
      paragraphs: [
        "Olá, {name}.",
        "Pediram para trocar o e-mail desta conta para {maskedEmail}. Este endereço continua valendo até a confirmação.",
        "Se não foi você, troque sua senha.",
      ],
    },
    subject: "Pedido de troca de e-mail na sua conta do LiteraClubs",
    preheader: "Este endereço continua valendo até o novo ser confirmado.",
    overline: "Segurança",
    title: "Pediram para trocar o e-mail da sua conta",
    greeting: "Olá, {name}.",
    paragraphs: [
      "Recebemos um pedido para trocar o e-mail da sua conta para {maskedEmail}. Este endereço continua valendo até o novo ser confirmado.",
      "Foi você? Então não precisa fazer nada.",
    ],
    alert: "Não foi você? Alguém pode saber sua senha. Troque-a agora; o pedido não vale sem a confirmação no endereço novo.",
    action: { label: "Trocar minha senha", url: "{securityUrl}" },
    secondary: { text: "Não lembra a senha atual?", label: "Criar uma senha nova", url: "{passwordResetUrl}" },
    lede: "Recebemos um pedido para trocar o e-mail da sua conta. Este endereço continua valendo até o novo ser confirmado.",
    facts: [
      ["Endereço novo", "{maskedEmail}"],
      ["Este endereço", "Continua valendo"],
    ],
    branches: [
      ["Foi você?", "Não precisa fazer nada."],
      ["Não foi você?", "Alguém pode saber sua senha. Troque-a agora."],
    ],
    footerReason: "Você recebeu este e-mail porque ele é o endereço da sua conta no LiteraClubs.",
    signoff: "Equipe LiteraClubs",
  },
  {
    n: 3,
    key: "account.emailInUseNotice",
    label: "E-mail já cadastrado em uso",
    exists: true,
    kind: "account",
    to: "marina.couto@gmail.com",
    sample: {},
    current: {
      subject: "Alguém tentou usar seu e-mail no LiteraClubs",
      paragraphs: [
        "Alguém pediu para usar este endereço em outra conta do LiteraClubs. Nada mudou na sua conta.",
        "Se não foi você, pode ignorar esta mensagem.",
      ],
    },
    subject: "Tentaram usar seu e-mail em outra conta do LiteraClubs",
    preheader: "Nada mudou na sua conta e você não precisa fazer nada.",
    overline: "Sua conta",
    title: "Nada mudou na sua conta",
    greeting: "Olá.",
    paragraphs: [
      "Alguém pediu para usar este endereço em outra conta do LiteraClubs. Como ele já é o e-mail da sua conta, o pedido foi recusado.",
      "Pode ter sido um erro de digitação. Você não precisa fazer nada.",
    ],
    secondary: { text: "Quer conferir sua conta?", label: "Entrar no LiteraClubs", url: "{appUrl}/sign-in" },
    lede: "Alguém pediu para usar este endereço em outra conta. Como ele já é o e-mail da sua conta, o pedido foi recusado.",
    facts: [
      ["Sua conta", "Sem mudanças"],
      ["O que fazer", "Nada; pode ter sido erro de digitação"],
    ],
    footerReason: "Você recebeu este e-mail porque este endereço tem uma conta no LiteraClubs.",
    signoff: "Equipe LiteraClubs",
  },
  {
    n: 4,
    key: "account.passwordChangedNotice",
    label: "Senha alterada",
    exists: true,
    kind: "security",
    to: "marina.couto@gmail.com",
    sample: {},
    current: {
      subject: "Sua senha do LiteraClubs foi alterada",
      paragraphs: [
        "Olá, {name}.",
        "A senha da sua conta acabou de ser alterada.",
        "Se não foi você, recupere o acesso e fale com a gente.",
      ],
    },
    subject: "Sua senha do LiteraClubs foi alterada",
    preheader: "Foi em {changedAt}. Se não foi você, recupere o acesso.",
    overline: "Segurança",
    title: "Sua senha foi alterada",
    greeting: "Olá, {name}.",
    paragraphs: ["A senha da sua conta foi alterada em {changedAt}, horário de Brasília.", "Foi você? Então não precisa fazer nada."],
    alert: "Não foi você? Crie uma senha nova agora. Ao salvá-la, todas as sessões abertas são encerradas.",
    action: { label: "Não fui eu: recuperar acesso", url: "{passwordResetUrl}" },
    secondary: { text: "Precisa de ajuda?", label: "Fale com o suporte", url: "{supportUrl}" },
    lede: "A senha da sua conta acabou de ser alterada.",
    facts: [["Quando", "{changedAt} (Brasília)"]],
    branches: [
      ["Foi você?", "Não precisa fazer nada."],
      ["Não foi você?", "Crie uma senha nova agora. As sessões abertas serão encerradas."],
    ],
    footerReason: "Você recebeu este e-mail porque ele é o endereço da sua conta no LiteraClubs.",
    signoff: "Equipe LiteraClubs",
  },
  {
    n: 5,
    key: "account.emailVerification",
    label: "Verificação no cadastro",
    exists: false,
    kind: "welcome",
    to: "marina.couto@gmail.com",
    sample: { link: `https://literaclubs.com.br/verify-email?token=${TOKEN}` },
    subject: "Boas-vindas ao LiteraClubs: confirme seu e-mail",
    preheader: "Falta um passo para entrar nos clubes. O link vale por 24 horas.",
    overline: "Boas-vindas",
    title: "Que bom ter você por aqui",
    greeting: "Olá, {name}.",
    paragraphs: [
      "Sua conta no LiteraClubs foi criada. Para entrar em clubes e criar o seu, confirme que este e-mail é seu; o link vale por 24 horas.",
    ],
    action: { label: "Confirmar meu e-mail", url: "{link}" },
    extra: { text: "Enquanto isso, veja quem está lendo o quê.", label: "Encontrar um clube", url: "{appUrl}/clubs" },
    after: "Se você não criou uma conta no LiteraClubs, ignore esta mensagem.",
    lede: "Sua conta foi criada. Falta confirmar que este e-mail é seu.",
    facts: [
      ["Validade", "24 horas"],
      ["Depois de confirmar", "Entrar em clubes e criar o seu"],
    ],
    footerReason: "Você recebeu este e-mail porque este endereço foi usado para criar uma conta no LiteraClubs.",
    signoff: "Boas leituras,\nEquipe LiteraClubs",
  },
  {
    n: 6,
    key: "account.passwordReset",
    label: "Recuperação de senha",
    exists: false,
    kind: "account",
    to: "marina.couto@gmail.com",
    sample: { link: `https://literaclubs.com.br/reset-password?token=${TOKEN}` },
    subject: "Crie uma senha nova para o LiteraClubs",
    preheader: "O link vale por {expiresInMinutes} minutos e uma só vez.",
    overline: "Sua conta",
    title: "Crie uma senha nova",
    greeting: "Olá, {name}.",
    paragraphs: [
      "Recebemos um pedido para criar uma senha nova para sua conta. O link vale por {expiresInMinutes} minutos e uma só vez.",
      "Ao salvar a senha nova, você sai de todos os aparelhos e entra de novo com ela.",
    ],
    action: { label: "Criar senha nova", url: "{link}" },
    after: "Se não foi você, ignore esta mensagem: sua senha atual continua valendo.",
    lede: "Recebemos um pedido para criar uma senha nova para sua conta.",
    facts: [
      ["Validade", "{expiresInMinutes} minutos, uma só vez"],
      ["Senha atual", "Vale até você salvar a nova"],
      ["Ao salvar", "Você sai de todos os aparelhos"],
    ],
    footerReason: "Você recebeu este e-mail porque pediram uma senha nova para a conta deste endereço no LiteraClubs.",
    signoff: "Equipe LiteraClubs",
  },
  {
    n: 7,
    key: "club.joinRequestReceived",
    label: "Pedido de entrada (moderação)",
    exists: false,
    kind: "club",
    to: "helena.prado@gmail.com",
    sample: { link: "https://literaclubs.com.br/clubs/leituras-de-domingo/requests" },
    subject: "{requesterName} quer entrar em {clubName}",
    preheader: "Veja o pedido e responda no LiteraClubs.",
    overline: "Moderação",
    title: "{requesterName} quer entrar no clube",
    greeting: "Olá, {moderatorName}.",
    paragraphs: [
      "{requesterName} pediu para entrar em {clubName}. Você pode aprovar ou recusar o pedido no LiteraClubs.",
      "O pedido fica esperando até alguém da moderação responder.",
    ],
    action: { label: "Ver pedido", url: "{link}" },
    lede: "Uma pessoa pediu para entrar no clube que você modera.",
    facts: [
      ["Clube", "{clubName}"],
      ["Pedido de", "{requesterName}"],
      ["Situação", "Esperando resposta"],
    ],
    footerReason: "Você recebeu este e-mail porque modera {clubName} no LiteraClubs.",
    signoff: "Equipe LiteraClubs",
  },
  {
    n: 8,
    key: "club.joinRequestApproved",
    label: "Entrada aprovada",
    exists: false,
    kind: "club",
    to: "joaquim.barreto@gmail.com",
    sample: { name: "Joaquim Barreto", link: "https://literaclubs.com.br/clubs/leituras-de-domingo" },
    cover: true,
    subject: "Seu pedido foi aprovado: você entrou em {clubName}",
    preheader: "A moderação aprovou seu pedido. O clube já espera por você.",
    overline: "Clube",
    title: "Você agora faz parte de {clubName}",
    greeting: "Olá, {name}.",
    paragraphs: [
      "A moderação aprovou seu pedido. Agora você acompanha as leituras, os encontros e as conversas do clube.",
    ],
    action: { label: "Ir para o clube", url: "{link}" },
    lede: "A moderação aprovou seu pedido para entrar no clube.",
    facts: [
      ["Clube", "{clubName}"],
      ["Sua participação", "Ativa"],
    ],
    footerReason: "Você recebeu este e-mail porque pediu para entrar em {clubName} no LiteraClubs.",
    signoff: "Boas leituras,\nEquipe LiteraClubs",
  },
];

// ---- Opções da visualização (vêm da URL do quadro) ----
const Q = new URLSearchParams(location.search);
const OPT = {
  e: Q.get("e") || "1", // 1..8 ou "all"
  fonts: Q.get("fonts") || "web", // web | fallback
  img: Q.get("img") || "on", // on | off
  data: Q.get("data") || "sample", // sample | vars
  view: Q.get("view") || "html", // html | text
};

const FONT = {
  display: OPT.fonts === "web" ? "Fraunces, Georgia, 'Times New Roman', serif" : "Georgia, 'Times New Roman', serif",
  body: OPT.fonts === "web" ? "Karla, Arial, Helvetica, sans-serif" : "Arial, Helvetica, sans-serif",
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Troca {variável} pelo exemplo (escapado) ou, no modo "variáveis", por um selo com o nome. */
function fill(str, e) {
  const vals = { ...SAMPLE, ...(e.sample || {}) };
  return nobr(esc(str)).replace(/\{(\w+)\}/g, (m, k) => {
    if (OPT.data === "vars") return `<code style="font:12px/1.4 ui-monospace,Menlo,monospace;background:#e8e2f5;color:#2e2350;padding:1px 4px;border-radius:2px;">{${k}}</code>`;
    if (!(k in vals)) return `<b style="color:#b00">${m}</b>`;
    return esc(vals[k]);
  });
}
/** "e-mail" não quebra no hífen ("e-" no fim da linha). */
const nobr = (html) => html.replace(/\b([Ee]-mails?)\b/g, '<span style="white-space:nowrap">$1</span>');
/** Versão sem HTML, para o texto puro e o pré-cabeçalho. */
function plain(str, e) {
  const vals = { ...SAMPLE, ...(e.sample || {}) };
  return String(str).replace(/\{(\w+)\}/g, (m, k) => (OPT.data === "vars" ? m : (vals[k] ?? m)));
}
const url = (u, e) => plain(u, e);

// ---- Peças comuns ----
function wordmark(size, align = "left") {
  return `<div style="font-family:${FONT.display};font-weight:600;font-size:${size}px;line-height:1;letter-spacing:-0.02em;color:${C.ink};text-align:${align};">Litera<span style="color:${C.primary};">Clubs</span></div>`;
}

function button(label, href, { full = false } = {}) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="${full ? "btn btn--full" : "btn"}" style="border-collapse:separate;">
  <tr><td bgcolor="${C.primary}" style="background:${C.primary};border-radius:2px;mso-padding-alt:14px 28px;">
    <a href="${esc(href)}" style="display:block;padding:14px 28px;font-family:${FONT.body};font-weight:600;font-size:16px;line-height:20px;color:${C.primaryFg};text-decoration:none;text-align:center;border-radius:2px;">${label}</a>
  </td></tr></table>`;
}

function fallbackLink(e, action, color = C.muted) {
  const u = url(action.url, e);
  const shown = OPT.data === "vars" ? fill(action.url, e) : esc(u);
  return `<p style="margin:16px 0 0;font-family:${FONT.body};font-size:13px;line-height:20px;color:${color};">Se o botão não funcionar, copie este endereço no navegador:<br><a href="${esc(u)}" style="color:${C.primary};word-break:break-all;text-decoration:underline;">${shown}</a></p>`;
}

function textLink(label, href) {
  return `<a href="${esc(href)}" style="color:${C.primary};text-decoration:underline;text-underline-offset:3px;font-weight:600;">${label}</a>`;
}

/** Capa do clube (16:7). Com imagens bloqueadas, o cliente mostra só o texto alternativo. */
function cover(e, width) {
  const alt = fill(`Capa do clube {clubName}`, e);
  const h = Math.round((width * 7) / 16);
  if (OPT.img === "off")
    return `<div style="width:100%;max-width:${width}px;aspect-ratio:16/7;background:${C.secondary};display:flex;align-items:center;justify-content:center;font-family:${FONT.body};font-size:13px;color:${C.muted};text-align:center;padding:0 16px;box-sizing:border-box;">${alt}</div>`;
  return `<img src="${esc(SAMPLE.clubCoverUrl)}" width="${width}" height="${h}" alt="${alt.replace(/<[^>]+>/g, "")}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;">`;
}

/** Linhas do rodapé, comuns às direções. */
function footerLines(e) {
  return {
    reason: fill(e.footerReason, e),
    auto: "Este é um e-mail automático; não responda.",
    support: `Dúvidas? ${textLink("Fale com o suporte", url("{supportUrl}", e))}.`,
  };
}

// ---- Texto puro (o mesmo esqueleto para todas as direções; B acrescenta a ficha) ----
function textVersion(e, dir) {
  const L = [];
  const p = (s) => plain(s, e);
  if (dir === "current") {
    if (!e.current) return "(não existe hoje)";
    e.current.paragraphs.forEach((x) => L.push(p(x), ""));
    if (e.current.action) L.push(`${e.current.action.label}: ${p(e.current.action.url)}`);
    return L.join("\n");
  }
  L.push("LiteraClubs", "");
  if (dir !== "c") L.push(p(e.title).toUpperCase(), "");
  L.push(p(e.greeting), "");
  if (dir === "b") {
    L.push(p(e.lede), "");
    e.facts.forEach(([k, v]) => L.push(`${k}: ${p(v)}`));
    L.push("");
    (e.branches || []).forEach(([k, v]) => L.push(`${k} ${p(v)}`));
    if (e.branches) L.push("");
  } else {
    e.paragraphs.forEach((x) => L.push(p(x), ""));
    if (e.alert) L.push(p(e.alert), "");
  }
  if (e.action) L.push(`${e.action.label}:`, p(e.action.url), "");
  if (e.secondary) L.push(`${e.secondary.text} ${e.secondary.label}: ${p(e.secondary.url)}`, "");
  if (e.extra) L.push(`${e.extra.text} ${e.extra.label}: ${p(e.extra.url)}`, "");
  if (e.after) L.push(p(e.after), "");
  if (dir === "c") L.push(p(e.signoff), "");
  L.push("--", p(e.footerReason), "Este é um e-mail automático; não responda.", `Dúvidas? Fale com o suporte: ${p("{supportUrl}")}`);
  return L.join("\n");
}

// ---- Moldura de cliente de e-mail: remetente, assunto e pré-cabeçalho como na caixa de entrada ----
function inboxChrome(e, dir) {
  const cur = dir === "current";
  const subject = cur ? e.current.subject : plain(e.subject, e);
  // Sem pré-cabeçalho, o cliente mostra o começo do corpo.
  const preview = cur ? e.current.paragraphs.map((x) => plain(x, e)).join(" ") : plain(e.preheader, e);
  return `<div class="chrome">
    <div class="chrome__row"><span class="chrome__av" aria-hidden="true">L</span>
      <div class="chrome__meta"><b>LiteraClubs</b> <span>&lt;nao-responda@literaclubs.com.br&gt;</span><br><span>para ${esc(e.to)}</span></div>
      <span class="chrome__time">14:32</span></div>
    <div class="chrome__subject">${esc(subject)}</div>
    <div class="chrome__inbox" title="Como aparece na lista da caixa de entrada"><b>${esc(subject)}</b> — ${esc(preview)}</div>
  </div>`;
}

// ---- Montagem da página de uma direção ----
function mount(dir, render) {
  const list = OPT.e === "all" ? EMAILS : EMAILS.filter((x) => String(x.n) === OPT.e);
  const root = document.getElementById("root");
  root.innerHTML = list
    .map((e) => {
      const cap = OPT.e === "all" ? `<p class="cap"><b>${e.n} · ${esc(e.label)}</b> <code>${e.key}</code>${e.exists ? "" : " · falta no código"}</p>` : "";
      if (dir === "current" && !e.current)
        return `${cap}<div class="none"><p><b>Não existe hoje.</b></p><p>O fluxo ainda não está no código; nada é enviado.</p></div>`;
      if (OPT.view === "text") return `${cap}${inboxChrome(e, dir)}<pre class="txt">${esc(textVersion(e, dir))}</pre>`;
      return `${cap}${inboxChrome(e, dir)}<div class="mail">${render(e)}</div>`;
    })
    .join("");
  const post = () => parent.postMessage({ dir, h: Math.ceil(root.getBoundingClientRect().height) }, "*");
  post();
  addEventListener("load", post);
  if (document.fonts) document.fonts.ready.then(post);
  new ResizeObserver(post).observe(root);
}
