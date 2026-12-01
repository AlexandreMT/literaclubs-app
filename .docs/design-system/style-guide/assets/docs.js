/* LiteraClubs · guia de estilo: navegação, índice da página, código dos exemplos e demos. Sem dependências. */
(function () {
  "use strict";

  var NAV = [
    { group: "Início", items: [
      { href: "index.html", label: "Visão geral" },
      { href: "componentes.html", label: "Índice de componentes" }
    ] },
    { group: "Fundamentos", items: [
      { href: "cores.html", label: "Cores" },
      { href: "tipografia.html", label: "Tipografia" },
      { href: "forma.html", label: "Forma e superfícies" },
      { href: "layout.html", label: "Layout e espaço" },
      { href: "voz.html", label: "Voz e conteúdo" }
    ] },
    { group: "Padrões das telas", items: [
      { href: "botoes.html", label: "Botões e links" },
      { href: "campos.html", label: "Campos de formulário" },
      { href: "selecao.html", label: "Seleção e etiquetas" },
      { href: "cartoes.html", label: "Cartões" },
      { href: "progresso.html", label: "Progresso e conquistas" },
      { href: "estrutura.html", label: "Estrutura de página" }
    ] },
    { group: "Componentes shadcn", items: [
      { href: "shadcn-formularios.html", label: "Ações e formulários" },
      { href: "shadcn-exibicao.html", label: "Exibição" },
      { href: "shadcn-feedback.html", label: "Feedback e sobreposição" }
    ] }
  ];

  var current = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var flat = [];
  NAV.forEach(function (g) { g.items.forEach(function (i) { flat.push(i); }); });

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- Barra lateral ---------- */
  var sidebar = document.getElementById("doc-sidebar");
  if (sidebar) {
    var brand = el("a", { class: "doc-brand", href: "index.html" });
    brand.innerHTML = '<span class="lc-logo">Litera<span>Clubs</span></span><small>Guia de estilo · tema claro</small>';
    sidebar.appendChild(brand);

    var search = el("div", { class: "doc-search" });
    var input = el("input", { class: "lc-input lc-input--flush", type: "search", placeholder: "Filtrar páginas e seções", "aria-label": "Filtrar a navegação" });
    search.appendChild(input);
    sidebar.appendChild(search);

    var nav = el("nav", { class: "doc-nav", "aria-label": "Guia de estilo" });
    var headings = Array.prototype.slice.call(document.querySelectorAll(".doc-content h2[id]"));

    NAV.forEach(function (g) {
      var group = el("div", { class: "doc-nav__group" });
      group.appendChild(el("span", { class: "overline" }, g.group));
      var ul = el("ul");
      g.items.forEach(function (item) {
        var li = el("li");
        var a = el("a", { href: item.href }, item.label);
        a.dataset.search = item.label.toLowerCase();
        if (item.href === current) {
          a.setAttribute("aria-current", "page");
          if (headings.length) {
            var toc = el("ul", { class: "doc-nav__toc" });
            headings.forEach(function (h) {
              var tli = el("li");
              var ta = el("a", { href: "#" + h.id }, h.textContent.replace(/\s+(No código|Proposto|Lacuna|Fora da paleta)\s*$/i, "").trim());
              tli.appendChild(ta);
              toc.appendChild(tli);
            });
            li.appendChild(a);
            li.appendChild(toc);
            ul.appendChild(li);
            return;
          }
        }
        li.appendChild(a);
        ul.appendChild(li);
      });
      group.appendChild(ul);
      nav.appendChild(group);
    });
    var empty = el("p", { class: "doc-nav__empty", hidden: "" }, "Nada encontrado.");
    nav.appendChild(empty);
    sidebar.appendChild(nav);

    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      var any = false;
      nav.querySelectorAll(".doc-nav__group").forEach(function (g) {
        var groupHit = false;
        g.querySelectorAll(":scope > ul > li").forEach(function (li) {
          var hit = !q || li.textContent.toLowerCase().indexOf(q) !== -1;
          li.hidden = !hit;
          if (hit) groupHit = true;
        });
        g.hidden = !groupHit;
        if (groupHit) any = true;
      });
      empty.hidden = any;
    });

    /* Menu no celular */
    var btn = document.querySelector(".doc-menu-btn");
    var scrim = document.querySelector(".doc-scrim");
    function setOpen(open) {
      sidebar.classList.toggle("is-open", open);
      if (btn) btn.setAttribute("aria-expanded", String(open));
      if (scrim) scrim.hidden = !open;
      if (open) input.focus();
    }
    if (btn) btn.addEventListener("click", function () { setOpen(!sidebar.classList.contains("is-open")); });
    if (scrim) scrim.addEventListener("click", function () { setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sidebar.classList.contains("is-open")) { setOpen(false); if (btn) btn.focus(); }
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a") && window.matchMedia("(max-width: 899px)").matches) setOpen(false);
    });
  }

  /* ---------- Anterior / próxima ---------- */
  var content = document.querySelector(".doc-content");
  var idx = flat.findIndex(function (i) { return i.href === current; });
  if (content && idx !== -1) {
    var pager = el("nav", { class: "doc-pager", "aria-label": "Páginas vizinhas" });
    if (idx > 0) {
      var p = el("a", { href: flat[idx - 1].href, class: "prev" });
      p.innerHTML = "<small>← Anterior</small><strong></strong>";
      p.querySelector("strong").textContent = flat[idx - 1].label;
      pager.appendChild(p);
    }
    if (idx < flat.length - 1) {
      var n = el("a", { href: flat[idx + 1].href, class: "next" });
      n.innerHTML = "<small>Próxima →</small><strong></strong>";
      n.querySelector("strong").textContent = flat[idx + 1].label;
      pager.appendChild(n);
    }
    content.appendChild(pager);
  }

  /* ---------- Código dos exemplos ---------- */
  function dedent(text) {
    var lines = text.replace(/\t/g, "  ").split("\n");
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    var min = Infinity;
    lines.forEach(function (l) { if (l.trim()) min = Math.min(min, l.match(/^ */)[0].length); });
    if (!isFinite(min)) min = 0;
    return lines.map(function (l) { return l.slice(min); }).join("\n");
  }
  function cleanHtml(node) {
    var clone = node.cloneNode(true);
    clone.querySelectorAll("[data-doc-only]").forEach(function (n) { n.remove(); });
    clone.querySelectorAll("*").forEach(function (n) {
      if (n.classList) {
        ["is-hover", "is-focus", "is-disabled", "is-open", "is-invalid"].forEach(function (c) { n.classList.remove(c); });
        if (n.getAttribute("class") === "") n.removeAttribute("class");
      }
      Array.prototype.slice.call(n.attributes).forEach(function (a) { if (a.name.indexOf("data-demo") === 0) n.removeAttribute(a.name); });
    });
    var src = clone.querySelector("[data-code-root]") || clone;
    if (src !== clone) src.removeAttribute("data-code-root");
    var html = src === clone ? clone.innerHTML : src.outerHTML;
    return dedent(html.replace(/=""/g, ""));
  }

  var exCount = 0;
  document.querySelectorAll(".ex").forEach(function (ex) {
    var preview = ex.querySelector(".ex__preview");
    var tw = ex.querySelector("script.ex__tw");
    var snippets = [];
    if (preview && !ex.hasAttribute("data-no-html") && !preview.hasAttribute("data-no-html")) snippets.push({ label: "HTML + CSS do guia", code: cleanHtml(preview) });
    if (tw) snippets.push({ label: "Tailwind (Lovable)", code: dedent(tw.textContent) });
    if (!snippets.length) return;
    exCount++;

    var wrap = el("div", { class: "ex__code" });
    var bar = el("div", { class: "ex__tabs" });
    var toggle = el("button", { type: "button", class: "ex__toggle", "aria-expanded": "false" }, "Ver código");
    bar.appendChild(toggle);
    var tablist = el("div", { role: "tablist", "aria-label": "Formato do código", hidden: "" });
    tablist.style.display = "contents";
    var pres = [];
    snippets.forEach(function (s, i) {
      var id = "ex" + exCount + "-" + i;
      var tab = el("button", { type: "button", role: "tab", class: "ex__tab", id: id + "-tab", "aria-controls": id, "aria-selected": String(i === 0), tabindex: i === 0 ? "0" : "-1" }, s.label);
      var pre = el("pre", { class: "ex__pre", id: id, role: "tabpanel", "aria-labelledby": id + "-tab", tabindex: "0", hidden: "" });
      pre.appendChild(el("code", null, s.code));
      tab.addEventListener("click", function () { select(i); });
      tablist.appendChild(tab);
      pres.push({ tab: tab, pre: pre, code: s.code });
    });
    var copy = el("button", { type: "button", class: "ex__copy", hidden: "" }, "Copiar");
    bar.appendChild(tablist);
    bar.appendChild(copy);
    wrap.appendChild(bar);
    pres.forEach(function (p) { wrap.appendChild(p.pre); });

    var active = 0, open = false;
    function select(i) {
      active = i;
      pres.forEach(function (p, j) {
        p.tab.setAttribute("aria-selected", String(j === i));
        p.tab.tabIndex = j === i ? 0 : -1;
        p.pre.hidden = !open || j !== i;
      });
    }
    tablist.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var next = (active + (e.key === "ArrowRight" ? 1 : -1) + pres.length) % pres.length;
      select(next); pres[next].tab.focus();
    });
    toggle.addEventListener("click", function () {
      open = !open;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "Ocultar código" : "Ver código";
      tablist.hidden = !open; copy.hidden = !open;
      tablist.style.display = open ? "contents" : "none";
      select(active);
    });
    tablist.style.display = "none";
    copy.addEventListener("click", function () {
      var text = pres[active].code;
      function done(ok) { copy.textContent = ok ? "Copiado" : "Selecione e copie"; setTimeout(function () { copy.textContent = "Copiar"; }, 1600); }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      else {
        var r = document.createRange(); r.selectNodeContents(pres[active].pre);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        try { done(document.execCommand("copy")); } catch (err) { done(false); }
      }
    });
    ex.appendChild(wrap);
  });

  /* ---------- Demos interativas ---------- */
  // Botões segmentados e chips de filtro: um ativo por grupo
  document.querySelectorAll("[data-demo-segmented]").forEach(function (group) {
    group.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || !group.contains(b)) return;
      group.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    });
  });

  // Abas (padrão das telas e shadcn)
  document.querySelectorAll("[data-demo-tabs]").forEach(function (root) {
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    function activate(t, focus) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute("aria-selected", String(on));
        x.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(x.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
      if (focus) t.focus();
    }
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { activate(t); });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") activate(tabs[(i + 1) % tabs.length], true);
        if (e.key === "ArrowLeft") activate(tabs[(i - 1 + tabs.length) % tabs.length], true);
      });
    });
  });

  // Switch
  document.querySelectorAll(".ui-switch[data-demo-switch]").forEach(function (s) {
    s.addEventListener("click", function () { s.setAttribute("aria-checked", String(s.getAttribute("aria-checked") !== "true")); });
  });

  // Dialog nativo
  document.querySelectorAll("[data-demo-open]").forEach(function (b) {
    b.addEventListener("click", function () {
      var d = document.getElementById(b.getAttribute("data-demo-open"));
      if (d && d.showModal) d.showModal();
    });
  });
  document.querySelectorAll("[data-demo-close]").forEach(function (b) {
    b.addEventListener("click", function () { var d = b.closest("dialog"); if (d) d.close(); });
  });

  // Toast
  document.querySelectorAll("[data-demo-toast]").forEach(function (b) {
    b.addEventListener("click", function () {
      var host = document.querySelector(".ui-toaster");
      if (!host) { host = el("div", { class: "ui-toaster", "aria-live": "polite" }); document.body.appendChild(host); }
      var t = el("div", { class: "ui-toast", role: "status" });
      t.innerHTML = '<div class="ui-toast__body"><p class="ui-toast__title"></p><p class="ui-toast__description"></p></div>';
      t.querySelector(".ui-toast__title").textContent = b.getAttribute("data-demo-toast");
      t.querySelector(".ui-toast__description").textContent = b.getAttribute("data-demo-toast-desc") || "";
      host.appendChild(t);
      setTimeout(function () { t.remove(); }, 4000);
    });
  });

  // Barra de progresso: slider de demonstração
  document.querySelectorAll("[data-demo-range]").forEach(function (r) {
    var target = document.getElementById(r.getAttribute("data-demo-range"));
    var out = document.getElementById(r.getAttribute("data-demo-out"));
    function sync() {
      if (target) target.style.width = r.value + "%";
      if (out) out.textContent = r.value + "%";
    }
    r.addEventListener("input", sync); sync();
  });
})();
