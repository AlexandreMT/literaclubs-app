/*
 * Mockup · Papéis e permissões — dados de exemplo e peças repetidas (shell, lista de papéis, permissões).
 * Direção C, escolhida em 2026-12-03. Referência para implementar; não é o produto.
 */

/* ---------- Ícones (lucide) ---------- */
const ICONS = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  alertCircle: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  arrowRight: '<path d="M5 12h14M13 5l7 7-7 7"/>',
  clubs: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
};
const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

/* ---------- Permissões da plataforma ---------- */
const PERMS = [
  { area: 'Moderação', items: [
    { id: 'reports', name: 'Analisar denúncias', what: 'Abrir a fila de denúncias, ver o conteúdo denunciado e encerrar cada caso.' },
    { id: 'hide', name: 'Ocultar conteúdo', what: 'Tirar de vista publicações, comentários e resenhas. Quem escreveu é avisado.' },
    { id: 'warn', name: 'Advertir contas', what: 'Enviar uma advertência formal, que fica no histórico da conta.' },
    { id: 'suspend', name: 'Suspender contas temporariamente', what: 'Bloquear o acesso de uma conta por um prazo definido.' },
    { id: 'ban', name: 'Banir contas', what: 'Encerrar uma conta de vez. Só quem tem esta permissão pode desfazer.' },
    { id: 'clubs', name: 'Suspender clubes', what: 'Tirar um clube do ar enquanto um caso é analisado.' },
    { id: 'links', name: 'Gerenciar links verificados', what: 'Dar e retirar o selo de link verificado de perfis e clubes.' },
  ]},
  { area: 'Contas e privacidade', items: [
    { id: 'pii', name: 'Ver dados pessoais', what: 'Ver o e-mail e a data de nascimento de qualquer conta.', flag: 'sensitive' },
    { id: 'data', name: 'Atender pedidos de dados', what: 'Gerar a exportação dos dados de uma pessoa e executar pedidos de exclusão.', flag: 'sensitive' },
  ]},
  { area: 'Catálogo', items: [
    { id: 'suggest', name: 'Revisar sugestões de catálogo', what: 'Aceitar ou recusar obras e edições sugeridas pelas pessoas usuárias.' },
    { id: 'works', name: 'Editar obras e edições', what: 'Corrigir título, autoria, capa e dados de qualquer obra.' },
    { id: 'genres', name: 'Gerenciar gêneros', what: 'Criar, renomear e juntar gêneros literários.' },
  ]},
  { area: 'Documentos legais', items: [
    { id: 'terms', name: 'Publicar termos e política de privacidade', what: 'Publicar uma versão nova, que passa a valer para todas as contas.' },
  ]},
  { area: 'Administração', items: [
    { id: 'metrics', name: 'Ver métricas da plataforma', what: 'Ver os números de uso, clubes e trocas.' },
    { id: 'audit', name: 'Ver registro de auditoria', what: 'Ver quem fez o quê no painel, com os dados das contas envolvidas.', flag: 'sensitive' },
    { id: 'roles', name: 'Gerenciar papéis e permissões', what: 'Abrir esta área: criar papéis, mudar permissões e atribuir papéis a pessoas.', flag: 'critical' },
  ]},
];
const ALL = PERMS.flatMap((g) => g.items.map((i) => i.id));
const PERM = Object.fromEntries(PERMS.flatMap((g) => g.items.map((i) => [i.id, i])));

