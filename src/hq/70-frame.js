  // ---- the frame: nav, the one command box, the panel, keys, and the handle the plugin holds
  el.className = "vg-hq" + (opts.mobile ? " is-mobile" : "");
  el.innerHTML = `<nav class="vg-hq-nav" aria-label="Vault HQ"></nav>
    <div class="vg-hq-col"><header class="vg-hq-top"><span class="vg-hq-hist"></span><div class="vg-hq-box"><input class="vg-hq-search" type="search" placeholder="Add a task, search, or jump…" aria-label="Add a task, or search" role="combobox" aria-expanded="false"><div class="vg-hq-menu" role="listbox" hidden></div></div></header>
    <div class="vg-hq-main" tabindex="-1"></div></div><aside class="vg-hq-panel"></aside>`;
  root.appendChild(el); el.appendChild(toastEl);
  const hist = el.querySelector(".vg-hq-hist");
  const drawHistory = () => { hist.innerHTML = VGParts.historyButtons(VGActions.history.state(), icon, "vg-hq-btn vg-hq-link"); };
  hist.addEventListener("click", e => VGActions.history.press(e.target.closest("button"), at => { if (at.path && api.openNote) api.openNote(at.path); }));
  const unhistory = VGActions.history.subscribe(() => { relist(); render(); });
  drawHistory();
  const nav = el.querySelector(".vg-hq-nav"), main = el.querySelector(".vg-hq-main"), panel = el.querySelector(".vg-hq-panel"), search = el.querySelector(".vg-hq-search"), menu = el.querySelector(".vg-hq-menu");
  const narrow = () => el.clientWidth > 0 && el.clientWidth <= 900;
  const byKey = key => (key ? [...el.querySelectorAll("[data-key]")].find(x => x.dataset.key === key) : null);
  // the screen is redrawn whole: whatever had the keyboard keeps it, or the row that took its place does
  function refocus(key, index = -1) {
    const same = byKey(key); if (same) return same.focus({ preventScroll: true });
    const rows = main.querySelectorAll(".vg-hq-item");
    if (index >= 0 && rows.length) rows[Math.min(index, rows.length - 1)].focus({ preventScroll: true });
  }
  function render() {
    compute(); drawHistory();
    const had = document.activeElement, inside = !!had && el.contains(had) && had !== search && !had.closest(".vg-hq-dialog");
    const key = inside && had.dataset ? had.dataset.key : "", index = inside ? [...main.querySelectorAll(".vg-hq-item")].indexOf(had.closest(".vg-hq-item")) : -1, scroll = main.scrollTop;
    el.classList.toggle("is-narrow", narrow()); el.dataset.screen = cur; el.dataset.layout = cur === "today" ? layout : "";
    nav.replaceChildren(node('<div class="vg-hq-brand">Vault HQ</div>'));
    SCREENS.forEach(([id, label, glyph]) => {
      const count = id === "today" ? todays().length : id === "work" ? live().length : 0;
      const b = button("", () => setScreen(id), { link: true, on: cur === id, key: `screen|${id}` });
      b.dataset.screen = id; b.innerHTML = `${icon(glyph)}<span>${esc(label)}</span>${count ? `<small>${count}</small>` : ""}`; nav.append(b);
    });
    const systems = node('<div class="vg-hq-systems"><h5>Systems</h5></div>');
    systemNames().sort().forEach(s => systems.append(button(s, () => { systemOnly = systemOnly === s ? "" : s; sel = null; render(); }, { link: true, on: systemOnly === s, key: `system|${s}` })));
    nav.append(systems);
    applyPalette();
    const page = node('<div class="vg-hq-page"></div>'); main.replaceChildren(page); SCREEN[cur](page);
    const head = page.querySelector(".vg-hq-title"); if (head) head.after(customise());
    drawPanel(page);
    main.scrollTop = scroll;
    if (inside && (!had.isConnected || document.activeElement === document.body)) refocus(key, index);
  }
  function drawPanel(page) {
    panel.replaceChildren(); panel.className = "vg-hq-panel";
    if (!sel) {
      if (cur === "today") (narrow() ? page : panel).append(...sideLists());
      return;
    }
    const it = sel, [head, rest] = split(it.title);
    panel.classList.add("is-open");
    panel.append(button("Close", () => select(null), { link: true, key: "close" }), node(`<h3 tabindex="-1">${esc(head)}</h3>`));
    if (rest) panel.append(node(`<p class="vg-hq-rest">${esc(rest)}</p>`));
    const facts = [areaOf(it), it.state, it.why, it.day && agoWords(daysAgo(it.day))].filter(Boolean).join(" · ");
    if (facts) panel.append(node(`<p class="vg-hq-rest">${esc(facts)}</p>`));
    if (it.next) panel.append(node(`<p><b>Next:</b> ${esc(it.next)}</p>`));
    if (it.summary) panel.append(node(`<p class="vg-hq-rest">${esc(it.summary)}</p>`));
    const acts = node('<div class="vg-hq-acts"></div>'); actionsFor(it).forEach(([label, , go], i) => acts.append(button(label, go, { primary: !i, key: `act|${label}` }))); panel.append(acts);
    if (it.path) panel.append(node(`<small class="vg-hq-src">${esc(it.path)}</small>`));
  }
  function select(item) {
    const from = sel && sel.key;
    sel = item; render();
    if (item) panel.querySelector("h3").focus({ preventScroll: true }); else refocus(from, 0);
  }
  function setScreen(name) {
    const to = screenName(name);
    if (to !== cur) { cur = to; sel = null; main.scrollTop = 0; if (opts.onScreen) opts.onScreen(to); }
    render();
  }
  // ---- the command box: add a task, find a task or project, or jump to a screen
  let choices = [], at = 0;
  const closeMenu = () => { menu.hidden = true; search.setAttribute("aria-expanded", "false"); };
  const markChoice = () => choices.forEach(([b], i) => { b.classList.toggle("is-sel", i === at); b.setAttribute("aria-selected", String(i === at)); });
  async function addTask(text) {
    try { await api.capture(text, "task"); setScreen("today"); toast("Added"); }
    catch (e) { toast(`Couldn't add it: ${(e && e.message) || e}`, null, true); search.value = text; }
  }
  function drawMenu() {
    compute();
    const v = search.value.trim(), words = v.toLowerCase().split(/\s+/).filter(Boolean), has = s => words.every(w => String(s).toLowerCase().includes(w));
    const open = item => () => { setScreen(item.kind === "project" ? "work" : "today"); select(item); };
    const groups = [
      ["Add", v && api.capture ? [[`Add task: ${v}`, () => addTask(v)]] : []],
      ["Go to", [...SCREENS.map(([id, label]) => [label, () => setScreen(id)]), ["Colour theme", openColourEditor], ...(api.openDaily ? [["Open today's journal", () => api.openDaily(day())]] : []), ...(api.openStandup ? [["Open today's standup", () => api.openStandup(day())]] : [])].filter(([n]) => has(n))],
      ["Projects", v ? projects().filter(p => has(p.title)).slice(0, 4).map(p => [p.title, open(asItem(p))]) : []],
      ["Tasks", v ? LIST.filter(it => has(it.title)).slice(0, 6).map(it => [it.title, open(it)]) : []],
    ];
    menu.replaceChildren(); choices = [];
    groups.forEach(([label, list]) => {
      if (!list.length) return;
      menu.append(node(`<h6>${label}</h6>`));
      list.forEach(([name, go]) => {
        const pick = () => { search.value = ""; closeMenu(); search.blur(); go(); };
        const b = button(name, pick, { link: true }); b.setAttribute("role", "option"); b.onmousedown = e => e.preventDefault(); menu.append(b); choices.push([b, pick]);
      });
    });
    at = 0; markChoice(); menu.hidden = !choices.length; search.setAttribute("aria-expanded", String(!menu.hidden));
  }
  search.oninput = search.onfocus = drawMenu; search.onblur = closeMenu;
  search.onkeydown = e => {
    e.stopPropagation();
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && choices.length) { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length; markChoice(); }
    if (e.key === "Enter" && choices[at]) { e.preventDefault(); choices[at][1](); }
    if (e.key === "Escape") { search.value = ""; search.blur(); }
  };
  const openPalette = () => { search.focus(); drawMenu(); };
  function walk(step) {
    const rows = [...el.querySelectorAll(".vg-hq-item")].filter(r => !r.closest("details:not([open])")); if (!rows.length) return;
    const i = rows.indexOf(document.activeElement); rows[i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + step))].focus();
  }
  el.addEventListener("keydown", e => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "k") { e.preventDefault(); e.stopPropagation(); return openPalette(); }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input, textarea, select")) return;
    if (k === "/") { e.preventDefault(); return openPalette(); }
    if (["arrowdown", "arrowup", "j", "k"].includes(k)) { e.preventDefault(); return walk(k === "arrowdown" || k === "j" ? 1 : -1); }
    if (k === "z") { e.preventDefault(); const undo = toastEl.querySelector("[data-undo]"); if (undo && !toastEl.hidden) undo.click(); else VGActions.history.press(hist.querySelector("[data-hundo]")); return; }
    if (k === "escape" && sel) { e.preventDefault(); e.stopPropagation(); return select(null); }
    if (/^[123]$/.test(k) && !sel) { e.preventDefault(); return setScreen(SCREENS[+k - 1][0]); }
    const a = sel && actionsFor(sel).find(x => x[1] === k); if (a) { e.preventDefault(); a[2](); }
  });
  const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (el.classList.contains("is-narrow") !== narrow()) render(); }) : null;
  if (watch) watch.observe(el);
  render();
  return {
    update(next, state) { DATA = next || DATA; if (state) STATE = state; relist(); if (!el.querySelector(".vg-hq-dialog")) render(); },
    setScreen, screen: () => cur, palette: openPalette,
    next() { const n = VGRules.hqNextOf(DATA, { review: STATE.review, today: day() }); if (n && n.key === "standup" && api.openStandup) return api.openStandup(day()); if (n && n.screen === "past") return setScreen("past"); setScreen("today"); const first = todays()[0] || (suggestions()[0] || {}).it; if (first) select(first); },
    showRows: path => ctx().showRows(path),
    pickNote: (placeholder, filter) => ctx().pick(placeholder, filter),
    items() { compute(); return LIST.slice(); },
    destroy() { unhistory(); clearTimeout(toastTimer); if (watch) watch.disconnect(); el.remove(); },
  };
}
