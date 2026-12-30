  // ---- the frame: nav, the one command box, the panel, keys, and the handle the plugin holds
  el.className = "vg-hq" + (opts.mobile ? " is-mobile" : "");
  el.innerHTML = `<nav class="vg-hq-nav" aria-label="Vault HQ"></nav>
    <div class="vg-hq-col"><header class="vg-hq-top"><span class="vg-hq-hist"></span><div class="vg-hq-box"><input class="vg-hq-search" type="search" aria-controls="vg-hq-menu" placeholder="Add a task or search…" aria-label="Add a task, or search" role="combobox" aria-expanded="false"><div class="vg-hq-menu" id="vg-hq-menu" role="listbox" hidden></div></div></header>
    <div class="vg-hq-main" tabindex="-1"></div></div><aside class="vg-hq-panel"></aside>`;
  root.appendChild(el); el.appendChild(toastEl);
  const hist = el.querySelector(".vg-hq-hist");
  // shown once there is something to go back to
  const drawHistory = () => { const h = VGActions.history.state(); hist.innerHTML = h.canUndo || h.canRedo || h.canPrevious ? VGParts.historyButtons(h, icon, "vg-hq-btn vg-hq-link") : ""; };
  hist.addEventListener("click", e => VGActions.history.press(e.target.closest("button"), at => { if (at.path && api.openNote) api.openNote(at.path); }));
  const unhistory = VGActions.history.subscribe(() => { relist(); render(); });
  drawHistory();
  const nav = el.querySelector(".vg-hq-nav"), main = el.querySelector(".vg-hq-main"), panel = el.querySelector(".vg-hq-panel"), search = el.querySelector(".vg-hq-search"), menu = el.querySelector(".vg-hq-menu");
  const openJournal = () => api.openDaily(day());
  // HQ measures its own pane, which Obsidian's sidebars narrow. The front page stays a desktop page down to 640 (a
  // phone is always narrower); between that and 900 the panel lies over it
  const narrow = () => el.clientWidth > 0 && el.clientWidth <= (!opts.mobile ? 640 : 900);
  const snug = () => !narrow() && el.clientWidth > 0 && el.clientWidth <= 1130;
  // a row on its way out (fadeOut) is not one you can go to
  const byKey = key => (key ? [...el.querySelectorAll("[data-key]")].find(x => x.dataset.key === key && !x.closest(".is-leaving")) : null);
  const rowsOf = box => [...box.querySelectorAll(".vg-hq-item:not(.is-leaving)")];
  // whatever had the keyboard keeps it; when it has gone (a finished row), the row that took its place takes it
  function refocus(key, index = -1) {
    const same = byKey(key), shut = same && same.closest("details:not([open])");
    if (shut && !same.matches("summary")) shut.open = true;
    // after the first task is finished the keyboard goes to the next one, not onto its Done button
    const lead = String(key).startsWith("lead|") && (key === "lead|main" || !same) && main.querySelector(".vg-hq-leadrow"); if (lead) return lead.focus({ preventScroll: true });
    if (same) return same.focus({ preventScroll: true });
    if (sel) return panel.querySelector("h3").focus({ preventScroll: true });
    const rows = rowsOf(main);
    if (index >= 0 && rows.length) rows[Math.min(index, rows.length - 1)].focus({ preventScroll: true }); else (main.querySelector(".vg-hq-leadrow") || main).focus({ preventScroll: true });
  }
  // ---- a redraw is built off screen, then morphed into the screen showing (idiomorph, src/vendor/idiomorph.js). An
  // element whose data-key is still there stays the same element, so the keyboard, the scroll and the open folds stay put,
  // and a row that comes or goes can move. idiomorph matches on ids: each data-key becomes one, per part of the frame.
  const MORPH_ID = "vghq" + (mountVaultHQ.mounted = (mountVaultHQ.mounted || 0) + 1);
  function stamp(tree, part) {
    const seen = new Map();
    tree.querySelectorAll("[data-key]").forEach(x => { const k = x.dataset.key, n = (seen.get(k) || 0) + 1; seen.set(k, n); x.id = `${MORPH_ID}-${part}-${encodeURIComponent(k)}${n > 1 ? "~" + n : ""}`; rename(x, x.id); });
    return tree;
  }
  // a fold the person opened or closed since the last redraw is remembered as they left it; one the code changed is not
  const drawnOpen = new Map();
  const summaries = () => [nav, main, panel].flatMap(p => [...p.querySelectorAll("details > summary[data-key]")]);
  function readFolds() { summaries().forEach(x => { const k = x.dataset.key, open = x.parentElement.open; if (drawnOpen.has(k) && drawnOpen.get(k) !== open) { if (open) folds.add(k); else folds.delete(k); } }); }
  function noteFolds() { drawnOpen.clear(); summaries().forEach(x => drawnOpen.set(x.dataset.key, x.parentElement.open)); }
  // ---- motion, from the tokens in hq.css: a finished row fades and folds away, a new row eases in, a new screen or panel
  // fades in. Only for a few rows at a time on the same screen (a filter that changes the whole list just changes), and
  // none under "reduce motion".
  const LEAVE_MAX = 3, ENTER_MAX = 6;
  function fadeOut(x) {
    if (x.contains(document.activeElement)) document.activeElement.blur();
    x.style.setProperty("--hq-leave-h", `${x.offsetHeight}px`); x.classList.add("is-leaving"); x.inert = true; x.setAttribute("aria-hidden", "true");
    // brought back before it has gone (Undo), the redraw takes the class off and it stays
    const gone = () => { if (x.classList.contains("is-leaving")) x.remove(); };
    x.addEventListener("animationend", gone, { once: true }); setTimeout(gone, 700);
  }
  const play = (x, cls) => { if (!x) return; x.classList.add(cls); x.addEventListener("animationend", () => x.classList.remove(cls), { once: true }); };
  // fresh: a box holding the new children of box (its children are morphed in, not the box itself)
  function morphInto(box, fresh, part, moves) {
    VGMorph.morph(box, [...stamp(fresh, part).childNodes], { morphStyle: "innerHTML", callbacks: {
      beforeNodeRemoved: x => { if (!moves || x.nodeType !== 1 || !x.matches(".vg-hq-item") || !moves.leaving.has(x.dataset.key)) return true; if (!x.classList.contains("is-leaving")) fadeOut(x); return false; },
      afterNodeAdded: x => { if (moves && x.nodeType === 1 && x.matches(".vg-hq-item") && moves.entering.has(x.dataset.key)) play(x, "is-entering"); },
    } });
  }
  let drawnView = "", drawnSel = "";
  // ---- where you have been. A "place" is what decides which page is showing; the redraw notices when it changes, so no
  // button records anything itself. Filters and the open panel are not places.
  const trail = [];
  let here = null, going = false;
  const placeNow = () => ({ cur, epicOpen, goalOpen, areaOnly, workOnly, dayOnly, routine, view: world.workView });
  const samePlace = (a, b) => Object.keys(a).every(k => k === "scroll" || a[k] === b[k]);
  function notePlace(scroll) {
    const now = placeNow();
    if (here && !going && !samePlace(here, now)) {
      // going back by a link on the page is still going back
      if (trail.length && samePlace(trail[trail.length - 1], now)) trail.pop(); else trail.push({ ...here, scroll });
      if (trail.length > 50) trail.shift();
    }
    here = now;
  }
  function back() {
    const to = trail.pop(); if (!to) return false;
    ({ cur, epicOpen, goalOpen, areaOnly, workOnly, dayOnly, routine } = to); world.workView = to.view; sel = null;
    going = true; render(); going = false; main.scrollTop = to.scroll || 0;
    return true;
  }
  const backBox = node('<span class="vg-hq-back"></span>'); hist.before(backBox);
  function drawBack() {
    if (!trail.length) return backBox.replaceChildren();
    if (!backBox.firstChild) { const b = button("← Back", back, { link: true, key: "back" }); b.title = "Back (Esc or Alt + Left)"; backBox.append(b); }
  }
  // a tab goes to its front page, not to whatever was last opened inside it
  const home = id => { closeMore(); epicOpen = goalOpen = areaOnly = workOnly = dayOnly = ""; routine = false; sel = null; setScreen(id); render(); };
  function render() {
    newDraw(); compute(); drawHistory();
    const before = handlerN, had = document.activeElement, inside = !!had && el.contains(had) && had !== search && !had.closest(".vg-hq-dialog");
    const key = inside && had.dataset ? had.dataset.key : "", index = inside ? rowsOf(main).indexOf(had.closest(".vg-hq-item")) : -1, scroll = main.scrollTop;
    notePlace(scroll); drawBack();
    readFolds();
    el.classList.toggle("is-narrow", narrow()); el.classList.toggle("is-snug", snug()); el.dataset.screen = cur; el.dataset.layout = cur === "today" ? layout : ""; el.classList.add("is-front");
    const navNext = document.createElement("div");
    navNext.append(node('<div class="vg-hq-brand">Vault HQ</div>'));
    SCREENS.forEach(([id, label, glyph]) => {
      const count = id === "today" ? todays().filter(inSystem).length : id === "work" ? live().length : 0;
      const b = button("", () => home(id), { link: true, on: cur === id, key: `screen|${id}` });
      b.dataset.screen = id; b.innerHTML = `${icon(glyph)}<span>${esc(label)}</span>${count ? `<small>${count}</small>` : ""}`; navNext.append(b);
    });
    if (api.openDaily) { const b = button("", openJournal, { link: true, key: "journal" }); b.innerHTML = `${icon("journal")}<span><i class="vg-hq-wide">Today's </i>journal</span>`; navNext.append(b); }
    const systems = node('<div class="vg-hq-systems"><h5>Systems</h5></div>');
    systemNames().sort().forEach(s => systems.append(button(s, () => { systemOnly = systemOnly === s ? "" : s; sel = null; folds.delete("systems"); nav.querySelectorAll("details[open]").forEach(d => { d.open = false; }); render(); }, { link: true, on: systemOnly === s, key: `system|${s}` })));
    // across the top there is no room for a list: the systems fold away behind one word
    if (systems.children.length > 1) navNext.append(!narrow() ? fold("systems", systemOnly || "Systems", [systems]) : systems);
    applyPalette();
    const page = node('<div class="vg-hq-page"></div>'); SCREEN[cur](page);
    const head = page.querySelector(".vg-hq-title");
    {
      const bar = scopeBar(); if (head) head.after(bar); else page.prepend(bar);
      // the switch and the screen's own filters and tools sit on one row under the title
      const controls = node('<div class="vg-hq-controls"></div>'); bar.before(controls);
      for (let n = bar; n && n.matches(".vg-hq-filters, .vg-hq-tools");) { const next = n.nextElementSibling; controls.append(n); n = next; }
      // on a phone the screen's lesser tools wait behind one button, so nothing is cut off and the row stays slim
      const spare = narrow() ? [...controls.querySelectorAll(".vg-hq-tools button:not(.is-primary)")] : [];
      if (spare.length) { const more = fold("toolmore", "···", spare); more.querySelector("summary").setAttribute("aria-label", "More actions"); controls.append(more); }
      controls.querySelectorAll(".vg-hq-tools").forEach(t => { if (!t.childElementCount) t.remove(); });
    }
    if (head && systemOnly) { const only = node('<div class="vg-hq-only"></div>'); only.append(button(`Only ${systemOnly}  ×`, () => { systemOnly = ""; render(); }, { key: "only" })); head.after(only); }
    const settings = customise(); if (!narrow()) navNext.append(settings); else page.append(settings);
    const panelNext = document.createElement("aside"); drawPanel(panelNext);
    // what moves: the rows that come and go on the screen already showing
    const view = `${cur}|${cur === "today" ? layout : ""}`, still = !drawnView || stillMotion();
    const keysIn = box => new Set([...box.querySelectorAll(".vg-hq-item")].map(x => x.dataset.key));
    let moves = null;
    if (!still && view === drawnView) {
      const was = keysIn(main), now = keysIn(page);
      const leaving = new Set([...was].filter(k => !now.has(k))), entering = new Set([...now].filter(k => !was.has(k)));
      moves = { leaving: leaving.size <= LEAVE_MAX ? leaving : new Set(), entering: entering.size <= ENTER_MAX ? entering : new Set() };
    }
    morphInto(nav, navNext, "nav");
    const pageBox = document.createElement("div"); pageBox.append(page); morphInto(main, pageBox, "main", moves);
    panel.className = panelNext.className; if (panelNext.hasAttribute("aria-label")) panel.setAttribute("aria-label", panelNext.getAttribute("aria-label"));
    morphInto(panel, panelNext, "panel");
    if (!still && view !== drawnView) play(main.querySelector(".vg-hq-page"), "is-switching");
    if (!still && sel && sel.key !== drawnSel) play(panel, "is-switching");
    drawnView = view; drawnSel = sel ? sel.key : "";
    noteFolds(); forgetHandlers(before);
    main.scrollTop = scroll;
    // a panel over the whole page takes the page out of the keyboard's reach
    const covers = !!sel && (narrow() || snug()); nav.inert = covers; el.querySelector(".vg-hq-col").inert = covers;
    if (inside && (!had.isConnected || had.closest(".is-leaving") || document.activeElement === document.body)) refocus(key, index);
  }
  // the panel, drawn into box (a new one each redraw, morphed into the one showing)
  function drawPanel(box) {
    box.className = "vg-hq-panel";
    // an open project is drawn from what it is now, not what it was when opened
    if (sel && sel.kind === "project") { const fresh = projects().find(p => p.path === sel.path); if (fresh) sel = asItem(fresh); }
    if (!sel) {
      return;
    }
    const it = sel, [head, rest] = nameOf(it);
    box.setAttribute("aria-label", head);
    box.classList.add("is-open");
    const close = button("Close", () => select(null), { key: "close" }); close.classList.add("vg-hq-close"); close.title = "Close (Esc)";
    box.append(close, node(`<h3 tabindex="-1">${esc(head)}</h3>`));
    if (rest) box.append(node(`<p class="vg-hq-rest">${esc(rest)}</p>`));
    const facts = [areaOf(it), it.state, it.why, it.day && `${it.kind === "done" ? "done " : ""}${agoWords(daysAgo(it.day))}`].filter(Boolean).join(" · ");
    if (facts) box.append(node(`<p class="vg-hq-rest">${esc(facts)}</p>`));
    if (it.next) box.append(node(`<p><b>Next:</b> ${esc(it.next)}</p>`));
    const proj = it.kind === "project" && projects().find(p => p.path === it.path);
    if (proj) {
      const open = proj.tasks || [], done = proj.ticked || 0;
      box.append(node(`<p class="vg-hq-rest">${esc([done || open.length ? `${plural(done, "step")} done, ${open.length} open` : "No steps written down", proj.updated ? `note edited ${agoWords(daysAgo(proj.updated))}` : ""].filter(Boolean).join(" · "))}</p>`));
      if (open.length) box.append(node(`<ul class="vg-hq-rest">${open.slice(0, 5).map(t => `<li>${esc(t.title || VGRules.plainTask(t.text || ""))}</li>`).join("")}${open.length > 5 ? `<li>and ${open.length - 5} more</li>` : ""}</ul>`));
    }
    if (it.summary) box.append(node(`<p class="vg-hq-rest">${esc(it.summary)}</p>`));
    const make = ([label, letter, go], i) => { const b = button(label, go, { primary: !i, key: `act|${label}` }); if (letter) { b.dataset.hint = letter; b.setAttribute("aria-keyshortcuts", letter); } return b; };
    const [few, others] = splitActions(it), acts = node('<div class="vg-hq-acts"></div>');
    acts.append(...few.map(make)); box.append(acts);
    if (others.length) { const rest = node('<div class="vg-hq-acts"></div>'); rest.append(...others.map((a, i) => make(a, i + 1))); box.append(fold("moreacts", "More", [rest])); }
    if (it.path) box.append(node(`<small class="vg-hq-src">${esc(it.path)}</small>`));
  }
  function select(item) {
    const from = sel && sel.key;
    sel = item; render();
    if (item) panel.querySelector("h3").focus({ preventScroll: true }); else refocus(from, 0);
  }
  // the phone's ··· is a menu, not a fold to remember: it closes on a choice, a press elsewhere and a change of screen
  function closeMore() {
    folds.delete("toolmore");
    const s = el.querySelector('summary[data-key="toolmore"]'), d = s && s.parentElement;
    if (!d || !d.open) return;
    if (d.lastElementChild.contains(document.activeElement)) s.focus();   // so a dialog it opens has somewhere to give the keyboard back to
    d.open = false;
  }
  const inMore = t => { const s = el.querySelector('summary[data-key="toolmore"]'); return !!s && s.parentElement.contains(t); };
  el.addEventListener("pointerdown", e => { if (!inMore(e.target)) closeMore(); });
  el.addEventListener("click", e => { if (inMore(e.target) && e.target.closest(".ds-more-body button")) closeMore(); }, true);
  const places = {};   // where each screen was scrolled to
  function setScreen(name) {
    const to = screenName(name), moved = to !== cur;
    if (moved) { closeMore(); places[cur] = main.scrollTop; cur = to; sel = null; if (opts.onScreen) opts.onScreen(to); }
    render();
    if (moved) main.scrollTop = places[to] || 0;
  }
  // ---- the command box: add a task, find a task or project, or jump to a screen. When what is typed matches
  // something, Enter goes there; when nothing does, Enter adds it as a task.
  let choices = [], at = 0, adding = false;
  const KEYS = [["/ or Ctrl K", "this box"], ["j / k", "next or previous row"], ["Enter", "open a row"], ["1 2 3", `${NAME.today}, ${NAME.work}, ${NAME.past}`], ["w", "Work, Personal, All"], ["4", "today's journal"], ["z", "undo"], ["Esc", "close, or clear a filter"]];
  const closeMenu = () => { menu.hidden = true; adding = false; search.setAttribute("aria-expanded", "false"); search.removeAttribute("aria-activedescendant"); };
  const markChoice = () => choices.forEach(([b], i) => { b.classList.toggle("is-sel", i === at); b.setAttribute("aria-selected", String(i === at)); if (i === at) search.setAttribute("aria-activedescendant", b.id); });
  const leave = () => { search.value = ""; closeMenu(); main.focus({ preventScroll: true }); };
  async function addTask(text) {
    try { await api.capture(text, "task"); setScreen("today"); toast("Added"); }
    catch (e) { toast(`Couldn't add it: ${(e && e.message) || e}`, null, true); search.value = text; }
  }
  const showSomeday = () => { folds.add("someday"); setScreen("today"); const s = byKey("someday"); if (s) { s.scrollIntoView({ block: "start" }); s.focus(); } };
  function drawMenu() {
    compute();
    const v = search.value.trim(), words = v.toLowerCase().split(/\s+/).filter(Boolean), has = s => words.every(w => String(s).toLowerCase().includes(w));
    const open = item => () => { setScreen(item.kind === "project" ? "work" : "today"); select(item); };
    const go = [...SCREENS.map(([id, label]) => [label, () => setScreen(id)]), ["Someday", showSomeday], ["Edit colours", openColourEditor], ...(api.openDaily ? [["Open today's journal", openJournal]] : []), ...(api.openStandup ? [["Open today's standup", () => api.openStandup(day())]] : [])];
    const groups = [
      ["Add", v && api.capture ? [[`Add task: ${v}`, () => addTask(v)]] : []],
      ["Go to", adding && !v ? [] : go.filter(([n]) => has(n))],
      ["Projects", v ? projects().filter(p => has(p.title)).slice(0, 4).map(p => [p.title, open(asItem(p))]) : []],
      ["Tasks", v ? LIST.filter(it => has(it.title)).slice(0, 6).map(it => [it.title, open(it)]) : []],
    ];
    menu.replaceChildren(); choices = [];
    if (adding && !v) menu.append(node('<p class="vg-hq-rest">Type the task, then press Enter.</p>'));
    let match = -1;
    groups.forEach(([label, list]) => {
      if (!list.length) return;
      menu.append(node(`<h6>${label}</h6>`));
      list.forEach(([name, act]) => {
        const pick = () => { leave(); act(); };
        const b = button(name, pick, { link: true }); b.id = `vg-hq-opt${choices.length}`; b.tabIndex = -1; b.setAttribute("role", "option"); b.onmousedown = e => e.preventDefault(); menu.append(b);
        if (match < 0 && label !== "Add" && !adding) match = choices.length;
        choices.push([b, pick]);
      });
    });
    if (v === "?") { menu.replaceChildren(node(`<div class="vg-hq-keys">${KEYS.map(([key, what]) => `<p><b>${esc(key)}</b> ${esc(what)}</p>`).join("")}</div>`)); choices = []; }
    at = v && match >= 0 ? match : 0; markChoice(); menu.hidden = !menu.children.length; search.setAttribute("aria-expanded", String(!menu.hidden));
  }
  search.oninput = search.onfocus = drawMenu; search.onblur = closeMenu;
  search.onkeydown = e => {
    e.stopPropagation();
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && choices.length) { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length; markChoice(); }
    if (e.key === "Enter" && choices[at]) { e.preventDefault(); choices[at][1](); }
    if (e.key === "Escape") { e.preventDefault(); leave(); }
  };
  const openPalette = () => { search.focus(); drawMenu(); };
  const openAdd = () => { adding = true; openPalette(); };
  // from the row with the keyboard, or the open one; an open panel follows
  function walk(step) {
    const rows = [...el.querySelectorAll(".vg-hq-main .vg-hq-item:not(.is-leaving), .vg-hq-panel .vg-hq-item")].filter(r => !r.closest("details:not([open])")); if (!rows.length) return;
    let i = rows.indexOf(document.activeElement); if (i < 0 && sel) i = rows.findIndex(r => r.dataset.key === sel.key);
    const to = rows[i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + step))];
    if (!sel) return to.focus();
    const key = to.dataset.key; to.click();
    const now_ = byKey(key); if (now_) { now_.focus(); now_.scrollIntoView({ block: "nearest" }); }
  }
  on(el, "mouseup", e => { if (e.button === 3 && back()) e.preventDefault(); });
  on(el, "keydown", e => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === "k") { e.preventDefault(); e.stopPropagation(); return openPalette(); }
    const menuOpen = k === "escape" && e.target.closest(".vg-hq-nav details[open]");
    if (menuOpen) { e.preventDefault(); e.stopPropagation(); menuOpen.open = false; folds.delete(menuOpen.querySelector("summary").dataset.key); return menuOpen.querySelector("summary").focus(); }
    if (e.altKey && k === "arrowleft" && trail.length) { e.preventDefault(); e.stopPropagation(); return back(); }
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches("input, textarea, select")) return;
    if (k === "/") { e.preventDefault(); return openPalette(); }
    if (k === "?") { e.preventDefault(); openPalette(); search.value = "?"; return drawMenu(); }
    if (["arrowdown", "arrowup", "j", "k"].includes(k)) { if (k.length === 1 || el.querySelector(".vg-hq-main .vg-hq-item")) { e.preventDefault(); return walk(k === "arrowdown" || k === "j" ? 1 : -1); } return; }
    if (k === "z") { e.preventDefault(); const undo = toastEl.querySelector("[data-undo]"); if (undo && !toastEl.hidden) undo.click(); else VGActions.history.press(hist.querySelector("[data-hundo]")); return; }
    if (k === "escape" && sel) { e.preventDefault(); e.stopPropagation(); return select(null); }
    if ((k === "escape" && trail.length) || (e.altKey && k === "arrowleft" && trail.length)) { e.preventDefault(); e.stopPropagation(); return back(); }
    if (k === "escape" && (systemOnly || dayOnly || workOnly || epicOpen)) { e.preventDefault(); e.stopPropagation(); systemOnly = dayOnly = workOnly = epicOpen = goalOpen = ""; return render(); }
    if (k === "w" && !sel) { e.preventDefault(); return setScope(SCOPES[(SCOPES.findIndex(s => s[0] === scopeNow()) + 1) % SCOPES.length][0]); }
    if (k === "4" && !sel && api.openDaily) { e.preventDefault(); return openJournal(); }
    if (/^[123]$/.test(k) && !sel) { e.preventDefault(); return setScreen(SCREENS[+k - 1][0]); }
    const a = sel && actionsFor(sel).find(x => x[1] === k); if (a) { e.preventDefault(); a[2](); }
  });
  const watch = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (el.clientWidth && (el.classList.contains("is-narrow") !== narrow() || el.classList.contains("is-snug") !== snug())) render(); }) : null;
  if (watch) watch.observe(el);
  render();
  // the keys work as soon as HQ is open, unless something else already has the keyboard
  if (el.clientWidth && (!document.activeElement || document.activeElement === document.body)) main.focus({ preventScroll: true });
  return {
    update(next, state) { DATA = next || DATA; if (state) STATE = state; relist(); if (!el.querySelector(".vg-hq-dialog")) render(); },
    setScreen, screen: () => cur, palette: openPalette,
    next() { const n = VGRules.hqNextOf(DATA, { review: STATE.review, today: day() }); if (n && n.key === "standup" && api.openStandup) return api.openStandup(day()); if (n && n.screen === "past") return setScreen("past"); setScreen("today"); const first = todays()[0] || (suggestions()[0] || {}).it; if (first) select(first); },
    showRows: path => ctx().showRows(path),
    pickNote: (placeholder, filter) => ctx().pick(placeholder, filter),
    items() { compute(); return LIST.slice(); },
    destroy() { closed = true; unhistory(); clearTimeout(toastTimer); if (watch) watch.disconnect(); el.remove(); },
  };
}