const ROLES = [
  { id: 'super', name: 'Super admin', key: 'super_admin', system: true, desc: 'Acesso a tudo no painel, inclusive a esta área.', perms: ALL, people: 2, when: '2 de out. de 2026', by: 'Tomás Ribeiro' },
  { id: 'mod', name: 'Moderação', key: 'moderator', system: true, desc: 'Cuida das denúncias e do que aparece nos clubes.', perms: ['reports', 'hide', 'warn', 'suspend', 'clubs', 'links'], people: 5, when: '28 de nov. de 2026', by: 'Helena Duarte' },
  { id: 'ops', name: 'Operações', key: 'ops_admin', system: true, desc: 'Atende contas, pedidos de dados e documentos legais.', perms: ['reports', 'hide', 'warn', 'suspend', 'ban', 'clubs', 'links', 'pii', 'data', 'terms', 'metrics', 'audit'], people: 3, when: '14 de nov. de 2026', by: 'Tomás Ribeiro' },
  { id: 'user', name: 'Pessoa usuária', key: 'user', system: true, desc: 'Toda conta da plataforma. Não abre o painel.', perms: [], people: 12480, when: '3 de ago. de 2026', by: 'Tomás Ribeiro' },
  { id: 'cur', name: 'Curadoria de catálogo', key: null, system: false, desc: 'Mantém obras, edições e gêneros em ordem.', perms: ['suggest', 'works', 'genres'], people: 1, when: '19 de nov. de 2026', by: 'Helena Duarte' },
];
const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));
const nf = new Intl.NumberFormat('pt-BR');
const plural = (n, one, many) => `${nf.format(n)} ${n === 1 ? one : many}`;

const flagTag = (flag) =>
  flag === 'sensitive' ? `<span class="tg tg--sensitive">${icon('eye', 'ic--xs')}Dados pessoais</span>`
  : flag === 'critical' ? `<span class="tg tg--critical">${icon('key', 'ic--xs')}Crítica</span>` : '';

/* ---------- Shell ---------- */
function shell(content) {
  const nav = (ic, label, current) => `<a href="#" class="adm-nav"${current ? ' aria-current="page"' : ''}>${icon(ic)}${label}</a>`;
  return `
  <aside class="adm-side">
    <div class="adm-side__logo"><a href="#" class="lc-logo">Litera<span>Clubs</span></a><span class="adm-side__badge">Painel</span></div>
    <nav aria-label="Painel administrativo">
      <div>${nav('home', 'Visão geral')}</div>
      <div><p class="overline adm-side__h">Moderação</p>${nav('flag', 'Denúncias')}${nav('clubs', 'Clubes')}</div>
      <div><p class="overline adm-side__h">Catálogo</p>${nav('book', 'Obras e sugestões')}</div>
      <div><p class="overline adm-side__h">Plataforma</p>${nav('shield', 'Papéis e permissões', true)}${nav('file', 'Documentos legais')}${nav('history', 'Registro de auditoria')}</div>
    </nav>
  </aside>
  <div class="adm-body">
    <header class="adm-head">
      <button class="adm-iconbtn" aria-label="Abrir ou fechar o menu">${icon('menu')}</button>
      <div class="adm-head__right">
        <span class="lc-meta" style="font-weight:600">PT</span>
        <span class="adm-user"><span class="av av--wine">HD</span><span class="adm-user__txt">Helena Duarte<span>helena@literaclubs.com.br</span></span>${icon('chevronDown', 'ic--sm')}</span>
      </div>
    </header>
    <main class="adm-main">${content}</main>
  </div>`;
}

function pageHead(tab, { action = '' } = {}) {
  const tabs = [['roles', 'Papéis', '5'], ['people', 'Pessoas da equipe', '8'], ['club', 'Moderação de clubes', '']];
  return `
  <div class="pg-head">
    <div>
      <p class="overline">Plataforma</p>
      <h1>Papéis e permissões</h1>
      <p class="pg-head__lead">Quem pode fazer o quê no painel e nos clubes. Toda mudança vale na hora e fica no <a href="#" class="lc-link">registro de auditoria</a>.</p>
    </div>
    ${action}
  </div>
  <div class="lc-tabs pg-tabs" role="tablist">
    ${tabs.map(([id, label, n]) => `<button class="lc-tab" role="tab" aria-selected="${id === tab}">${label}${n ? ` <span class="n">${n}</span>` : ''}</button>`).join('')}
  </div>`;
}

