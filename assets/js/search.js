// Search for the whole host, in the modal of _includes/search-modal.html,
// which looks and behaves like the search of seand.xyz (and of the GNOME HIG
// book under /gnome-2-hig-book/): the header button or Ctrl/Cmd+K opens it,
// results appear as you type, the arrow keys and Enter pick one, and Esc
// closes it. A link with ?s=<words> opens it with that search.
//
// Results come in groups: the project cards (from the page's JSON), then each
// project site in _config.yml's sub_search through its own Pagefind index
// (https://pagefind.app/), then a link that searches seand.xyz instead.
(() => {
  "use strict";

  const modal = document.getElementById("search-modal");
  if (!modal) return;
  const input = modal.querySelector("input");
  const list = modal.querySelector(".search-result");
  const statusEl = modal.querySelector("[data-search-status]");
  const countEl = modal.querySelector("[data-search-count]");
  const openers = document.querySelectorAll("[data-search-open]");

  const PER_SITE = 8; // Pagefind results shown per site; the rest are a link away
  const sites = JSON.parse(modal.dataset.sites || "[]");
  const projects = (() => {
    const el = document.getElementById("search-projects");
    const decode = (s) => new DOMParser().parseFromString(s, "text/html").documentElement.textContent;
    return el ? JSON.parse(el.textContent).map((p) => ({ ...p, text: decode(p.text) })) : [];
  })();

  let generation = 0; // bumped by every search, so stale ones stop
  let selected = -1;
  let opener = null;
  let debounce = null;

  const escapeHTML = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);

  // Each site's Pagefind, loaded once; null when its index can't be loaded
  // (as under `jekyll serve`, which serves no project sites).
  const pagefinds = new Map();
  function loadPagefind(site) {
    if (!pagefinds.has(site.path)) {
      pagefinds.set(site.path, import(`${site.path}pagefind/pagefind.js`)
        .then(async (pf) => {
          await pf.options({ baseUrl: site.path, excerptLength: 24, noWorker: true });
          await pf.init();
          return pf;
        })
        .catch(() => null));
    }
    return pagefinds.get(site.path);
  }
  const loadAll = () => Promise.all(sites.map(loadPagefind));

  // Projects --------------------------------------------------------------
  // Every word must appear in the card; cards whose name holds more of the
  // words come first, then the cards' own order.
  function searchProjects(q) {
    const ws = words(q);
    return projects
      .map((p, i) => {
        const name = p.name.toLowerCase();
        const all = `${name} ${p.role.toLowerCase()} ${p.text.toLowerCase()}`;
        if (!ws.every((w) => all.includes(w))) return null;
        return { p, i, byName: ws.filter((w) => name.includes(w)).length };
      })
      .filter(Boolean)
      .sort((a, b) => (b.byName - a.byName) || (a.i - b.i))
      .map((m) => m.p);
  }

  // A stretch of the card's text around the first match, words marked.
  function projectExcerpt(text, q) {
    const ws = words(q);
    const lower = text.toLowerCase();
    const at = Math.min(...ws.map((w) => lower.indexOf(w)).filter((i) => i >= 0), Infinity);
    let start = at === Infinity ? 0 : Math.max(0, lower.lastIndexOf(" ", Math.max(0, at - 30)) + 1);
    let end = Math.min(text.length, start + 180);
    if (end < text.length) end = text.lastIndexOf(" ", end);
    let html = escapeHTML(text.slice(start, end));
    const pattern = ws.map((w) => escapeHTML(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    if (pattern) html = html.replace(new RegExp(`(${pattern})`, "gi"), "<mark>$1</mark>");
    return (start > 0 ? "… " : "") + html + (end < text.length ? " …" : "");
  }

  function projectHTML(p, q) {
    return `<a class="search-result-item search-result-project" href="/#${escapeHTML(p.anchor)}" role="option">` +
      `<img class="search-result-item-icon" src="${escapeHTML(p.icon)}" alt="" width="40" height="40" loading="lazy">` +
      `<span class="search-result-item-body">` +
      `<span class="search-result-item-trail">${escapeHTML(p.role)}</span>` +
      `<span class="search-result-item-title">${escapeHTML(p.name)}</span>` +
      `<span class="search-result-item-content">${projectExcerpt(p.text, q)}</span>` +
      `</span></a>`;
  }

  // Project sites ---------------------------------------------------------
  // Pagefind excerpts are HTML-escaped text with <mark> around matches.
  function pageHTML(site, r) {
    const title = (r.meta && r.meta.title) || r.url;
    const trail = (r.meta && r.meta.chapter) || site.name;
    return `<a class="search-result-item" href="${escapeHTML(r.url)}" role="option">` +
      `<span class="search-result-item-body">` +
      `<span class="search-result-item-trail">${escapeHTML(trail)}</span>` +
      `<span class="search-result-item-title">${escapeHTML(title)}</span>` +
      (r.excerpt ? `<span class="search-result-item-content">${r.excerpt}</span>` : "") +
      `</span></a>`;
  }

  // The site's own search, for all its results (its page takes ?s= too).
  function moreHTML(site, n, q) {
    const url = new URL(site.path, location.href);
    url.searchParams.set("s", q);
    return `<a class="search-result-item search-result-more" href="${escapeHTML(url.href)}" role="option">` +
      `<span class="search-result-item-title">All ${n} results in the ${escapeHTML(site.name)} →</span></a>`;
  }

  function seandHTML(q) {
    const url = new URL(modal.dataset.seand);
    url.searchParams.set("s", q);
    return `<a class="search-result-item search-result-seand" href="${escapeHTML(url.href)}" role="option">` +
      `<span class="search-result-item-body">` +
      `<span class="search-result-item-trail">seand.xyz</span>` +
      `<span class="search-result-item-title">Search seand.xyz for “${escapeHTML(q)}” →</span>` +
      `</span></a>`;
  }

  const group = (title, html) =>
    `<div class="search-result-group" role="presentation">` +
    `<p class="search-result-group-title" role="presentation">${escapeHTML(title)}</p>${html}</div>`;

  // Search ------------------------------------------------------------------
  function setStatus(text) {
    statusEl.textContent = text;
    statusEl.hidden = !text;
  }

  async function search() {
    const gen = ++generation;
    const q = input.value.trim();
    select(-1);
    if (!q) {
      list.replaceChildren();
      input.setAttribute("aria-expanded", "false");
      countEl.textContent = "";
      setStatus("Type something to search...");
      return;
    }

    const found = searchProjects(q);
    const pfs = await loadAll();
    if (gen !== generation) return;
    const groups = await Promise.all(sites.map(async (site, i) => {
      const pf = pfs[i];
      if (!pf) return { site, missing: true };
      const s = await pf.search(q);
      const data = await Promise.all(s.results.slice(0, PER_SITE).map((r) => r.data()));
      return { site, total: s.results.length, data };
    }));
    if (gen !== generation) return; // superseded

    let html = "";
    if (found.length) html += group("Projects", found.map((p) => projectHTML(p, q)).join(""));
    for (const g of groups) {
      if (!g.data || !g.data.length) continue;
      html += group(g.site.name,
        g.data.map((r) => pageHTML(g.site, r)).join("") +
        (g.total > g.data.length ? moreHTML(g.site, g.total, q) : ""));
    }
    html += group("Elsewhere", seandHTML(q));
    list.innerHTML = html;
    list.querySelectorAll(".search-result-item").forEach((el, i) => { el.id = `search-result-${i}`; });
    input.setAttribute("aria-expanded", "true");

    const total = found.length + groups.reduce((n, g) => n + (g.total || 0), 0);
    countEl.textContent = total === 1 ? "1 result" : `${total} results`;
    const missing = groups.filter((g) => g.missing).map((g) => g.site.name);
    setStatus([
      total ? "" : `Nothing matches “${q}”.`,
      missing.length ? `Search isn’t available for the ${missing.join(", ")} on this copy of the site.` : "",
    ].filter(Boolean).join(" "));
  }

  // Selection -------------------------------------------------------------
  const items = () => [...list.querySelectorAll(".search-result-item")];

  function select(i) {
    const all = items();
    all.forEach((el, j) => el.classList.toggle("search-item-selected", j === i));
    selected = i;
    if (i >= 0 && all[i]) {
      input.setAttribute("aria-activedescendant", all[i].id);
      all[i].scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  }

  function move(step) {
    const n = items().length;
    if (!n) return;
    select(selected < 0 ? (step > 0 ? 0 : n - 1) : (selected + step + n) % n);
  }

  input.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(search, 120);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = items()[selected < 0 ? 0 : selected];
      if (target) target.click();
    }
  });
  // A project card is on this page: close the modal so the jump shows it.
  list.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (a && a.classList.contains("search-result-project") && location.pathname === "/") close(false);
  });

  // Opening and closing -----------------------------------------------------
  function open() {
    if (!modal.hidden) return;
    opener = document.activeElement;
    loadAll();
    // Keep the page from shifting when its scrollbar goes away.
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflowY = "hidden";
    document.body.style.paddingRight = scrollbar ? `${scrollbar}px` : "";
    modal.hidden = false;
    input.focus();
    input.select();
  }

  function close(refocus = true) {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflowY = "";
    document.body.style.paddingRight = "";
    select(-1);
    // Drop a linked search from the URL, so a reload doesn't reopen it.
    const url = new URL(location.href);
    if (url.searchParams.has("s")) {
      url.searchParams.delete("s");
      history.replaceState(history.state, "", url);
    }
    if (refocus && opener && opener.focus) opener.focus();
  }

  openers.forEach((b) => {
    b.addEventListener("click", open);
    b.hidden = false;
  });
  modal.querySelectorAll("[data-search-close]").forEach((el) => el.addEventListener("click", () => close()));
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      modal.hidden ? open() : close();
    } else if (e.key === "Escape" && !modal.hidden) {
      e.preventDefault();
      close();
    }
  });

  const linked = new URLSearchParams(location.search).get("s");
  if (linked && linked.trim()) {
    input.value = linked.trim();
    open();
    search();
  }
})();
