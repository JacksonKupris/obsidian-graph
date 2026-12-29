  // ---------------------------------------------------------------- today strip: what this view says right now, and one thing to do about it
  const todayHidden = new Set();
  const topBy = (xs, f) => xs.reduce((best, x) => best == null || f(x) > f(best) ? x : best, null);
  // each view says its own (20-maps.js); one showing its library scene in 3D says what that scene says
  // the library's own finding, else the view's
  const todayFor = v => (deepOf(v) && libToday()) || (VIEWS[v] && VIEWS[v].today ? VIEWS[v].today() : null);
  function renderToday() {
    const bar = $(".vg-today"); if (!bar) return;
    const t = opts.compact || replay || todayHidden.has(st.view) ? null : todayFor(st.view);
    if (!t) { bar.hidden = true; return; }
    bar.hidden = false; const tx = $(".vg-today-text"); tx.textContent = t.text; tx.title = t.title ? t.text + " · " + t.title : t.text;   // the whole text on hover
    // a tap or Enter opens a cut-off line to its full text; it is a button that says whether it is open
    const toggle = () => { bar.classList.toggle("is-open"); tx.setAttribute("aria-expanded", String(bar.classList.contains("is-open"))); };
    tx.setAttribute("role", "button"); tx.tabIndex = 0; tx.setAttribute("aria-expanded", String(bar.classList.contains("is-open")));
    tx.onclick = toggle; tx.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
    const b = $(".vg-today-act"); b.hidden = !t.run; b.textContent = t.label; b.onclick = () => t.run && t.run();
    todayRoom();
  }
  // the room kept under the strip (--vg-today-h, which the status pill and the framing read) is the strip's real height and its gap:
  // on a phone its buttons are tap size, and an opened line wraps, so a fixed number put the pill under it
  const TODAY_GAP = 8;
  function todayRoom() { const bar = $(".vg-today"), app = $(".vg-app"); if (!bar || !app) return; if (bar.hidden) app.style.removeProperty("--vg-today-h"); else if (bar.offsetHeight) app.style.setProperty("--vg-today-h", bar.offsetHeight + TODAY_GAP + "px"); }
  // what sits above the Cosmos toolbar (time bar, toasts) clears it, whatever number of rows it takes
  watch("ResizeObserver", () => { const h = $(".vg-dock").offsetHeight; if (h) root.style.setProperty("--vg-dock-h", h + "px"); }, $(".vg-dock"));
  watch("ResizeObserver", () => { const h = $(".vg-status").offsetHeight; if (h) root.style.setProperty("--vg-status-h", h + "px"); }, $(".vg-status"));
  watch("ResizeObserver", todayRoom, $(".vg-today"));
  // chart text is drawn in the chart's own units and scaled with the drawing, so each chart gets the unit size that comes out at 11 px on screen
  const CHART_PX = 11.5, CHART_ROOM = 0.9, CHART_PAD = 2, LINE_EM = 1.2;
  let fitCanvas = null;
  // a line of chart text as wide as it shows on screen, in px: the same whatever the drawing's units
  const chartTextPx = (t, str) => { const c = getComputedStyle(t), g = (fitCanvas || (fitCanvas = document.createElement("canvas"))).getContext("2d"); g.font = `${c.fontStyle} ${c.fontWeight} ${CHART_PX}px ${c.fontFamily}`; return g.measureText(str).width; };
  // a label wider than the chart can't be made to fit by widening the drawing (its text grows just as fast), so it wraps
  // onto lines no wider than room px. Its own words are kept in data-full; it is only rewritten when its lines change,
  // and goes back to one line when the chart is wide enough again. A label its chart drew with its own tspans is left alone.
  function wrapChartLabel(t, room) {
    const mine = t.dataset.lines != null && t.textContent === t.dataset.lines.split("\n").join("");
    if (!mine && t.childElementCount) return;
    const full = mine ? t.dataset.full : t.textContent, x = (t.getAttribute("x") || "0").trim(); if (/[\s,]/.test(x)) return;
    if (!mine && chartTextPx(t, full) <= room) return;   // most labels: one line that fits
    const lines = [];
    for (const word of full.split(" ")) { const n = lines.length - 1; if (n >= 0 && chartTextPx(t, lines[n] + " " + word) <= room) lines[n] += " " + word; else lines.push(word); }
    if (lines.length < 2) { if (mine) { t.textContent = full; delete t.dataset.lines; delete t.dataset.full; } return; }
    const key = lines.join("\n"); if (mine && key === t.dataset.lines) return;
    t.textContent = ""; t.dataset.full = full; t.dataset.lines = key;
    lines.forEach((ln, i) => { const sp = document.createElementNS("http://www.w3.org/2000/svg", "tspan"); sp.setAttribute("x", x); if (i) sp.setAttribute("dy", LINE_EM + "em"); sp.textContent = ln; t.appendChild(sp); });
  }
  // every label's box in the chart's units, with the text sized for a drawing wd units wide (null: not drawn)
  function chartBoxes(s, texts, wd, w) {
    s.style.setProperty("--chart-fs", (CHART_PX * wd / w).toFixed(3) + "px");
    return texts.map(t => { try { const b = t.getBBox(); return b.width ? b : null; } catch (e) { return null; } });
  }
  // In a narrow panel the text grows in the chart's units, so a label near an edge would be cut off: the drawing is widened
  // on that side. Widening grows the text too, so the width is worked out, not guessed in rounds: a label's size follows the
  // drawing's width in a straight line, so its boxes at two widths give each edge as a line, and the narrowest width where
  // every left edge and every right edge fit follows from those lines. Then the height grows for any label above or below
  // (a wrapped label's lines). How wide this computer's fonts are no longer matters.
  function fitChartText() {
    for (const s of root.querySelectorAll("svg.vg-st, svg.vg-sci-chart")) {
      const w = s.getBoundingClientRect().width, v0 = s.dataset.vb0 || (s.dataset.vb0 = s.getAttribute("viewBox") || "");
      const [x0, y0, w0, h0] = v0.split(/[\s,]+/).map(Number); if (!(w > 20 && w0)) continue;
      const texts = [...s.querySelectorAll("text")];
      for (const t of texts) wrapChartLabel(t, CHART_ROOM * w);
      // each edge as [a, b]: at a drawing wd wide it sits at a + b * wd. The drawing's own edges are edges too; the padding is 2 px.
      const A = chartBoxes(s, texts, w0, w);
      let x = x0, wd = w0, C = A;   // C: the boxes at the width chosen
      if (A.some(a => a && (a.x < x0 - 0.5 || a.x + a.width > x0 + w0 + 0.5))) {   // something sticks out at the drawing's own width
        const B = chartBoxes(s, texts, 2 * w0, w), pad = CHART_PAD / w, left = [[x0, 0]], right = [[x0 + w0, 0]];
        texts.forEach((t, i) => { const a = A[i], b = B[i]; if (!a || !b) return;
          const sl = (b.x - a.x) / w0, sr = (b.x + b.width - a.x - a.width) / w0;
          left.push([a.x - sl * w0, sl - pad]); right.push([a.x + a.width - sr * w0, sr + pad]); });
        // a left edge l and a right edge r both fit when the drawing spans them: l(wd) + wd >= r(wd)
        for (const [la, lb] of left) for (const [ra, rb] of right) { const k = lb + 1 - rb, c = la - ra; if (k > 0 && c + k * wd < 0) wd = -c / k; }
        x = Math.min(...left.map(([a, b]) => a + b * wd)); C = chartBoxes(s, texts, wd, w);
      }
      // the text size is now settled, so its boxes give every label's top and bottom
      const pv = CHART_PAD * wd / w; let top = y0, bottom = y0 + h0;
      for (const b of C) if (b) { top = Math.min(top, b.y - pv); bottom = Math.max(bottom, b.y + b.height + pv); }
      const vb = `${x} ${top} ${wd} ${bottom - top}`; if (s.getAttribute("viewBox") !== vb) s.setAttribute("viewBox", vb);
    }
  }
  // a fit is queued for the next frame after anything is drawn or resized; fitQueued says one is still to run
  let fitQueued = false;
  { let q = 0; const again = () => { cancelAnimationFrame(q); fitQueued = true; q = requestAnimationFrame(() => { fitQueued = false; fitChartText(); }); }; watch("MutationObserver", again, root, { childList: true, subtree: true }); watch("ResizeObserver", again, root); }
  // the charts on screen are final: no lens is still loading and no fit is still to run (tests wait on this, not on a sleep)
  const chartsSettled = () => !fitQueued && !root.querySelector(".vg-lens-body[aria-busy='true']");
  $(".vg-today-x").onclick = () => { todayHidden.add(st.view); renderToday(); };

  // ---------------------------------------------------------------- save the current view in one click
  $(".vg-savebtn").onclick = () => {
    const name = `${viewName(st.view)}${st.focus && byId[st.focus] ? " · " + byId[st.focus].name : ""} · ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
    keepSaved(snapshotView(name));
  };

  // ---------------------------------------------------------------- search palette
  const fuzzy = VGRules.fuzzyScore;
  // a word list (a cluster's keywords): each query word has to begin, or sit inside, one of its words; half of them at least
  const wordHits = (q, s) => {
    const qw = q.split(/\s+/).filter(w => w.length > 1), sw = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const m = qw.filter(w => sw.some(x => x.startsWith(w) || (w.length > 3 && x.includes(w)))).length;
    return qw.length && m * 2 >= qw.length ? m * 4 - (qw.length - m) : -1;
  };
  const lift = (score, by) => score < 0 ? -1 : score + by;   // ranks a kind higher, but never turns a miss into a match
  let palItems = [], palIdx = 0, palMode = null;
  function openPalette(mode) {
    if (palMode && palMode.pick) palMode.pick(null);   // a pick still waiting: it was abandoned
    palMode = mode && (mode.pathFrom || mode.pickFor || mode.linkFrom || mode.pick) ? mode : null;
    const p = $(".vg-palette"); p.hidden = false;
    const input = $(".vg-pq"); input.value = (mode && mode.query) || "";
    input.placeholder = palMode && palMode.pick ? palMode.placeholder || "Choose a note…" : palMode && palMode.linkFrom ? `Link “${byId[palMode.linkFrom].name}” from which note?` : palMode && palMode.pickFor ? "Which note or map is this star?" : palMode ? `Path from “${byId[palMode.pathFrom].name}” to…` : "Search notes and topics…";
    renderPalette(input.value); palAll(); input.focus();
  }
  // "Highlight all" is offered when there are words and notes that match them, in a plain search (a pick or a path wants one note)
  function palAll() { $(".vg-pal-all").hidden = !!palMode || !$(".vg-pq").value.trim() || !palItems.some(x => x.kind === "note"); }
  function closePalette() {
    if (palMode && palMode.pick) { const r = palMode.pick; palMode = null; r(null); }   // closed without choosing
    $(".vg-palette").hidden = true; root.focus({ preventScroll: true });
  }
  // what the palette lists: everything, or in a mode only notes (a pick narrows them with its own filter)
  const palNote = n => !palMode || (palMode.pick ? !n.ghost && !n.person && (!palMode.filter || palMode.filter(n.id)) : !special(n) || (palMode.pickFor && n.moc));
  const noteMatches = q => nodes.filter(palNote).map(n => ({ kind: "note", id: n.id, score: Math.max(fuzzy(q, n.name), VGRules.pathScore(q, n.folder + "/" + n.name)) })).filter(x => x.score >= 0);
  // every note the words are about: those that hold them as written; the near spellings only when none does
  const allMatches = q => { const said = nodes.filter(n => palNote(n) && (n.folder + "/" + n.name).toLowerCase().includes(q)); return (said.length ? said : noteMatches(q)).map(x => x.id); };
  function renderPalette(q) {
    q = q.trim().toLowerCase();
    if (!q) {
      // a pick with its own filter (a map, a hub) lists the most relied-on notes that pass it: maps aren't in the ranking
      const draft = n => n.id.startsWith(FOLDERS.inbox + "/") ? 1 : 0;   // filed notes before inbox drafts
      const pool = palMode && palMode.filter ? nodes.filter(palNote).sort((a, b) => draft(a) - draft(b) || byImportance(a, b)).map(n => n.id) : ranked.filter(id => palNote(byId[id]));
      palItems = pool.slice(0, 8).map(id => ({ kind: "note", id, score: 0 }));
    } else {
      const ns = noteMatches(q);
      const cs = palMode ? [] : DATA.clusters.map(c => ({ kind: "cluster", c: c.id, score: lift(Math.max(fuzzy(q, c.name), fuzzy(q, c.label || ""), wordHits(q, c.keywords || "") - 1), 1) })).filter(x => x.score >= 0);
      const svs = palMode ? [] : savedViews.map((v, i) => ({ kind: "saved", i, score: lift(fuzzy(q, v.name), 2) })).filter(x => x.score >= 0);
      palItems = [...svs, ...cs, ...ns].sort((a, b) => b.score - a.score).slice(0, 40);
      if (opts.writeNote && !palMode && !nodes.some(n => n.name.toLowerCase() === q)) palItems.push({ kind: "create", score: -1 });
    }
    palIdx = 0;
    const list = $(".vg-palette-list");
    list.innerHTML = (q ? "" : VGParts.heading("Most connecting")) + palItems.map((it, i) => it.kind === "create"
      ? `<div class="vg-pitem" role="option" data-create data-i="${i}">${icon("plus", 14)}<span class="vg-item-main"><b>Create “${esc($(".vg-pq").value.trim())}”</b><span class="vg-item-sub">New note in ${esc(FOLDERS.inbox)}</span></span></div>`
      : it.kind === "saved"
      ? `<div class="vg-pitem" role="option" data-i="${i}">${icon("layers", 14)}<span class="vg-item-main"><b>${esc(savedViews[it.i].name)}</b><span class="vg-item-sub">${savedViews[it.i].view ? "Saved view" : "Saved filter"}</span></span></div>`
      : it.kind === "cluster"
      ? `<div class="vg-pitem" role="option" data-i="${i}"><span class="vg-dot" style="background:${colorOf(it.c)}"></span><span class="vg-item-main"><b>${esc(clusterName(it.c))}</b><span class="vg-item-sub">Topic · ${plural(clusterById[it.c].size, "note")}</span></span></div>`
      : `<div class="vg-pitem" role="option" data-i="${i}"><span class="vg-dot ${byId[it.id].ghost ? "is-ghost" : ""}" style="background:${dotOf(it.id)}"></span><span class="vg-item-main">${label(it.id)}<span class="vg-item-sub">${esc(byId[it.id].folder || "/")}</span></span></div>`).join("")
      || emptyNext("No note or topic names match.", "new:note", "lens:write");
    wireNext(list); list.querySelectorAll(".vg-empty-next button").forEach(b => b.addEventListener("click", () => closePalette()));   // a next step leaves the search
    list.querySelectorAll(".vg-pitem").forEach(el => {
      el.onmousemove = () => movePal(+el.dataset.i);
      el.onclick = () => choosePal(+el.dataset.i, false);
    });
    movePal(0);
    // Recall (opts.recall: the plugin's search inside notes): a moment after typing stops, the places you dealt with
    // it before, under the name matches. A newer query drops an older answer.
    const tok = ++recallTok;
    if (q.length >= 3 && opts.recall && !palMode) setTimeout(async () => {
      if (tok !== recallTok) return;
      let hits = []; try { hits = await opts.recall(q); } catch (e) { return; }
      if (tok !== recallTok || $(".vg-palette").hidden || !hits.length) return;
      const at = palItems.length, none = list.querySelector(".vg-empty"); if (none) none.remove();
      hits.forEach(h => palItems.push({ kind: "recall", h }));
      // the hits, then the notes related to them (similar meaning, or linked to the top hit) under their own heading
      const row = (h, k) => `<div class="vg-pitem vg-recall" role="option" data-i="${at + k}">${icon(h.kind === "code" ? "code" : h.kind === "related" ? "link" : "file", 14)}<span class="vg-item-main"><b>${esc(VGShared.nameOf(h.path))}${h.heading ? ` <span class="vg-muted">§ ${esc(h.heading)}</span>` : ""}</b>`
        + `<span class="vg-item-sub">${esc(h.why.join(" · "))}${h.lang ? " · " + esc(h.lang) : ""}${h.date ? " · " + esc(h.date) : ""}${h.kind === "related" ? "" : " · line " + h.line}</span>${h.snippet ? `<pre class="vg-recall-snip">${esc(h.snippet)}</pre>` : ""}</span></div>`;
      const firstRel = hits.findIndex(h => h.kind === "related");
      list.insertAdjacentHTML("beforeend", VGParts.heading("In your notes") + hits.map((h, k) => (k === firstRel ? VGParts.heading("Related") : "") + row(h, k)).join(""));
      list.querySelectorAll(".vg-recall").forEach(el => { el.onmousemove = () => movePal(+el.dataset.i); el.onclick = () => choosePal(+el.dataset.i, false); });
      const cr = list.querySelector("[data-create]"); if (cr) list.appendChild(cr);   // creating stays the last resort
      if (!palItems.slice(0, at).some(x => x.kind !== "create")) movePal(at);   // nothing matched by name: the best place you wrote about it
    }, 220);
  }
  let recallTok = 0;
  function movePal(i) {
    palIdx = Math.max(0, Math.min(palItems.length - 1, i));
    $$(".vg-pitem").forEach(el => { const on = +el.dataset.i === palIdx; el.classList.toggle("is-on", on); el.setAttribute("aria-selected", on); if (on) el.scrollIntoView({ block: "nearest" }); });
  }
  async function choosePal(i, all) {
    const q = $(".vg-pq").value.trim();
    const pick = palMode && palMode.pick; if (pick) palMode.pick = null;   // answered below, not by closePalette
    closePalette();
    if (pick) { const it = palItems[i]; palMode = null; pick(it && it.kind === "note" ? it.id : null); return; }
    if (all && q) {
      const ids = new Set(allMatches(q.toLowerCase()));
      setHighlight(ids, `“${q}” · ${ids.size} matches`); select(null);
      if ([...ids].some(id => visible(byId[id]))) fit(n => ids.has(n.id));
      return;
    }
    const it = palItems[i]; if (!it) return;
    if (it.kind === "recall") { if (opts.openNote) opts.openNote(it.h.path, false); return; }
    if (it.kind === "create") { createNote(NEW_KINDS.note, q); return; }   // the note where you dealt with it
    if (palMode && palMode.linkFrom && it.kind === "note") { const from = it.id, to = palMode.linkFrom; palMode = null;
      if (await confirmBox("Link it", `Add a link to <b>${esc(byId[to].name)}</b> in <b>${esc(byId[from].name)}</b>'s Related section?`, "Link")) { await actOnSuggestion("link", from, to, document.createElement("button")); select(to); } return; }
    if (palMode && palMode.pickFor && it.kind === "note") { const b = cos.bodies.find(x => x.id === palMode.pickFor); palMode = null; if (b) { b.target = it.id; cosmosCapture(); persistSoon(); alpha = Math.max(alpha, 0.5); selectBody(b.id); } return; }
    if (palMode && it.kind === "note") { findPath(palMode.pathFrom, it.id); palMode = null; return; }
    if (it.kind === "saved") applySaved(savedViews[it.i]);
    else if (it.kind === "cluster") focusClusters([it.c]);
    else { reveal(it.id); const box = $(".vg-inspector"); if (!box.hidden) { st.opener = cv; box.tabIndex = -1; box.focus({ preventScroll: true }); } }   // chosen from the keyboard: focus goes into the panel and back to the graph on close (carryFocus)
  }

  // ---------------------------------------------------------------- path finder
  // Shortest chain of links between two notes (breadth-first over the link graph). Answers
  // "how is X connected to Y" -- and shows where a bridge belongs when the answer is "barely".
  function shortestPath(from, to) {
    const prev = new Map([[from, null]]), queue = [from];
    while (queue.length) {
      const v = queue.shift();
      if (v === to) break;
      for (const m of nb[v]) if (!prev.has(m)) { prev.set(m, v); queue.push(m); }
    }
    if (!prev.has(to)) return null;
    const ids = []; for (let v = to; v; v = prev.get(v)) ids.unshift(v);
    return ids;
  }
  function findPath(from, to) {
    const ids = shortestPath(from, to);
    if (!ids) { toast("No chain of links connects these notes — they sit in separate parts of the vault", "warn"); return; }
    if (st.focus) { st.focus = null; st.focusDist = null; $(".vg-focusbar:not(.vg-pathbar)").hidden = true; if (!neural()) cam.cx = cam.cy = cam.cz = 0; }
    ids.forEach(id => { const n = byId[id]; st.hidden.delete(id); st.hiddenClusters.delete(n.cluster);
      if (n.isolated) { st.isolated = true; $(".vg-isolated").checked = true; }
      if (leafOf[id]) { st.leaves = false; $(".vg-leaves").checked = false; } });
    st.path = { ids, set: new Set(ids) };
    select(null); rebuild(false);
    const bar = $(".vg-pathbar"); bar.hidden = false;
    bar.innerHTML = `${icon("link", 14)}<span class="vg-path-steps">${ids.map((id, i) =>
      `<button class="vg-path-step" data-id="${esc(id)}" style="--c:${colorOf(byId[id].cluster)}">${esc(byId[id].name)}</button>${i < ids.length - 1 ? '<span class="vg-muted">→</span>' : ""}`).join("")}</span>
      <span class="vg-muted">${plural(ids.length - 1, "step")}</span><button class="vg-btn vg-btn-sm vg-pexit">Clear <kbd>Esc</kbd></button>`;
    bar.querySelectorAll(".vg-path-step").forEach(b => b.onclick = () => { const id = b.dataset.id; clearPath(); reveal(id); });
    bar.querySelector(".vg-pexit").onclick = clearPath;
    setTimeout(() => fit(n => st.path && st.path.set.has(n.id), 500), 300);
    renderStatus();
  }
  function clearPath() { st.path = null; $(".vg-pathbar").hidden = true; renderStatus(); dirty = true; kick(); }
  $(".vg-pq").oninput = e => { renderPalette(e.target.value); palAll(); };
  $(".vg-pal-x").onclick = closePalette;
  $(".vg-pal-all").onclick = () => choosePal(palIdx, true);
  $(".vg-pq").onkeydown = e => {
    if (e.key === "ArrowDown") { movePal(palIdx + 1); e.preventDefault(); }
    else if (e.key === "ArrowUp") { movePal(palIdx - 1); e.preventDefault(); }
    else if (e.key === "Enter") { choosePal(palIdx, e.shiftKey); e.preventDefault(); }
  };
  $(".vg-palette").onclick = e => { if (e.target.classList.contains("vg-palette")) closePalette(); };
  $(".vg-searchbtn").onclick = () => openPalette();

  // ---------------------------------------------------------------- presets
  const PRESETS = {
    explore: { name: "Explore", hint: "Topics, most connecting notes and gaps", apply: () => ({ sizeBy: "bc", colorBy: "cluster", gaps: true, overlays: [] }) },
    attention: { name: "Attention map", hint: "Large and grey: most connecting, but not mentioned lately",
      apply: () => ({ sizeBy: "bc", colorBy: "recent", gaps: false, overlays: [] }) },
    recent: { name: "Recent work", hint: `What your daily notes talked about in the last ${DATA.recent_days} days`, apply: () => ({ sizeBy: "recent", colorBy: "recent", gaps: false, overlays: [] }) },
    gaps: { name: "Gaps", hint: "Highlights the notes that have suggested links", apply: () => ({ sizeBy: "bc", colorBy: "cluster", gaps: true, overlays: [], highlight: "gaps" }) },
    health: { name: "Link health", hint: "Notes nothing links to, dead ends and broken links", apply: () => ({ sizeBy: "bc", colorBy: "cluster", gaps: false, overlays: ["orphans", "deadends", "broken"] }) },
    writing: { name: "Writing list", hint: "Notes to write, stubs and open tasks", apply: () => ({ sizeBy: "bc", colorBy: "cluster", gaps: false, overlays: ["stubs"], layers: { wanted: true, tasks: true } }) },
  };
  // styles restyle the graph's notes (2D and 3D); on a map or a lens, picking one opens 2D so it shows
  const stylesNeed2d = () => !!lensKey || (VIEWS[st.view] || {}).kind === "map";
  function applyPreset(key) {
    if (stylesNeed2d()) openView("2d");
    const p = PRESETS[key], v = p.apply();
    st.preset = key; st.sizeBy = v.sizeBy; st.colorBy = v.colorBy; st.gaps = v.gaps; st.overlays = new Set(v.overlays);
    $(".vg-size").value = st.sizeBy; $(".vg-color").value = st.colorBy; $(".vg-gaps").checked = st.gaps;
    if (v.layers) Object.entries(v.layers).forEach(([k, on]) => setLayer(k, on, true));
    renderOverlays(); overlayList(); clearMulti(); select(null);
    if (v.highlight === "gaps") {
      const ids = new Set(); links.forEach(l => { if (VGRules.isSuggestion(l)) { ids.add(l.s.id); ids.add(l.t.id); } });
      setHighlight(ids, `${ids.size} notes with suggestions`);
    } else clearHighlight();
    rebuild(true); persistSoon(); toast(`${p.name} — ${p.hint}`);
  }
  // ---------------------------------------------------------------- the Views picker: graphs, maps, lenses and styles in one place
  // One button, one panel (a popover under the button on wide panes, a bottom sheet on phones): tabs, big tiles, a filter
  // Everything you open is a view, grouped by what you want to know, and every one is defined once in VIEWS (20-maps.js). A view draws
  // on the canvas or opens a report beside it; that's how it's built, not something to choose between. openView is the one way to open one.
  const openView = k => { const old = /^lens:/.test(k) && k.slice(5); if (old && LENS_MOVED[old]) return openLens(old); const v = VIEWS[k]; if (!v) return; if (v.kind === "lens") openLens(v.lens); else { if (lensKey) closeLens(); setView(k); } };
  // Display = style presets + node size/colour,
  // layers, saved views; Health = the overlays
  const PICK_TABS = [["style", "Display"], ["health", "Health"], ["shown", "Shown notes"]];   // the views themselves are the View select in the toolbar
  const PANEL_TABS = new Set(["style", "health", "shown"]);
  // the one A–Z rule for every menu, picker tab and group: by name, numbers in order, capitals ignored
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  const PICK_TOOLS =[["vg-lassobtn", "lasso", "Lasso"], ["vg-savebtn", "star", "Save view"], ["vg-timebtn", "clock", "Time-lapse"],
    ["randomize", "sparkles", "Randomize layout"], ["resetlayout", "refresh", "Reset layout"]];
  // the tools, wherever they're offered (the Tools menu, the phone's picker sheet): which apply now, and one way to run one
  // styles, size and colour, health overlays and lasso act on the graph's own drawing: maps and reports leave them out
  const onGraph = () => !stylesNeed2d();
  const toolApplies = c => c === "randomize" ? canRandomize() : c === "resetlayout" ? canReset() : c === "vg-lassobtn" ? onGraph() : c === "vg-timebtn" ? !lensKey : true;
  const tools = () => PICK_TOOLS.filter(([c]) => toolApplies(c)).sort((a, b) => byName({ name: a[2] }, { name: b[2] }));   // A–Z, like the views
  const runTool = c => ({ randomize: randomizeLayout, resetlayout: resetLayout }[c] || (() => $("." + c).click()))();
  const toolOn = c => { const b = c.startsWith("vg-") && $("." + c); return !!b && b.getAttribute("aria-pressed") === "true"; };
  // The toolbar's select boxes: View, Display and Tools, built from the same lists the picker used (pickItems, PRESETS, tools).
  const opt = (v, label, extra = "") => `<option value="${esc(v)}"${extra}>${esc(label)}</option>`;
  function syncSelects() {
    const vs = $(".vg-viewsel"), ds = $(".vg-displaysel"), ts = $(".vg-toolsel"); if (!vs) return;
    markPaired();
    const items = pickItems().filter(i => i.tab === "views"), cur = items.find(i => i.on);
    vs.innerHTML = (cur ? "" : opt("", "View", " hidden disabled")) + viewGroups(items).map(([name, xs]) => `<optgroup label="${esc(name)}">${xs.map(i => opt(i.k, sheetMode() && i.short ? i.short : i.name)).join("")}</optgroup>`).join("");
    vs.value = cur ? cur.k : "";
    vs.title = cur ? `View: ${cur.name} (M)` : "View (M)";   // the full name on hover, also where the box shows the short one
    const styles = !onGraph() ? "" : `<optgroup label="Styles">${Object.entries(PRESETS).sort((a, b) => byName(a[1], b[1])).map(([k, p]) => opt("preset:" + k, (st.preset === k ? "✓ " : "") + p.name)).join("")}</optgroup>`;
    const displayOpts = styles + `<optgroup label="Theme">${VGShared.PALETTES.map(([k, name]) => opt("palette:" + k, (VGShared.paletteIs(palette, k) ? "✓ " : "") + name)).join("")}</optgroup><optgroup label="Settings">${onGraph() ? opt("panel:style", "Size, colour and layers…") + opt("panel:health", "Health overlays…") : ""}${opt("panel:shown", $(".vg-shown-n").hidden ? "Shown notes…" : `Shown notes (${$(".vg-shown-n").textContent} hidden)…`)}</optgroup>`;
    ds.innerHTML = opt("", "Display", " hidden disabled") + displayOpts;
    ds.value = "";
    const hs = VGActions.history.state(), h = (v, name, on) => opt(v, name, on ? "" : " disabled");
    ts.innerHTML = opt("", sheetMode() ? "⋯" : "Tools", " hidden disabled") + `<optgroup label="History">${h("hprev", "Previous", hs.canPrevious)}${h("hundo", "Undo", hs.canUndo)}${h("hredo", "Redo", hs.canRedo)}</optgroup><optgroup label="Tools">${tools().map(([c, ic, name]) => opt(c, (toolOn(c) ? "✓ " : "") + name)).join("")}</optgroup>` + (sheetMode() ? displayOpts : "");   // on a phone the Display select is folded into this one
    ts.value = "";
  }
  $(".vg-viewsel").onchange = e => { const it = pickItems().find(i => i.tab === "views" && i.k === e.target.value); if (it) it.run(); syncSelects(); };
  const chooseDisplay = v => { const [kind, k] = v.split(":"); if (kind === "palette") { if (!VGShared.paletteIs(palette, k) || (k === "custom" && !VGShared.customOf(palette))) { { const next = VGShared.paletteChoice(palette, k); palette = VGShared.applyPalette(root, next, editsFor(next)); } if (opts.onPalette) opts.onPalette(palette); } } else if (kind === "preset") applyPreset(k); else if (kind === "panel") openPicker(k); };
  $(".vg-displaysel").onchange = e => { const v = e.target.value; e.target.value = ""; chooseDisplay(v); syncSelects(); };
  $(".vg-toolsel").onchange = e => { const v = e.target.value; e.target.value = ""; if (v === "hprev" || v === "hundo" || v === "hredo") { const b = document.createElement("button"); b.setAttribute("data-" + v, ""); VGActions.history.press(b, showDecided); } else if (/^(preset|panel):/.test(v)) chooseDisplay(v); else if (v) runTool(v); syncSelects(); };
  const sheetMode = () => MOBILE || root.clientWidth < 760;
  // the Tools select holds Display below 760px (the Display select is hidden there), so it is rebuilt when the width crosses that line
  { let was = sheetMode(); watch("ResizeObserver", () => { const now = sheetMode(); if (now !== was) { was = now; syncSelects(); } }, root); }
  let pickTab = null, pickOpener = null;
  // the View box keeps its list (its value, typing a name's first letter) but opens the sheet of pictures in its place
  { const vs = $(".vg-viewsel");
    vs.addEventListener("mousedown", e => { e.preventDefault(); vs.focus(); });
    vs.addEventListener("click", () => openPicker("views", vs));
    vs.addEventListener("keydown", e => { if (!["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); openPicker("views", vs); }); }
  function pickItems() {
    const out = [];
    Object.entries(VIEWS).forEach(([k, v]) => { if (v.hidden || entryOf(k) !== k || (opts.compact && (v.kind === "lens" || k === "cosmos"))) return;   // hidden: reachable by key, listed in no picker
      out.push({ tab: "views", k, ic: v.icon, name: v.name, short: v.short, hint: v.hint, field: v.field, on: v.kind === "lens" ? lensKey === v.lens : entryOf(st.view) === k && !lensKey, run: () => openView(chosenOf(k)) }); });
    Object.entries(PRESETS).forEach(([k, p]) => out.push({ tab: "style", k, ic: "sparkles", name: p.name, hint: p.hint, on: st.preset === k, run: () => applyPreset(k) }));
    out.sort(byName);   // A–Z within every tab
    return out;
  }
  // The views in groups by what you want to know (VIEW_MENUS; a view with no menu lands in "More"); Recent first when there's history
  function viewGroups(xs) {
    const by = new Map(xs.map(i => [i.k, i])), used = new Set(), out = [];
    const take = (name, keys) => { const g = keys.map(k => by.get(k)).filter(Boolean); g.forEach(i => used.add(i.k)); if (g.length) out.push([name, g]); };
    const recent = (st.recent || []).filter(k => k !== entryOf(st.view) && by.has(k)).slice(0, 3);
    if (recent.length) out.push(["Recent", recent.map(k => by.get(k))]);
    VIEW_MENUS.forEach(([id, name]) => take(name, xs.filter(i => (VIEWS[i.k] || {}).menu === id).sort(byName).map(i => i.k)));   // A–Z inside every group
    take("More", xs.filter(i => !used.has(i.k)).map(i => i.k));
    return out;
  }
  function renderPicker() {
    const viewing = pickTab === "views";   // the View box's sheet of pictures; otherwise the display settings and their tabs
    const items = pickItems().filter(i => viewing ? i.tab === "views" : PANEL_TABS.has(i.tab)), q = "";
    const tabs = viewing ? [] : PICK_TABS.filter(([t]) => PANEL_TABS.has(t) || items.some(i => i.tab === t));
    if (!viewing && !tabs.some(([t]) => t === pickTab)) pickTab = tabs[0][0];
    $(".vg-picker-tabs").hidden = viewing;
    $(".vg-picker-tabs").innerHTML = tabs.map(([t, name]) => { const n = items.filter(i => i.tab === t).length;
      return `<button role="tab" class="vg-picker-tab" data-tab="${t}" aria-selected="${!q && t === pickTab}">${name}${n && !PANEL_TABS.has(t) ? `<span class="vg-count">${n}</span>` : ""}</button>`; }).join("");
    const tile = i => VGParts.item({ cls: "vg-tile", attrs: `data-tab="${i.tab}" data-k="${esc(i.k)}" aria-pressed="${i.on}"`, lead: i.tab === "views" && VIEW_THUMBS[i.k] ? `<img class="vg-tile-pic" src="${VIEW_THUMBS[i.k]}" alt="">` : `<span class="vg-tile-ic">${icon(i.ic, 18)}</span>`, title: `<b>${esc(i.name)}</b>`, tag: i.field, sub: esc(i.hint) });
    const hit = i => (i.name + " " + i.hint + " " + (i.field || "")).toLowerCase().includes(q);
    $$(".vg-ppanel").forEach(x => x.hidden = !!q || x.dataset.ppanel !== pickTab);
    $(".vg-picker-tiles").innerHTML = q
      ? tabs.map(([t, name]) => { const xs = items.filter(i => i.tab === t && hit(i)); return xs.length ? `${VGParts.heading(name)}<div class="vg-tiles">${xs.map(tile).join("")}</div>` : ""; }).join("") || emptyNext(`No view matches “${esc(q)}”.`, "search:" + q)
      : pickTab === "views" ? viewGroups(items.filter(i => i.tab === "views")).map(([name, xs]) => `${VGParts.heading(name)}<div class="vg-tiles">${xs.map(tile).join("")}</div>`).join("")
      : items.some(i => i.tab === pickTab) ? `${pickTab === "style" ? VGParts.heading("Styles") : ""}<div class="vg-tiles">${items.filter(i => i.tab === pickTab).map(tile).join("")}</div>` : "";
    $$(".vg-picker-tab").forEach(b => b.onclick = () => { pickTab = b.dataset.tab; $(".vg-picker-q").value = ""; renderPicker(); });
    wireNext($(".vg-picker-tiles"));
    $$(".vg-picker-body .vg-tile").forEach(b => b.onclick = () => { const it = items.find(i => i.tab === b.dataset.tab && i.k === b.dataset.k); pickTab = it.tab; closeMenu(); it.run(); });
  }
  function openPicker(tab, from) {
    const p = $(".vg-picker"), b = from || $(".vg-displaysel");
    pickTab = tab === "views" || PANEL_TABS.has(tab) ? tab : "style";
    pickOpener = b;
    p.classList.toggle("vg-picker-views", pickTab === "views");
    p.setAttribute("aria-label", pickTab === "views" ? "Choose a view" : "Display settings");
    $(".vg-picker-q").value = ""; renderPicker();
    root.classList.toggle("vg-pick-sheet", sheetMode());
    p.hidden = false; $(".vg-picker-scrim").hidden = false; 
    if (sheetMode()) { p.style.left = ""; p.style.top = ""; }
    else { const r = b.getBoundingClientRect(), op = (p.offsetParent || root).getBoundingClientRect();   // under the button, kept inside the pane
      p.style.left = Math.max(8, Math.min(r.left - op.left, op.width - p.offsetWidth - 8)) + "px"; p.style.top = (r.bottom - op.top + 6) + "px"; }
    const f = p.querySelector('.vg-tile[aria-pressed="true"]') || p.querySelector(".vg-picker-tab[aria-selected=\"true\"]") || p.querySelector(".vg-tile"); if (f) f.focus({ preventScroll: true });
  }
  // the next step, the same one HQ and the status bar name; it leads to HQ, where it's marked
  const syncNextBtn = () => { const b = $(".vg-nextbtn"); if (!b || !opts.goNextStep || !DATA.hq) return; const n = VGRules.hqNextOf(todayData(), { review, hidden: cos.hidden, today: today() }); const v = VGRules.nextView(n); b.querySelector("b").textContent = v.label; b.setAttribute("aria-label", v.text); b.hidden = false; b.onclick = () => opts.goNextStep(); };
  // Undo and Redo in the toolbar: the one history (VGActions.history) every surface reads
  // Previous: the note the decision was made on, selected in the graph
  function showDecided(at) { if (at.path && byId[at.path]) select(at.path); }
  const syncHistory = () => { const h = $(".vg-toolhist"); if (selectsReady && !destroyed) syncSelects(); if (h && !destroyed) h.innerHTML = VGParts.historyButtons(VGActions.history.state(), icon, "vg-ibtn"); };
  let selectsReady = false;   // set after the first build, so history changes before it do not draw the selects early
  const unHistory = VGActions.history.subscribe(syncHistory);
  root.addEventListener("click", e => { const b = e.target.closest && e.target.closest(".vg-toolhist .vg-historybtn"); if (b) VGActions.history.press(b, showDecided); });
  syncHistory();
  function syncMapsBtn(view) {   // the Views button shows where you are
    syncNextBtn();
    syncDim();
    syncSelects();
  }
  function closeMenu() {
    const p = $(".vg-picker"); if (!p || p.hidden) return;
    const inside = p.contains(document.activeElement);
    p.hidden = true; $(".vg-picker-scrim").hidden = true;
    if (inside && pickOpener) pickOpener.focus({ preventScroll: true });
  }
  $(".vg-picker-x").onclick = () => closeMenu();
  $(".vg-picker-scrim").onclick = () => closeMenu();
  $(".vg-picker-q").oninput = () => renderPicker();
  $(".vg-picker").onkeydown = e => {   // arrows walk the tiles; Enter in the filter takes the first match
    const tiles = [...$$(".vg-picker-body .vg-tile")], i = tiles.indexOf(document.activeElement);
    if (e.key === "Enter" && e.target.classList.contains("vg-picker-q") && tiles[0]) { e.preventDefault(); tiles[0].click(); return; }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (e.target.classList.contains("vg-picker-tab") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {   // along the tabs, which redraw when one opens
      const tabs = [...$$(".vg-picker-tab")], to = tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length].dataset.tab;
      pickTab = to; $(".vg-picker-q").value = ""; renderPicker(); $(`.vg-picker-tab[data-tab="${to}"]`).focus(); e.preventDefault(); e.stopPropagation(); return; }
    if (step && i >= 0) { tiles[(i + step + tiles.length) % tiles.length].focus(); e.preventDefault(); e.stopPropagation(); }
  };
  $(".vg-picker").addEventListener("click", e => e.stopPropagation());   // tabs re-render under the click: it must not read as "outside"
  root.addEventListener("click", e => { if (!e.target.closest(".vg-sels, .vg-shownbtn, .vg-picker")) closeMenu(); });

  // ---------------------------------------------------------------- views + controls
  // a view explains itself the first time on this device; after that its legend is enough
  // run this once the notes have got where they're going. A plain timer can't know: the morph moves with the frames, which slow right down when the window isn't focused, and framing a half-finished move leaves the view framed wrong for good.
  const afterMorph = (fn, ms) => { const go = () => { if (destroyed) return; if (morph) { setTimeout(go, 60); return; } fn(); }; setTimeout(go, ms); };
  function setView(view) {
    view = nowView(view);
    if (!canvasView(view)) view = "2d";   // a link or setting may name a view since removed
    if (view === st.view) return;
    const was = st.view; inUse();
    releaseKeys();   // a key held in the view being left would keep moving it
    if (!canTime(view)) stopTime();
    const entry = entryOf(view);
    if (pairOf(view)) st.angles[entry] = view === entry ? "flat" : "3d";
    st.recent = [entry, ...(st.recent || []).filter(v => v !== entry)].slice(0, 4);   // the picker's Recent row
    if (!opts.compact) { cos.viewOpens = cos.viewOpens || {}; cos.viewOpens[view] = (cos.viewOpens[view] || 0) + 1; persistSoon(); }   // which views get used (tells which to retire)
    cam.turn = 0;   // only 2D turns (fit decides); every other view draws upright
    if (was !== "neural" && was !== "cosmos") keepLayout();   // remember the force layout we're leaving
    if (was === "2d") geoCache = new Map(nodes.map(n => [n.id, [n.x, n.y]]));   // the map views keep this geography
    st.view = view;
    if (was === "cosmos") nodes.forEach(n => { n.orb = null; });   // a note left in orbit is skipped by the graph's forces
    syncMapsBtn(view); syncLayoutBtns(); syncDim();
    root.classList.toggle("is-neural", view === "neural");
    root.classList.toggle("is-cosmos", view === "cosmos");
    if (view !== "cosmos" && st.paused) setPaused(false);
    if (view !== "cosmos") { stopPlacing(); if (st.body) { st.body = null; $(".vg-inspector").hidden = true; root.classList.remove("has-inspector"); } }
    root.classList.toggle("is-map", !!SCENES[view]); root.dataset.map = SCENES[view] ? view : "";
    if (SCENES[view]) {
      const turn = enterSpace(view);   // flat and face-on, unless the scene is in real space
      applyMapLayout(true);
      animateTo({ cx: 0, cy: 0, cz: 0, ...turn }, 600);
      fitted = false; afterMorph(() => { fitted = true; fit(mapFitPred(), 700); }, 1000);
    } else if (view === "neural") {
      if (was === "2d") nodes.forEach(n => { n.z = n.z0 * 0.6; });
      brainLayout(true);
      animateTo({ k: Math.min(cam.k, 1), tx: 0, ty: 0, cx: 0, cy: 0, cz: 0, pitch: st.angles.neural === "flat" ? 0 : -0.25, yaw: 0 }, 1400);
      layNeural(); syncDim();   // the toggle was set before this, from whatever view came before
      fitted = false; afterMorph(() => { fitted = true; fit(n => !special(n), 900); }, 1500);
    } else {
      st.three = view === "3d"; cv.style.cursor = st.three ? "grab" : "default";
      const L = layouts[mode()], known = Object.keys(L).length > nodes.length * 0.3;
      if (was === "neural" || SCENES[was] || (was === "cosmos" && view !== "cosmos")) {   // morph back to the remembered map
        if (st.three) deepenSaved();
        const spot = n => L[n.id] || [...nb[n.id]].map(id => L[id]).find(Boolean) || (n.ghost && n.from.map(id => L[id]).find(Boolean)) || (n.person && links.filter(l => l.kind === "person" && l.s === n).map(l => L[l.t.id]).find(Boolean));
        morphTo(n => { const q = spot(n), j = L[n.id] ? 0 : (hash(n.id) % 41) - 20; return q ? [q[0] + j, q[1] + j * 0.7, st.three ? (q[2] ?? n.z0 * 0.6) : 0] : [n.x * 0.5, n.y * 0.5, st.three ? n.z : 0]; }, 1200);
        animateTo({ cx: 0, cy: 0, cz: 0 }, 900);
        fitted = false; afterMorph(() => { if (st.three) deepenNotes(); fitted = true; fit(null, 700); alpha = settleFrom(known ? (active.some(n => !L[n.id]) ? 0.3 : 0.04) : 0.6); }, 1250);
      } else {
        const ok = applyLayout();
        if (!ok) nodes.forEach(n => { n.z = st.three ? n.z0 * 0.6 : 0; n.vz = 0; });
        if (!ok && st.three) deepenNotes();
        alpha = settleFrom(Math.max(alpha, ok ? 0.05 : 0.6)); fitted = false;
      }
      if (view === "3d" && was === "2d") toast("3D — drag to orbit, Shift-drag to pan");
      if (view === "cosmos") {
        if (!cos.bodies.length) seedCosmos();
        cosmosCapture(); updateToday(); alpha = 0.7; cam.cx = cam.cy = cam.cz = 0;
        animateTo({ ...enterSpace(view), d: 0, cx: 0, cy: 0, cz: 0 }, 900); syncDim();
        fitted = false; afterMorph(() => { fitted = true; fit(n => !n.ghost && !n.isolated, 900); }, 1600);
        toast("Notes circle the star they link to. Add a star from the bar below to gather its notes");
      }
    }
    rebuild(false); renderLegend(); persistSoon(); renderToday();
    if (triage && view !== "clock") stopTriage();
    if (opts.onViewChange) opts.onViewChange(view);
  }
  function setLayer(k, on, silent) {
    st.layers[k] = on; const cb = $(`.vg-l-${k}`); if (cb) cb.checked = on;
    if (!silent) { rebuild(true); persistSoon(); }
  }
  ["wanted", "people", "tasks", "mocs"].forEach(k => { $(`.vg-l-${k}`).onchange = e => setLayer(k, e.target.checked); });
  // "Shown notes": every view reads the same filter, so a change redraws whichever one is open
  function showShown() {
    const box = $(".vg-filter"), real = nodes.filter(n => !n.ghost), hidden = real.filter(n => !passes(n)).length;
    if (box.value !== st.filter.q) box.value = st.filter.q;
    const kept = VGRules.noteCounts(real.filter(passes)).notes;   // notes counted as the status line counts them; hidden is everything left out, as the ⋯ menu says it
    $(".vg-shown-count").textContent = `${plural(kept, "note")} shown${hidden ? `, ${hidden} hidden` : ""}`;
    $(".vg-shown-all").hidden = !hidden && !st.filter.q;
    $$(".vg-leave").forEach(c => c.checked = leftOut(c.dataset.is).test(st.filter.q));
    // the button says so while something is left out, wherever you are (on a phone, the ⋯ menu that holds it)
    root.classList.toggle("vg-filtering", !!hidden);
    const n = $(".vg-shown-n"); if (n) n.hidden = !hidden; n.textContent = hidden;
    $(".vg-shownbtn").setAttribute("aria-label", hidden ? `Shown notes, ${hidden} hidden` : "Shown notes");
    syncSelects();
  }
  // a "leave out" tick is the word -is:<kind> in the box, so there is one filter and one place it is saved
  const leftOut = kind => new RegExp(`(^|\\s)-is:${kind}(?=\\s|$)`, "i");
  function setFilter(next) {
    st.filter = { ...st.filter, ...next }; readFilter(); showShown();
    if (st.selected && byId[st.selected] && !passes(byId[st.selected])) select(null);
    renderInsights(); renderOverlays(); overlayList(); rebuild(true); renderToday(); persistSoon();
  }
  readFilter();
  $(".vg-shownbtn").onclick = () => openPicker("shown", $(".vg-shownbtn"));
  $(".vg-filter").oninput = e => setFilter({ q: e.target.value });
  $$(".vg-leave").forEach(c => c.onchange = () => setFilter({ q: (c.checked ? `${st.filter.q} -is:${c.dataset.is}` : st.filter.q.replace(leftOut(c.dataset.is), " ")).replace(/\s+/g, " ").trim() }));
  $(".vg-shown-all").onclick = () => { st.hiddenClusters.clear(); setFilter({ q: "", out: [] }); renderClusters(); };
  $(".vg-l-attention").onchange = e => { st.layers.attention = e.target.checked; renderLegend(); dirty = true; kick(); persistSoon(); };   // only drawn over the view: nothing to rebuild
  $(".vg-zoomin").onclick = () => zoomBy(1.3);
  $(".vg-zoomout").onclick = () => zoomBy(1 / 1.3);
  $(".vg-fit").onclick = () => fitView();
  $(".vg-gaps").onchange = e => { st.gaps = e.target.checked; rebuild(false); };
  $(".vg-isolated").onchange = e => { st.isolated = e.target.checked; rebuild(true); };
  $(".vg-cohesion").onchange = e => { st.cohesion = e.target.checked; rebuild(true); };
  $(".vg-leaves").onchange = e => { st.leaves = e.target.checked; rebuild(true); };
  $(".vg-size").onchange = e => { st.sizeBy = e.target.value; rebuild(false); };
  $(".vg-color").onchange = e => { st.colorBy = e.target.value; rebuild(false); };
  $(".vg-hide").oninput = e => {
    const k = +e.target.value; $(".vg-hideN").textContent = k;
    st.hidden = new Set(ranked.slice(0, k));
    if (!k && layoutClean() && !neural() && applyLayout()) { rebuild(false); alpha = 0.05; } else rebuild(true);   // back to the familiar map
    hideStats();
  };
  // Randomize / Reset layout (sidebar and the Views menu's tools): one pair of actions for every view
  // Randomize is offered where the plugin places the notes. A game, a view the library draws whole (lib) and a lifted view whose
  // scene sets its own places (deep.ownPlaces) have nothing for it to move.
  const canRandomize = () => { const d = SCENES[st.view], deep = deepOf(); return !(d && (d.game || d.lib)) && !(deep && deep.ownPlaces); };
  const canReset = () => (canRandomize() && !!layoutSeeds[st.view]) || ((st.view === "2d" || st.view === "3d") && !!layoutBackup[mode()]);
  function syncLayoutBtns() {
    $$(".vg-randlayout").forEach(b => b.hidden = !canRandomize());
    $$(".vg-resetlayout").forEach(b => b.hidden = !canReset());
  }
  function randomizeLayout() {
    if (!canRandomize()) return;
    const v = st.view;
    if (isCosmos()) {
      if (!cos.bodies.length) { toast("Nothing to randomize: add a star from the bar below"); return; }
      layoutSeeds[v] = 1 + Math.floor(Math.random() * 1e9); randomizeSky();
    } else if (v === "2d" || v === "3d") {
      if (!layoutBackup[mode()]) layoutBackup[mode()] = Object.fromEntries(nodes.map(n => [n.id, st.three ? [r1(n.x), r1(n.y), r1(n.z)] : [r1(n.x), r1(n.y)]]));
      layoutSeeds[v] = 1 + Math.floor(Math.random() * 1e9);
      layouts[mode()] = {};
      nodes.forEach(n => { const h = seededHash(n.id); n.x = (h % 400) - 200; n.y = ((h >>> 9) % 400) - 200; n.z = st.three ? n.z0 * 0.6 : 0; n.vx = n.vy = n.vz = 0; });
      if (st.three) deepenNotes();
      alpha = settleFrom(1); fitted = false; rebuild(false);
    } else {
      // map views place notes by topic order: a seed that gives the same order would change nothing, so roll again
      const order = () => topicOrder().map(c => c.id).join(","), was = order();
      for (let i = 0; i < 24; i++) { layoutSeeds[v] = 1 + Math.floor(Math.random() * 1e9); if (DATA.clusters.length < 2 || order() !== was) break; }
      if (neural()) brainLayout(true); else applyMapLayout(true);
    }
    syncLayoutBtns(); persistSoon(); toast("Layout randomized");
  }
  function resetLayout() {
    if (!canReset()) return;
    const v = st.view;
    delete layoutSeeds[v];
    if (isCosmos()) resetSky();
    else if (v === "2d" || v === "3d") {
      const back = layoutBackup[mode()]; delete layoutBackup[mode()];
      layouts[mode()] = back || {};
      if (back && applyLayout()) { rebuild(false); alpha = 0.05; } else { alpha = 1; rebuild(false); }
      fitted = false;
    } else if (neural()) brainLayout(true);
    else applyMapLayout(true);
    syncLayoutBtns(); persistSoon(); toast("Layout reset");
  }
  $$(".vg-randlayout").forEach(b => b.onclick = randomizeLayout);
  $$(".vg-resetlayout").forEach(b => b.onclick = resetLayout);
  $(".vg-toggle").onclick = () => {
    if (drawerMode()) root.classList.toggle("vg-side-open");
    else { root.classList.toggle("vg-side-hidden"); persistSoon(); }
  };
  $(".vg-side").addEventListener("change", persistSoon);
  $$(".vg-depthseg .vg-segbtn").forEach(b => b.onclick = () => {
    $$(".vg-depthseg .vg-segbtn").forEach(x => x.setAttribute("aria-pressed", x === b));
    if (st.focus) enterFocus(st.focus, +b.dataset.depth, true);
  });

  // ---------------------------------------------------------------- remembered view + layout
  // opts.store = { load() -> saved | null, save(saved) }. Positions are kept per mode (2D/3D) and only
  // from the unfiltered graph, so focus mode or hidden hubs never overwrite the familiar map.
  const layouts = { "2d": {}, "3d": {} };
  const mode = () => (st.three ? "3d" : "2d");
  const layoutClean = () => !isCosmos() && !mapView() && !st.focusDist && !st.hidden.size && !st.leaves && !st.isolated && !st.hiddenClusters.size && !neural() && !morph;
  const r1 = v => Math.round(v * 10) / 10;
  function keepLayout() {
    if (!layoutClean()) return;
    const L = layouts[mode()];
    active.forEach(n => L[n.id] = st.three ? [r1(n.x), r1(n.y), r1(n.z)] : [r1(n.x), r1(n.y)]);
  }
  // A 3D layout has depth. One that came off the flat map (saved while still a slab, no 3D positions yet, a pane that
  // opens straight into 3D) is a thin column once turned, and the springs can't pull it open: with every note at one
  // depth nothing pushes along it. Each such layout gets depth here, by topic so topics come apart as you turn.
  const DEPTH = { flat: 0.45, fill: 1, least: 12 };   // flat: depth under this share of the narrower side · fill: what it's given · least: notes needed to judge
  const middle = vs => { const o = vs.sort((p, q) => p - q); return o.length ? o[Math.floor((o.length - 1) * 0.95)] - o[Math.floor((o.length - 1) * 0.05)] : 0; };
  let depthAdded = false;   // set when a layout was just given depth: it needs room to settle
  function deepen(pairs) {   // pairs: [note, [x, y, z]]; rewrites z when the whole set is flat, and says whether it did
    if (pairs.length < DEPTH.least) return false;
    const side = Math.min(middle(pairs.map(([, p]) => p[0])), middle(pairs.map(([, p]) => p[1])));
    if (!(side > 0) || middle(pairs.map(([, p]) => p[2] || 0)) >= side * DEPTH.flat) return false;
    const raw = pairs.map(([n]) => (n.cluster >= 0 ? ((n.cluster * 0.618034) % 1) * 2 - 1 : 0) + n.z0 / 400);
    const k = side * DEPTH.fill / (middle(raw.slice()) || 1), mid = raw.reduce((s, v) => s + v, 0) / raw.length;
    pairs.forEach(([, p], i) => { p[2] = r1((raw[i] - mid) * k); });
    return depthAdded = true;
  }
  const deepenSaved = () => deepen(Object.entries(layouts["3d"]).filter(([id]) => byId[id]).map(([id, p]) => [byId[id], p]));
  function deepenNotes() {   // the notes where they are now (no saved layout to go by)
    const pairs = nodes.filter(visible).map(n => [n, [n.x, n.y, n.z]]);
    const did = deepen(pairs); if (did) pairs.forEach(([n, p]) => { n.z = p[2]; n.vz = 0; });
    return did;
  }
  const settleFrom = a => { const from = depthAdded ? Math.max(a, 0.3) : a; depthAdded = false; return from; };
  function applyLayout() {
    if (st.three) deepenSaved();
    const L = layouts[mode()]; let known = 0;
    for (const n of nodes) {
      let p = L[n.id];
      if (!p) {   // new note: start next to a neighbour that has a place
        const m = [...nb[n.id]].find(id => L[id]) || (n.ghost && n.from.find(id => L[id]));
        if (m) p = L[m].map((v, i) => i < 2 ? v + (hash(n.id) % 21) - 10 : v);
      } else known++;
      if (p) { n.x = p[0]; n.y = p[1]; n.z = st.three ? (p[2] ?? n.z0 * 0.6) : 0; n.vx = n.vy = n.vz = 0; }
    }
    return known >= nodes.filter(visible).length * 0.5;
  }
  function persistNow() {
    if (destroyed) return;   // a closed graph never writes: its successor owns the state now
    if (!opts.store || opts.compact) return;
    keepLayout();
    try {
      opts.store.save({
        v: 1, layouts, layoutSeeds, layoutBackup,
        view: { view: st.view, three: st.three, angles: st.angles, cityNight: st.cityNight, cityPlan: st.cityPlan, cityHeight: st.cityHeight, sizeBy: st.sizeBy, colorBy: st.colorBy, gaps: st.gaps, preset: st.preset, tab: st.tab,
                cohesion: st.cohesion, layers: st.layers, filter: st.filter, recent: st.recent, panel: root.classList.contains("vg-side-hidden") ? "closed" : "open", hiddenClusters: [...st.hiddenClusters] },
        saved: savedViews, review, cosmos: cos, toured: tourSeen,
      });
      if (opts.sharedStore) opts.sharedStore.save({ v: 1, saved: savedViews, review, cosmos: cos });   // synced across devices with the vault
    } catch (e) { /* storage full or unavailable: the view just won't be remembered */ }
  }
  function persistSoon() { clearTimeout(persistTimer); persistTimer = setTimeout(persistNow, 800); }
  // the stage starts clean: the side panel waits for its button (a saved choice wins, below)
  if (!opts.panelOpen && !opts.compact) root.classList.add("vg-side-hidden");
  function restoreSaved() {
    let saved = null;
    try { saved = opts.store && opts.store.load(); } catch (e) { saved = null; }
    if (!saved || saved.v !== 1) return false;
    Object.assign(layouts["2d"], (saved.layouts || {})["2d"]); Object.assign(layouts["3d"], (saved.layouts || {})["3d"]);
    layoutSeeds = saved.layoutSeeds || {}; layoutBackup = saved.layoutBackup || {};
    const v = saved.view || {};
    st.cityNight = !!v.cityNight;
    st.cityPlan = typeof v.cityPlan === "string" ? v.cityPlan : "";
    st.cityHeight = typeof v.cityHeight === "string" ? v.cityHeight : "";
    const kept = nowView(v.view); let view = kept && canvasView(kept) ? kept : v.three ? "3d" : "2d";   // a saved view since removed opens the map
    if (view !== "2d" && view !== "cosmos" && !SCENES[view]) { st.three = true; cv.style.cursor = "grab"; }
    if (v.angles && typeof v.angles === "object") st.angles = { ...v.angles };
    const deeper = (VIEWS[view] || {}).inDepth;
    if (deeper && ["3d", "tilt3d"].includes(st.angles[view])) view = deeper;   // saved flat with depth last chosen
    if (v.sizeBy && $(`.vg-size option[value="${v.sizeBy}"]:not([disabled])`)) { st.sizeBy = v.sizeBy; $(".vg-size").value = v.sizeBy; }
    if (v.colorBy && $(`.vg-color option[value="${v.colorBy}"]:not([disabled])`)) { st.colorBy = v.colorBy; $(".vg-color").value = v.colorBy; }
    if (v.gaps === false) { st.gaps = false; $(".vg-gaps").checked = false; }
    if (v.cohesion === false) { st.cohesion = false; $(".vg-cohesion").checked = false; }
    if (Array.isArray(v.recent)) st.recent = v.recent;
    if (v.layers) Object.entries(v.layers).forEach(([k, on]) => k in st.layers && setLayer(k, !!on, true));
    if (v.preset && PRESETS[v.preset]) { st.preset = v.preset; }
    if (v.panel) root.classList.toggle("vg-side-hidden", v.panel === "closed");
    (v.hiddenClusters || []).forEach(c => clusterById[c] && st.hiddenClusters.add(c));
    if (v.filter) st.filter = { q: String(v.filter.q || ""), out: (v.filter.out || []).filter(id => byId[id]) };
    readFilter(); showShown();
    if (v.tab === "insights" || v.tab === "clusters") setTab(v.tab);
    if (Array.isArray(saved.saved)) savedViews = saved.saved;
    tourSeen = !!saved.toured;
    if (saved.review && saved.review.skipped) review = saved.review;
    if (saved.cosmos && Array.isArray(saved.cosmos.bodies)) { cos = { ...cos, ...saved.cosmos, auto: { ...cos.auto, ...(saved.cosmos.auto || {}) } };
      $$(".vg-autobtn").forEach(b => b.setAttribute("aria-pressed", cos.auto[b.dataset.auto] !== false)); }
    const ok = applyLayout();
    st.view = view;
    if (SCENES[view] || isSpace(view)) Object.assign(cam, enterSpace(view));   // after the layout: Cosmos keeps a flat one, in 3D too
    syncMapsBtn(view); syncLayoutBtns();
    if (view === "neural") { root.classList.add("is-neural"); }
    if (view === "cosmos") root.classList.add("is-cosmos");
    // the same markers setView sets: map-only controls (time bar, floors, legend) key off them
    root.classList.toggle("is-map", !!SCENES[view]); root.dataset.map = SCENES[view] ? view : "";
    return ok;
  }

  // ---------------------------------------------------------------- start
  renderInsights(); renderOverlays();
  // Small panes (local graph, embeds) don't keep a layout of their own: they borrow the main
  // graph's saved one, so opening them skips the ~0.2 s physics pre-settle that made them stutter.
  const seeded = () => { try { const s = opts.layoutSeed && opts.layoutSeed(); if (!s) return false; Object.assign(layouts["2d"], s["2d"] || {}); Object.assign(layouts["3d"], s["3d"] || {}); return applyLayout(); } catch (e) { return false; } };
  // Panes that don't save their own state can still open straight into a view (no 2D layout first, then a switch)
  const iv = !opts.store && opts.initialView && nowView(opts.initialView);
  if (iv === "neural") { st.view = "neural"; st.three = true; root.classList.add("is-neural"); }
  else if (iv && SCENES[iv]) { st.view = iv; Object.assign(cam, enterSpace(iv)); root.classList.add("is-map"); root.dataset.map = iv; }
  else if (iv === "3d") { st.view = "3d"; st.three = true; cv.style.cursor = "grab"; }
  if (iv) syncMapsBtn(st.view); else syncSelects();
  selectsReady = true;
  const restored = opts.compact ? (neural() ? false : seeded()) : restoreSaved();
  renderClusters(""); renderSaved(); renderToday();
  rebuild(true);
  if (st.three && !restored && !mapView() && !neural() && !isCosmos()) deepenNotes();   // a new 3D layout starts with depth
  if (mapView()) alpha = 0;   // rebuild() above laid it out
  else if (neural()) { brainLayout(false); if (st.angles.neural === "flat") st.three = false; alpha = 0; }
  else if (isCosmos()) { if (!cos.bodies.length) seedCosmos(); cosmosCapture(); alpha = 0.6; }
  else if (restored) alpha = settleFrom(0.05);   // known layout: settle gently instead of re-exploding
  else for (let i = 0; i < 120 && alpha > 0.005; i++) tick();   // pre-settle so the first frame isn't a hairball
  // Today's picks take a moment to work out: do it once the graph is on screen, not during the opening zoom
  let todayTimer = 0;
  function updateTodaySoon() {
    if (opts.compact || todayTimer) return;
    const run = () => { todayTimer = 0; if (!destroyed) updateToday(); };
    todayTimer = window.requestIdleCallback ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 900);
  }
  updateTodaySoon();
  setTimeout(() => { if (!destroyed) { renderToday(); } }, 400);
  const viewAtOpen = st.view;
  let began = false;   // a click or key anywhere in the viewer (a card, a panel, search) is the person starting; the tour stays out of the way
  ["pointerdown", "keydown"].forEach(t => root.addEventListener(t, () => { began = true; }, true));
  if (!opts.compact && opts.tour !== false && opts.store && !tourSeen) setTimeout(() => { if (!destroyed && W && !began && !lastInteract && st.view === viewAtOpen && $(".vg-lens").hidden && $(".vg-palette").hidden) startTour(); }, 1800);   // not over something the person already began   // once, on first open
  if (opts.sharedStore && !opts.compact) opts.sharedStore.load().then(sh => {   // the vault copy wins: it's what other devices wrote
    if (!sh || sh.v !== 1 || destroyed) return;
    if (Array.isArray(sh.saved)) savedViews = sh.saved;
    if (sh.review && sh.review.skipped) review = sh.review;
    if (sh.cosmos && Array.isArray(sh.cosmos.bodies)) cos = { ...cos, ...sh.cosmos, auto: { ...cos.auto, ...(sh.cosmos.auto || {}) } };
    renderSaved(); if (isCosmos()) cosmosCapture(); updateTodaySoon(); dirty = true; kick();
  });

  return {
    focusNote(path) { if (byId[path]) reveal(path); },
    // camera + selection, so the plugin can redraw with fresh vault data without losing your place
    viewport() { return { cam: { k: cam.k, tx: cam.tx, ty: cam.ty, yaw: cam.yaw, pitch: cam.pitch, cx: cam.cx, cy: cam.cy, cz: cam.cz }, moved: !!cam.userMoved, selected: st.selected }; },
    restoreViewport(v) {
      if (!v) return;
      Object.assign(cam, v.cam || {});
      cam.userMoved = v.moved; fitted = true;   // don't auto-fit over the restored camera
      if (v.selected && byId[v.selected]) select(v.selected);
      dirty = true; kick();
    },
    record() { actionDone(); },   // an action taken in the sidebar
    hideGameItem,   // the sidebar's "Not for me" on a Today item
    // in-note embeds: show only some clusters (a MOC's topics), or switch view
    showClusters(ids) {
      st.hiddenClusters = new Set([-1, ...DATA.clusters.map(c => c.id).filter(c => !ids.includes(c))]);
      st.isolated = false; fitted = true; rebuild(true);
      setTimeout(() => fit(n => ids.includes(n.cluster), 300), 400);
      setTimeout(() => { if (!cam.userMoved) fit(n => ids.includes(n.cluster), 600); }, 2200);   // reframe once the layout settles
    },
    setView(v) { v = nowView(v); if (canvasView(v)) setView(v); },
    // local-graph pane: show one note's neighbourhood, following the active file
    setLocal(path, depth) {
      if (!byId[path]) { st.focus = null; st.focusDist = null; st.selected = null; rebuild(false); return false; }
      enterFocus(path, depth || +($('.vg-depthseg [aria-pressed="true"]') || { dataset: { depth: 1 } }).dataset.depth, true);
      return true;
    },
    applyLive,
    back: () => goBack(null) === 1,   // one step back (a phone's back gesture): true when it closed something
    setView, openLens,
    hasView: v => canvasView(VaultGraphViews.RETIRED[v] ? VaultGraphViews.RETIRED[v].view : v),   // a scene from a note exists once its block is in the state
    async snapshot() { return (await picture()).arrayBuffer(); },   // what is on screen as PNG (State of the vault)
    _debug: { simClock: () => physT, reheat() { alpha = 1; kick(); }, toast: (m, k) => toast(m, k), chartsSettled, topicReadouts: () => DATA.clusters.map(c => topicReadout(c.id)).filter(Boolean), select: id => select(id), rulesOf: () => DATA.nodes.map(n => ({ id: n.id, record: n.record, stale: OVERLAYS.stale.test(n), importance: importance(n) })), focusClusters: ids => focusClusters(ids), clearHighlight: () => clearHighlight(), findPath: (a, b) => findPath(a, b), gl: {
        noStars() { starsGone(); starsDead = true; draw(performance.now()); },
        stars() { if (!starry) return null; draw(performance.now()); return { ...starry.field.info(), hidden: starry.host.hidden }; },
      },
      drawNow() { if (!W) return null; const t0 = performance.now(); draw(performance.now()); dirty = false; return performance.now() - t0; },   // tests: a frame now, its ms
      ringMarks: () => ringMarks,
      lobeSpots: () => lobeSpots.map(s => s.slice()),
      ringBadges: () => ringBadges.map(b => ({ ids: b.ids, x: b.x, y: b.y, r: b.r, reasons: b.reasons })),
      nameOfNote: id => label(id),
      noteSpot: id => { const p = P.get(id); return p ? { x: p.x, y: p.y } : null; },   // tests: where a note is drawn, and which note is at a point
      noteAt: (x, y) => { const n = hit(x, y); return n ? n.id : null; },
      moving: () => alpha > 0.005 || !!tween || !!morph,   // the layout or camera hasn't come to rest: tests wait on this, not on a pause
      spotList: () => spots.map(([x, y, w, h, , title]) => ({ x, y, w, h, title })),
      attention: () => [...attentionOf()].map(([id, k]) => ({ id, k, why: reasonsOf(id), at: P.get(id) ? { x: P.get(id).x, y: P.get(id).y, r: P.get(id).r || 6 } : null })),
      lensDefs: () => LENSES, lensMoved: () => LENS_MOVED, refreshLens, viewMenus: () => VIEW_MENUS.map(m => m[0]),   // the test swaps a lens's load() to make it fail
      toast, views: () => Object.keys(VIEWS).filter(canvasView), allViews: () => Object.entries(VIEWS).map(([key, v]) => ({ key, kind: v.kind, name: v.name, menu: v.menu, hint: v.hint, icon: v.icon, field: v.field || "", scale: VGRules.viewScale(key), hidden: !!v.hidden })), openView, lenses: () => Object.keys(LENSES), clusters: () => DATA.clusters, links: () => links, screen: id => { const p = P.get(id); return p ? { x: p.x, y: p.y, r: p.r, a: p.a } : null; },
      bodySpots: () => bodySpots,
      placeBody: (type, sx, sy) => placeBody(type, sx, sy),
      openBody(type) { const b = cos.bodies.find(x => x.type === type); if (b) selectBody(b.id); return !!b; },
      library: libApi, setDim,
      saved: { snapshot: snapshotView, apply: applySaved, bodies: () => cos.bodies, screenBodies: () => cos.bodies.map(b => { const [x, y] = toScreen(b.x, b.y); return { id: b.id, x, y }; }), auto: () => cos.auto, captured: () => Object.fromEntries(cos.bodies.map(b => [b.id, (bodyCaptured.get(b.id) || []).length])) }, openLens, closeLens, lensFps, noteGraph, renewLinks: () => { linkGen++; }, dropLink: () => { const at = links.findIndex(l => l.kind === "link"), l = links[at]; links.splice(at, 1); return () => links.splice(at, 0, l); }, st, cam, active: () => active, P, alpha: () => alpha, layouts, setView, scenes: () => SCENES, drawMs: () => drawMs, picture, maps: () => mapCache, cos: () => cos, nodes, nb, replay: () => replay, visible, rules: VGRules },
    syncNext: syncNextBtn,
    destroy() { persistNow(); destroyed = true; unHistory(); starsGone(); clearTimeout(persistTimer); 
      if (RM && RM.removeEventListener) RM.removeEventListener("change", onReduced);
      win.removeEventListener("keyup", keyUp, true); win.removeEventListener("blur", releaseKeys); root.ownerDocument.removeEventListener("visibilitychange", onHidden);
      cancelAnimationFrame(raf); watchers.forEach(o => o.disconnect()); if (dprQuery) dprQuery.removeEventListener("change", dprChanged); if (io) io.disconnect(); root.innerHTML = ""; root.classList.remove("vg-root", "has-inspector", "vg-side-hidden", "vg-side-open", "is-neural", "is-compact", "is-mobile", "is-playing"); },
  };
}