/* ---------- Lista de papéis ---------- */
function roleRow(r) {
  const permTxt = r.id === 'super' ? 'Todas' : r.id === 'user' ? '0' : String(r.perms.length);
  const permSub = r.id === 'super' ? `${ALL.length} permissões` : r.id === 'user' ? 'administrativas' : 'permissões';
  return `
  <li><a href="#" class="rl__row">
    <div>
      <p class="rl__name">${r.name}${r.system ? ' <span class="tg tg--system">Sistema</span>' : ''}${r.key ? ` <span class="rl__key">${r.key}</span>` : ''}</p>
      <p class="rl__desc">${r.desc}</p>
    </div>
    <div class="rl__meta" style="display:contents">
      <p class="rl__num" style="margin:0"><b>${permTxt}</b><span>${permSub}</span></p>
      <p class="rl__num" style="margin:0"><b>${nf.format(r.people)}</b><span>${r.people === 1 ? 'pessoa' : 'pessoas'}</span></p>
      <p class="rl__when" style="margin:0">${r.when}<br>por <b>${r.by}</b></p>
    </div>
  </a></li>`;
}
function roleList({ emptyTeam = false } = {}) {
  const sys = ROLES.filter((r) => r.system);
  const team = emptyTeam ? [] : ROLES.filter((r) => !r.system);
  const cols = '<div class="rl__cols"><span>Papel</span><span>Permissões</span><span>Pessoas</span><span>Última alteração</span></div>';
  return `
  <div class="rl">
    <section class="rl__group">
      <div class="rl__gh"><h2>Do sistema</h2><p>Podem ser editados, não apagados.</p></div>
      ${cols}
      <ul class="rl__list surface-paper">${sys.map(roleRow).join('')}</ul>
    </section>
    <section class="rl__group">
      <div class="rl__gh"><h2>Criados pela equipe</h2><p>Podem ser apagados.</p></div>
      ${team.length ? cols + `<ul class="rl__list surface-paper">${team.map(roleRow).join('')}</ul>` : `
      <div class="surface-paper lc-state--boxed" style="border-radius:var(--radius-sm);padding:2rem 1.5rem">
        <p class="lc-h3" style="font-size:var(--text-lg)">Nenhum papel criado pela equipe</p>
        <p class="lc-body-sm" style="margin-top:.375rem;max-width:30rem;margin-inline:auto">Os quatro papéis do sistema cobrem o básico. Crie um papel quando alguém precisar de um conjunto diferente, como cuidar só do catálogo.</p>
        <button class="lc-btn lc-btn--outline" style="margin-top:1rem">${icon('plus')}Novo papel</button>
      </div>`}
    </section>
  </div>`;
}

/* ---------- Permissões de um papel ----------
 * opts.role: id do papel · opts.added / opts.removed: ids · opts.note(id): html da margem com o efeito da mudança
 * opts.counts: mostra "n de m" em cada área · opts.only: limitar a algumas áreas
 */
function permGroups(opts) {
  const role = ROLE[opts.role];
  const added = new Set(opts.added || []);
  const removed = new Set(opts.removed || []);
  const groups = opts.only ? PERMS.filter((g) => opts.only.includes(g.area)) : PERMS;
  return groups.map((g) => {
    const on = g.items.filter((i) => (role.perms.includes(i.id) && !removed.has(i.id)) || added.has(i.id)).length;
    const rows = g.items.map((i) => {
      const has = role.perms.includes(i.id);
      const isAdd = added.has(i.id), isRem = removed.has(i.id);
      const checked = (has && !isRem) || isAdd;
      const locked = role.id === 'super' && i.id === 'roles';
      const cls = isAdd ? 'is-added' : isRem ? 'is-removed' : locked ? 'is-locked' : '';
      const state = isAdd ? '<span class="tg tg--added">+ Adicionada</span>' : isRem ? '<span class="tg tg--removed">− Removida</span>' : '';
      const lockTxt = locked ? `<p class="pm__lock">${icon('lock', 'ic--sm')}<span>Sempre ativa no Super admin, para ninguém perder o acesso a esta área.</span></p>` : '';
      const note = opts.note ? opts.note(i.id) : null;
      const main = `
        <input type="checkbox" id="p-${opts.uid}-${i.id}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}>
        <div class="pm__body">
          <label class="pm__name" for="p-${opts.uid}-${i.id}"><span>${i.name}</span>${flagTag(i.flag)}${locked ? `<span class="tg tg--muted">${icon('lock', 'ic--xs')}Travada</span>` : ''}${opts.note ? '' : state}</label>
          <p class="pm__what">${i.what}</p>${lockTxt}
        </div>`;
      if (opts.note) {
        return `<li class="pm__row c-row ${cls}"><div class="c-row__main">${main}</div><div class="c-margin">${note || ''}</div></li>`;
      }
      return `<li class="pm__row ${cls}">${main}</li>`;
    }).join('');
    return `
    <section class="pm-group surface-paper${opts.note ? ' c-group' : ''}">
      <div class="pm-group__head"><h3>${g.area}</h3><p>${on} de ${g.items.length}</p></div>
      <ul class="pm">${rows}</ul>
    </section>`;
  }).join('');
}

/* ---------- Pessoas da equipe ---------- */
const PEOPLE = [
  { ini: 'HD', name: 'Helena Duarte', email: 'helena@literaclubs.com.br', av: 'wine', me: true, roles: [['Super admin', '12 de mar. de 2026', 'Tomás Ribeiro']] },
  { ini: 'TR', name: 'Tomás Ribeiro', email: 'tomas@literaclubs.com.br', av: 'moss', roles: [['Super admin', '9 de jan. de 2026', 'Sistema'], ['Operações', '9 de jan. de 2026', 'Sistema']] },
  { ini: 'JB', name: 'Joana Bastos', email: 'joana.bastos@literaclubs.com.br', roles: [['Moderação', '4 de jun. de 2026', 'Tomás Ribeiro']] },
  { ini: 'CN', name: 'Caio Nishimura', email: 'caio@literaclubs.com.br', roles: [['Moderação', '4 de jun. de 2026', 'Tomás Ribeiro'], ['Operações', '21 de ago. de 2026', 'Helena Duarte']] },
  { ini: 'LA', name: 'Luiza Almeida', email: 'luiza.almeida@literaclubs.com.br', roles: [['Curadoria de catálogo', '19 de nov. de 2026', 'Helena Duarte'], ['Moderação', '2 de jul. de 2026', 'Helena Duarte']] },
  { ini: 'BS', name: 'Benedito Santos', email: 'benedito.santos@literaclubs.com.br', flag: 'Conta suspensa até 10 de dez.', roles: [['Moderação', '15 de jul. de 2026', 'Helena Duarte']] },
  { ini: 'MC', name: 'Marina Couto', email: 'marina.couto@literaclubs.com.br', roles: [['Operações', '30 de set. de 2026', 'Tomás Ribeiro']] },
  { ini: 'RF', name: 'Rosa Figueiredo', email: 'rosa.figueiredo@literaclubs.com.br', roles: [['Moderação', '11 de out. de 2026', 'Helena Duarte']] },
];

/* ---------- Montagem ---------- */
function mount() {
  document.querySelectorAll('[data-shell]').forEach((el) => {
    el.classList.add('adm');
    el.innerHTML = shell(el.innerHTML);
  });
  document.querySelectorAll('[data-head]').forEach((el) => {
    const action = el.dataset.action === 'new' ? `<button class="lc-btn lc-btn--primary">${icon('plus')}Novo papel</button>`
      : el.dataset.action === 'assign' ? `<button class="lc-btn lc-btn--primary">${icon('plus')}Atribuir papel</button>` : '';
    el.outerHTML = pageHead(el.dataset.head, { action });
  });
  document.querySelectorAll('[data-role-list]').forEach((el) => { el.outerHTML = roleList({ emptyTeam: el.dataset.roleList === 'empty' }); });
  document.querySelectorAll('[data-icon]').forEach((el) => { el.outerHTML = icon(el.dataset.icon, el.className); });
}
