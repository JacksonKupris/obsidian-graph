  // ---------------------------------------------------------------- tabs + panels
  // the arrow keys move along a row of tabs, and open what they land on
  $(".vg-tabs").addEventListener("keydown", e => {
    const tabs = $$(".vg-tab"), i = tabs.indexOf(e.target), step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (i < 0 || !step) return; const to = tabs[(i + step + tabs.length) % tabs.length]; setTab(to.dataset.tab); to.focus(); e.preventDefault(); e.stopPropagation();
  });
  let tabBack = null;   // the tab a count tile was pressed on: Escape goes back to it
  function setTab(name, from) {
    tabBack = from && from !== name ? from : null;
    st.tab = name;
    $$(".vg-tab").forEach(t => { const on = t.dataset.tab === name; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; });
    $$(".vg-panel").forEach(p => p.hidden = p.dataset.panel !== name);
    persistSoon();
  }
  $$(".vg-tab").forEach((t, i, all) => {
    t.onclick = () => setTab(t.dataset.tab);
    t.onkeydown = e => {   // arrow keys move between tabs (WAI-ARIA tabs pattern)
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      const next = all[(i + d + all.length) % all.length]; next.focus(); setTab(next.dataset.tab); e.preventDefault();
    };
  });
  const dotOf = id => byId[id].person ? css("--vg-person") : byId[id].ghost ? "transparent" : colorOf(byId[id].cluster);
  const noteRow = (id, extra, cls) => VGParts.item({ cls: cls || "", attrs: `data-id="${esc(id)}"`, lead: `<span class="vg-dot ${byId[id].ghost ? "is-ghost" : ""}" style="background:${dotOf(id)}"></span>`, title: label(id), sub: extra });
  const groupHtml = (c, ms, open, sub) => VGParts.more({ cls: "vg-group", open, head: `<span class="vg-dot" style="background:${colorOf(+c)}"></span>${esc(clusterName(+c))}`, count: ms.length, body: ms.map(m => noteRow(m, sub && sub(m))).join("") });
  const sideList = (rows, word = "notes") => VGParts.list(rows, { first: 5, word });
  const card = (title, hint, body) => `<div class="vg-card"><div class="vg-card-h"><span>${title}</span>${hint ? `<span class="vg-muted vg-card-hint">${hint}</span>` : ""}</div>${body}</div>`;
  const gapRow = g => `<div class="vg-gaprow">${VGParts.item({ cls: "vg-gap", attrs: `data-a="${g.a}" data-b="${g.b}"`, lead: `<span class="vg-dots"><span class="vg-dot" style="background:${colorOf(g.a)}"></span><span class="vg-dot" style="background:${colorOf(g.b)}"></span></span>`, title: `<span>${esc(clusterName(g.a))} <span class="vg-muted">↔</span> ${esc(clusterName(g.b))}</span>`, sub: VGShared.gapWhy(g) })}
      ${opts.writeNote ? `<button class="vg-ibtn vg-bridgebtn" data-a="${g.a}" data-b="${g.b}" title="Draft a bridge note for this gap" aria-label="Draft bridge note">${icon("bridge", 15)}</button>` : ""}</div>`;
  const wordFor = (n, one, many) => plural(n, one, many).replace(/^\S+ /, "");   // the word alone, for when the number sits apart from it
  let changeGo = {};   // what each row of the card opens, by its key
  function renderChanges() {
    const c = DATA.changes || {}, mine = VGRules.sinceVisit(nodes, visit.before), has = id => byId[id];
    changeGo = {};
    const row = (key, title, sub, go) => { changeGo[key] = go; return VGParts.item({ cls: "vg-chrow", attrs: `data-ch="${key}"`, title: esc(title), sub: esc(sub) }); };
    const firstOf = (names, n) => names.slice(0, n).join(", ") + (names.length > n ? ` and ${names.length - n} more` : "");
    const notesRow = (key, ids, one, many) => ids.length ? row(key, plural(ids.length, one, many), firstOf(ids.map(id => byId[id].name), 3), () => pickMany(ids)) : "";
    const seen = visit.before ? VGParts.section({ title: `Since you last opened this · ${VGShared.shortDate(visit.before)}`, body:
      (notesRow("made", mine.made.map(n => n.id), "new note", "new notes") + notesRow("edited", mine.edited.map(n => n.id), "note changed", "notes changed")) || `<div class="vg-empty">No notes added or changed.</div>` }) : "";
    const pairs = (key, list, one, many) => { const ps = (list || []).map(p => p.split("|")); return ps.length ? row(key, plural(ps.length, one, many), firstOf(ps.map(p => p.map(id => has(id) ? byId[id].name : VGShared.nameOf(id)).join(" ↔ ")), 2), () => pickMany([...new Set(ps.flat())].filter(has))) : ""; };
    const gaps = (key, n, one, many) => n ? row(key, plural(n, one, many), "topics that barely link", () => openLens("matrix")) : "";
    const topics = c.new_clusters || [], d = c.linked_delta || 0;
    const rows = !c.since ? "" : [
      d ? row("linked", `${Math.abs(d)} ${d > 0 ? "more" : "fewer"} linked ${Math.abs(d) === 1 ? "note" : "notes"}`, "notes with at least one link", () => openLens("write", null, VGRules.LINK_WORDS.unlinked)) : "",
      visit.before ? "" : notesRow("new", (c.new_notes || []).filter(has), "new note", "new notes"),   // the part above already lists them
      pairs("acted", c.acted, "suggestion acted on", "suggestions acted on"),
      topics.length ? row("topics", plural(topics.length, "new topic", "new topics"), topics.join(", "), () => (setTab("clusters", "insights"), true)) : "",
      gaps("closed", (c.gaps_closed || []).length, "gap closed", "gaps closed"), gaps("opened", (c.gaps_new || []).length, "new gap", "new gaps"),
      notesRow("active", (c.active || []).filter(has), "note now named in daily notes", "notes now named in daily notes"),
      notesRow("quiet", (c.quiet || []).filter(has), "note no longer named in daily notes", "notes no longer named in daily notes")].join("");
    const last = c.since ? VGParts.section({ title: `Since the analysis of ${VGShared.shortDate(c.since)}`, body: rows || `<div class="vg-empty">Nothing changed.</div>` }) : "";
    return seen || last ? card("What changed", "", seen + last) : "";   // nothing earlier to compare with: no card rather than an empty one
  }
  // ---- Today: the one list of next steps (VGRules.todayList; it replaced the review queue, the daily quests and the
  // missions). Today's three are its first three, kept for the day (ticked off as they're done); "Next up" is the
  // rest. The Insights card draws them; every button is VGActions.runToday. The graph shows
  // the list's vault upkeep (VGRules.todayGroup); Vault HQ and the sidebar show the work items too.
  let review = { skipped: {} };
  const todayData = () => ({ ...DATA, links, mocs, wanted: ghosts.filter(g => !g.created).map(g => ({ id: g.id, name: g.name, refs: g.from, creatable: g.creatable })) });
  const todayItems = () => VGRules.todayList(todayData(), { review, hidden: cos.hidden, today: today(), skipDays: UI.time.skipDays, groups: ["upkeep"] });
  function pinReview(id) { review.pinned = [...new Set([...(review.pinned || []), id])]; persistSoon(); toast(`${byId[id].name} added to Upkeep`, "ok"); }
  function todayRow(it, pick) {
    const done = !!(pick && pick.done), can = !done && VGActions.todayWhen(it, actionCtx());
    return `<div class="vg-td ${done ? "is-done" : ""}" data-tkey="${esc(it.key)}"><div class="vg-td-main"><b class="vg-rv-title">${pick ? (done ? "✓ " : "○ ") : ""}${esc(it.title)}</b>${it.why && !done ? `<span class="vg-item-sub">${esc(VGRules.whyWords(it.why))}</span>` : ""}</div>` +
      (done ? "" : `<div class="vg-ins-actions vg-wrap">${can ? `<button class="vg-btn vg-btn-sm vg-btn-primary" data-tdo>${esc(VGActions.todayLabel(it))}</button>` : ""}<button class="vg-btn vg-btn-sm" data-tshow>Show</button>` +
        `${it.kind === "link" && opts.dismissPair ? `<button class="vg-btn vg-btn-sm vg-btn-ghost" data-tno>Not related</button>` : ""}<button class="vg-btn vg-btn-sm vg-btn-ghost" data-tskip title="Hide for ${UI.time.skipDays} days">Skip</button></div>`) + `</div>`;
  }
  // today's three, then up to `more` next items
  function todayHtml(more) {
    ensureDaily();
    const picks = cos.daily.quests, keys = new Set(picks.map(q => q.key)), rest = todayItems().filter(it => !keys.has(it.key));
    const out = (picks.length ? VGParts.section({ title: "Today", count: `${picks.filter(q => q.done).length}/${picks.length}`, body: picks.map(q => todayRow(q, q)).join("") }) : "")
      + (rest.length && more ? VGParts.section({ title: "Later", count: rest.length, body: VGParts.list(rest.slice(0, 40).map(it => todayRow(it)), { first: more, word: "more" }) }) : "");
    return out || emptyNext("Nothing to do today.", "lens:write");
  }
  // after an item's write: what this graph shows changes at once (the plugin's re-merge confirms it)
  function afterToday(it) {
    if (it.kind === "link") noteLinked(it.from, it.to);
    else if (it.kind === "map") listedOnMap(it.m, [it.id]);
    else if (it.kind === "write" && byId[it.id]) byId[it.id].created = true;
    else if (it.kind === "hub") { review.done = { ...(review.done || {}), [it.key]: today() }; review.pinned = (review.pinned || []).filter(x => x !== it.id); if (byId[it.id]) byId[it.id].age = 0; }
    updateToday();
  }
  function showToday(it) {
    const ids = (it.ids || []).filter(id => byId[id]); if (!ids.length) return;
    if (ids.length > 1) { setHighlight(new Set(ids), it.title); ids.forEach(id => { if (!baseVisible(byId[id])) reveal(id); }); select(ids[0]); fit(n => ids.includes(n.id)); } else reveal(ids[0]);
  }
  function skipToday(it) {
    review.skipped[it.key] = today();
    if (it.key.startsWith("pin|")) review.pinned = (review.pinned || []).filter(x => x !== it.id);
    if (cos.daily.quests.some(q => q.key === it.key)) { cos.daily.quests = cos.daily.quests.filter(q => q.key !== it.key); const next = nextPick(); if (next) cos.daily.quests.push(next); }
    persistSoon(); 
  }
  function wireToday(box) {
    const find = k => cos.daily.quests.find(q => q.key === k) || todayItems().find(it => it.key === k);
    box.querySelectorAll("[data-tkey]").forEach(row => { const it = find(row.dataset.tkey); if (!it) return; const q = sel => row.querySelector(sel);
      if (q("[data-tdo]")) q("[data-tdo]").onclick = async e => { e.stopPropagation(); const btn = e.currentTarget; btn.disabled = true;
        if (await VGActions.runToday(it, actionCtx(), e)) afterToday(it); else if (btn.isConnected) btn.disabled = false; };
      if (q("[data-tshow]")) q("[data-tshow]").onclick = e => { e.stopPropagation(); showToday(it); };
      if (q("[data-tno]")) q("[data-tno]").onclick = async e => { e.stopPropagation(); await actOnSuggestion("dismiss", it.a, it.b, e.currentTarget); updateToday(); };
      if (q("[data-tskip]")) q("[data-tskip]").onclick = e => { e.stopPropagation(); skipToday(it); };
    });
    wireNext(box);
  }

  // ---------------------------------------------------------------- saved views
  let savedViews = [];
  function snapshotView(name) {
    return { name, view: st.view, vision: st.vision, sizeBy: st.sizeBy, colorBy: st.colorBy, gaps: st.gaps, preset: st.preset,
      layers: { ...st.layers }, hiddenClusters: [...st.hiddenClusters], overlays: [...st.overlays], isolated: st.isolated,
      focus: st.focus, focusDepth: st.focusDepth, cam: Object.fromEntries(TWEEN_KEYS.map(k => [k, Math.round(cam[k] * 1000) / 1000])),
      // saved in Cosmos, a view keeps its whole sky: the bodies and the Orbits, Trails... switches
      ...(st.view === "cosmos" ? { cosmos: { bodies: structuredClone(cos.bodies), auto: { ...cos.auto } } } : {}) };
  }
  function applySaved(v) {
    if (st.focus) exitFocus();
    if (v.cosmos) restoreSky(v.cosmos);   // first, so the view draws this sky from its first frame
    if (st.view !== v.view) setView(v.view);
    st.sizeBy = $(`.vg-size option[value="${v.sizeBy}"]`) ? v.sizeBy : "bc"; st.colorBy = $(`.vg-color option[value="${v.colorBy}"]`) ? v.colorBy : "cluster"; st.gaps = v.gaps; st.isolated = !!v.isolated;
    $(".vg-size").value = st.sizeBy; $(".vg-color").value = st.colorBy; $(".vg-gaps").checked = st.gaps; $(".vg-isolated").checked = st.isolated;
    Object.entries(v.layers || {}).forEach(([k, on]) => k in st.layers && setLayer(k, on, true));
    st.hiddenClusters = new Set(v.hiddenClusters || []); st.overlays = new Set(v.overlays || []);
    if (v.vision) { st.vision = v.vision; root.dataset.vision = neural() ? v.vision : ""; $$(".vg-visbtn").forEach(x => x.setAttribute("aria-pressed", x.dataset.vision === v.vision)); }
    renderOverlays(); overlayList(); renderClusters($(".vg-cfilter").value); rebuild(true);
    if (v.focus && byId[v.focus]) enterFocus(v.focus, v.focusDepth);
    else setTimeout(() => animateTo(v.cam, 900), neural() ? 1500 : 300);
    toast(`View: ${v.name}`);
  }
  function renderSaved() {
    const box = $(".vg-saved");
    box.innerHTML = savedViews.length ? savedViews.map((v, i) => `<div class="vg-savedrow">${VGParts.item({ attrs: `data-sv="${i}"`, title: `<b>${esc(v.name)}</b>`, sub: `${esc(v.view.toUpperCase())}${v.view === "neural" ? " · " + esc(v.vision) : ""}${v.focus && byId[v.focus] ? " · focus " + esc(byId[v.focus].name) : ""}${v.hiddenClusters.length ? ` · ${v.hiddenClusters.length} hidden` : ""}` })}
      <button class="vg-ibtn" data-svdel="${i}" aria-label="Delete ${esc(v.name)}" title="Delete">${icon("close", 14)}</button></div>`).join("")
      : `<div class="vg-muted vg-lead">Bookmark the camera, view and filters you're looking at — e.g. “AWS lobe, thermal”.</div>`;
    box.querySelectorAll("[data-sv]").forEach(b => b.onclick = () => applySaved(savedViews[+b.dataset.sv]));
    box.querySelectorAll("[data-svdel]").forEach(b => b.onclick = () => { savedViews.splice(+b.dataset.svdel, 1); renderSaved(); persistSoon(); });
  }
  $(".vg-savedform").onsubmit = e => {
    e.preventDefault();
    const input = $(".vg-savedname"), name = input.value.trim() || `View ${savedViews.length + 1}`;
    savedViews = savedViews.filter(v => v.name !== name).concat([snapshotView(name)]);
    input.value = ""; renderSaved(); persistSoon(); toast(`Saved “${name}”`, "ok");
  };

  // Maps: how well each MOC covers the topics it maps; topics with no map
  function renderMaps() {
    if (!mocs.length) return "";
    const rows = mocs.map(m => {
      const size = m.clusters.reduce((s, c) => s + (clusterById[c] ? clusterById[c].size : 0), 0);
      const miss = m.clusters.reduce((s, c) => s + (m.missing[c] || []).length, 0), pct = size ? Math.round(100 * (size - miss) / size) : 0;
      return { m, size, miss, pct };
    }).sort((a, b) => b.miss - a.miss);
    const unmapped = DATA.clusters.filter(c => !mocOf[c.id] && c.size >= 6);
    const mapIds = new Set(mocs.map(m => m.id)), otherMaps = nodes.filter(n => n.moc && !mapIds.has(n.id));   // drawn as hexagons and counted by the pill, but cover no topic
    return card("Maps", "share of each topic's notes that its map links to · click one to show the notes it leaves out",
      rows.map(({ m, size, miss, pct }) => `${VGParts.item({ cls: "vg-maprow", attrs: `data-moc="${esc(m.id)}"`, lead: `<span class="vg-hex" style="--c:${colorOf(m.clusters[0])}"></span>`, title: `<span><b>${esc(m.title)}</b></span>`, mid: `<span class="vg-bar"><i style="width:${Math.max(3, pct)}%;background:${colorOf(m.clusters[0])}"></i></span>`, sub: `${pct}% of ${size} listed · ${miss ? `${miss} missing` : "complete"}${m.clusters.length > 1 ? ` · ${m.clusters.length} topics` : ""}` })}`).join("") +
      (otherMaps.length ? VGParts.section({ title: "Other maps", count: otherMaps.length, body: sideList(otherMaps.map(n => noteRow(n.id, `lists ${plural(n.outlinks, "note")}, not a topic's map`)), "maps") }) : "") +
      (unmapped.length ? VGParts.section({ title: "No map yet", count: unmapped.length, body: sideList(unmapped.map(c => `${VGParts.item({ cls: "vg-unmapped", attrs: `data-c="${c.id}"`, lead: `<span class="vg-dot" style="background:${colorOf(c.id)}"></span>`, title: `<span>${esc(clusterName(c.id))}</span>`, sub: `${plural(c.size, "note")}${opts.writeNote ? " · make one from its row under Topics" : ""}` })}`), "topics") }) : ""));
  }
  function showMocMissing(id) {
    const m = mocs.find(x => x.id === id); if (!m) return;
    const miss = new Set(m.clusters.flatMap(c => m.missing[c] || []));
    if (byId[id] && !baseVisible(byId[id])) setLayer("mocs", true);
    focusClusters(m.clusters);
    setHighlight(new Set([...miss, id]), `${m.title} · ${miss.size} not in the map`);
    select(id); st.highlightTied = id;   // one gesture made both, so one Escape undoes both
  }
  function renderInsights() {
    const { linked, unlinked: iso } = VGRules.noteCounts(nodes);
    // each count is a button that shows what it counts: the whole graph, the topics, the gaps, the unlinked notes
    const stat = (value, label, tone, go, title) => ({ value, label, tone, title, data: { stat: go } });
    const broken = brokenNotes().length;   // what to mend comes first; no tile when nothing is broken
    const html =
      `${VGParts.cards([...(broken ? [stat(broken, broken === 1 ? "note with broken links" : "notes with broken links", "danger", "broken", "List the notes that link to a note that doesn't exist")] : []),
        stat(linked, "linked notes", "", "all", "Search notes, most connecting first"), stat(DATA.clusters.length, "topics", "", "topics", "List the topics"),
        stat(DATA.gaps.length, "topic gaps", DATA.gaps.length ? "accent" : "", "gaps", "Open Topic pairs: pairs of topics that barely link"), stat(iso, "unlinked notes", iso > linked * 0.25 ? "warn" : "", "unlinked", "Open a list of the notes with no links")])}` +
      renderChanges() + renderMaps() +
      card("Gaps", (opts.writeNote ? "related topics that barely link · draft a bridge note" : "related topics that barely link") + " · " + VGShared.GAP_RANK,
        DATA.gaps.length ? sideList(DATA.gaps.slice(0, 30).map(gapRow), "gaps") : `<div class="vg-empty">No gaps found.</div>`) +
      card("Notes that hold topics together", "most routes between topics pass through them",
        sideList(ranked.slice(0, 30).map(id => noteRow(id, `${rankText(id)} most connecting · ${esc(clusterName(byId[id].cluster))}`)))) +
      (saidUnlinked.length ? card(VGRules.LINK_WORDS.named, "mentioned in daily notes without a link",
        sideList(saidUnlinked.slice(0, 30).map(([id, n]) => noteRow(id, `${n} daily notes`)))) : "") +
      (ghosts.length ? card("Notes to write", "linked from your notes but never created",
        sideList(ghosts.slice(0, 30).map(g => noteRow(g.id, `linked from ${plural(g.from.length, "note")}`)))) : "") +
      (coolingHubs.length ? card("Well linked, not mentioned lately", `${VGRules.WELL_LINKED.min} or more notes link to them, but no daily note has mentioned them lately`,
        sideList(coolingHubs.slice(0, 30).map(n => noteRow(n.id, `${plural(n.inlinks, "note")} ${n.inlinks === 1 ? "links" : "link"} here · not in a daily note for ${DATA.recent_days} days`)))) : "") +
      `<p class="vg-muted vg-foot">${esc(sourceLine())}</p>`;
    const panel = $('[data-panel="insights"]');
    panel.innerHTML = html;
    wire(panel); wireNext(panel);
    panel.querySelectorAll(".vg-gap").forEach(e => e.onclick = () => focusClusters([+e.dataset.a, +e.dataset.b]));
    const STAT_GO = {
      broken: () => pickMany(brokenNotes()),
      all: () => (openPalette(), true),   // the notes themselves, most connected first
      topics: () => (setTab("clusters", "insights"), true),   // true: what it opens is in this panel, so a phone's drawer stays open
      gaps: () => openLens("matrix"),
      unlinked: () => openLens("write", null, VGRules.LINK_WORDS.unlinked),   // the list, each with its fix: Islands is every note with no links, the number on the tile
    };
    panel.querySelectorAll("[data-stat]").forEach(b => b.onclick = () => { if (!STAT_GO[b.dataset.stat]()) closeDrawer(true); });
    panel.querySelectorAll("[data-ch]").forEach(b => b.onclick = () => { if (!changeGo[b.dataset.ch]()) closeDrawer(true); });
    panel.querySelectorAll(".vg-maprow").forEach(e => e.onclick = () => showMocMissing(e.dataset.moc));
    
    panel.querySelectorAll(".vg-unmapped").forEach(e => e.onclick = () => focusClusters([+e.dataset.c]));
    panel.querySelectorAll(".vg-bridgebtn").forEach(e => e.onclick = ev => { ev.stopPropagation(); writeBridge(+e.dataset.a, +e.dataset.b); });
  }
  function renderClusters(filter) {
    const q = (filter || "").toLowerCase();
    $(".vg-clusters").innerHTML = DATA.clusters.filter(c => !q || [c.name, c.label || "", c.keywords || "", ...c.core].some(x => x.toLowerCase().includes(q)))
      .map(c => {
        const off = st.hiddenClusters.has(c.id), ms = topicNotes(c.id);   // the notes its size counts
        const healthy = ms.length ? Math.round(100 * ms.filter(n => n.words >= Q.stub_words && !staleFor(n, Q.stale_days) && n.broken === 0).length / ms.length) : 0;
        const alone = ms.filter(n => n.isolated).length;
        return `<div class="vg-cluster ${off ? "is-off" : ""}" data-c="${c.id}">
          ${VGParts.item({ cls: "vg-cl-main", attrs: `data-c="${c.id}" title="Show this topic"`, lead: `<span class="vg-dot" style="background:${colorOf(c.id)}"></span>`, title: `<span><b>${esc(clusterName(c.id))}</b></span>`, mid: `<span class="vg-bar"><i style="width:${healthy}%;background:${colorOf(c.id)}"></i></span>`, sub: `${plural(c.size, "note")} · ${healthy}% healthy (${Q.stub_words}+ words, edited in the last ${Q.stale_days} days, no broken links)${alone ? ` · ${alone} with no links` : ""}${c.keywords ? `<br>Common words: <i>${esc(c.keywords)}</i>` : ""}<br>Main notes: ${c.core.map(esc).join(", ")}` })}
          <div class="vg-cl-acts">
            ${opts.writeNote ? `<button class="vg-ibtn vg-cl-hub" data-c="${c.id}" title="Create or refresh this topic's map" aria-label="Map for ${esc(clusterName(c.id))}">${icon("hub", 15)}</button>` : ""}
            <button class="vg-ibtn vg-cl-eye" data-c="${c.id}" aria-pressed="${!off}" aria-label="${off ? "Show" : "Hide"} ${esc(clusterName(c.id))}" title="${off ? "Show" : "Hide"} topic">${icon(off ? "eyeOff" : "eye", 15)}</button>
          </div>
        </div>`;
      }).join("") || `<div class="vg-empty">No topics match.</div>`;
    $$(".vg-cl-main").forEach(e => e.onclick = () => focusClusters([+e.dataset.c]));
    $$(".vg-cl-hub").forEach(e => e.onclick = () => writeHub(+e.dataset.c));
    $$(".vg-cl-eye").forEach(e => e.onclick = () => {
      const c = +e.dataset.c;
      if (st.hiddenClusters.has(c)) st.hiddenClusters.delete(c); else st.hiddenClusters.add(c);
      renderClusters($(".vg-cfilter").value); rebuild(true); persistSoon();
    });
  }
  $(".vg-cfilter").oninput = e => renderClusters(e.target.value);
  function renderOverlays() {
    $(".vg-overlays").innerHTML = Object.entries(OVERLAYS).map(([k, o]) =>
      `<label class="vg-switch"><input type="checkbox" data-ov="${k}" ${st.overlays.has(k) ? "checked" : ""}><span class="vg-track" aria-hidden="true"></span>
       <span><span class="vg-sw-t"><b>${o.label}</b><span class="vg-count">${nodes.filter(o.test).length}</span></span><span class="vg-muted">${o.hint}</span></span></label>`).join("");
    $$("[data-ov]").forEach(cb => cb.onchange = () => {
      if (cb.checked) st.overlays.add(cb.dataset.ov); else st.overlays.delete(cb.dataset.ov);
      st.highlight = null; st.highlightLabel = null; select(null); overlayList(); renderStatus(); dirty = true; kick();
    });
    $(".vg-series").innerHTML = series.length ? card("Series", "dated notes that belong in a chain",
      series.map(s => {
        const gapsIn = s.notes.slice(1).filter((id, k) => !nb[id].has(s.notes[k])).length;
        return VGParts.item({ cls: "vg-seriesrow", attrs: `data-s="${s.i}"`, title: `<b>${esc(s.name)}</b>`, sub: `${plural(s.notes.length, "note")} · ${gapsIn ? `${gapsIn} not linked to the previous one` : "fully chained"}` });
      }).join("")) : "";
    $$(".vg-seriesrow").forEach(b => b.onclick = () => {
      const s = series[+b.dataset.s];
      s.notes.forEach(id => { st.hidden.delete(id); });
      if (s.notes.some(id => byId[id].isolated)) { st.isolated = true; $(".vg-isolated").checked = true; }
      rebuild(true); setHighlight(new Set(s.notes), `series · ${s.name}`); select(null); setTimeout(() => fit(n => st.highlight && st.highlight.has(n.id)), 300);
    });
  }
  function overlayList() {
    const out = $(".vg-ovlist");
    if (!st.overlays.size) { out.innerHTML = ""; return; }
    const hits = nodes.filter(overlayHit).sort((a, b) => b.broken - a.broken || b.tasks - a.tasks || b.bc - a.bc);
    out.innerHTML = VGParts.heading(plural(hits.length, "note")) +
      sideList(hits.slice(0, 200).map(n => noteRow(n.id, [n.broken && st.overlays.has("broken") ? `${n.broken} broken` : "", n.tasks && st.overlays.has("tasks") ? `${n.tasks} open` : "",
        st.overlays.has("stale") && staleFor(n, Q.stale_days) ? `${n.age} days` : "", n.folder].filter(Boolean).map(esc).join(" · "))));
    wire(out);
  }
  function hideStats() {
    const box = $(".vg-hidestat");
    if (!st.hidden.size) { box.textContent = "Removing the biggest hubs shows which topics only connect through them."; return; }
    const vis = active.filter(n => !n.isolated && !special(n)), ids = new Set(vis.map(n => n.id));
    const loose = vis.filter(n => ![...nb[n.id]].some(m => ids.has(m))).length;
    const seen = new Set(); let parts = 0;
    vis.forEach(n => {
      if (seen.has(n.id)) return; parts++;
      const stack = [n.id];
      while (stack.length) { const v = stack.pop(); if (seen.has(v)) continue; seen.add(v); nb[v].forEach(m => ids.has(m) && !seen.has(m) && stack.push(m)); }
    });
    box.innerHTML = `Without these, <b>${loose}</b> notes lose every link and the rest falls into <b>${parts - loose}</b> separate groups.`;
  }

  // ---------------------------------------------------------------- inspector
  // The one Next control: after a note's actions are taken or declined, the view moves on to the note the vault gains most
  // from (the head of the Today list), skipping notes this pass has already shown. It sits in every inspector (note, ghost,
  // person, map), so every view that selects a note through select() has it.
  // The queue: notes with broken links first (the most first), then the Today list's notes, each once
  const brokenNotes = () => nodes.filter(n => !n.ghost && n.broken > 0).sort((a, b) => b.broken - a.broken).map(n => n.id);
  function notesToVisit(from) {
    const seen = st.nextSeen || (st.nextSeen = new Set()); if (from) seen.add(from);
    return [...new Set([...brokenNotes(), ...todayItems().flatMap(it => it.ids || [])])].filter(id => byId[id] && !seen.has(id));
  }
  function addNextControl(id) {
    const box = $(".vg-inspector"); if (!id || box.hidden || box.querySelector(".vg-next")) return;
    const head = box.querySelector(".vg-ins-head") || box, b = document.createElement("button");
    b.className = "vg-btn vg-btn-sm vg-next"; const left = notesToVisit(id).length; b.textContent = left ? VGRules.NEXT_NOTE.counted(left) : VGRules.NEXT_NOTE.empty; b.disabled = !left; b.title = VGRules.NEXT_NOTE.title;
    b.onclick = () => { const nid = notesToVisit(id)[0]; if (nid) reveal(nid); };
    head.insertBefore(b, head.querySelector(".vg-ins-close"));
  }
  // the notes opened one from another, so Escape and the back gesture step back through them (goBack pops it) instead of closing the inspector from any depth
  const noteTrail = [];
  function select(id, fromBack) {
    if (!id) st.nextSeen = null;
    if (!fromBack) { if (!id) noteTrail.length = 0; else if (st.multi) noteTrail.push({ multi: new Set(st.multi) }); else if (st.selected && st.selected !== id && byId[st.selected] && noteTrail[noteTrail.length - 1] !== st.selected) { noteTrail.push(st.selected); if (noteTrail.length > 50) noteTrail.shift(); } }
    const r = selectNow(id); addNextControl(id); addListBack(id); carryFocus(id); return r; }
  const stepBackNote = () => { const prev = noteTrail.pop(); if (!prev) return false; if (prev.multi) { select(null, true); st.multi = prev.multi; showMulti(); dirty = true; } else select(prev, true); return true; };
  // a note opened from a list of notes carries the way back to it, for hands without an Escape key
  function addListBack(id) {
    const box = $(".vg-inspector"), prev = noteTrail[noteTrail.length - 1]; if (!id || box.hidden || !prev || !prev.multi || box.querySelector(".vg-multi-back")) return;
    const b = document.createElement("button"); b.className = "vg-btn vg-btn-sm vg-multi-back"; b.textContent = `‹ ${plural(prev.multi.size, "note")}`; b.title = "Back to the list (Esc)";
    b.onclick = stepBackNote;
    const head = box.querySelector(".vg-ins-head") || box; head.insertBefore(b, head.firstChild);
  }
  // a note opening from a control (a sidebar row, a search result) takes focus into its panel; closing returns it to that control
  function carryFocus(id) {
    const box = $(".vg-inspector"), a = document.activeElement, seen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > 0 && r.bottom > 0; };
    if (id && !box.hidden) {
      if (a && a !== root && a !== cv && root.contains(a) && !box.contains(a)) { st.opener = a; box.tabIndex = -1; try { box.focus({ preventScroll: true }); } catch (x) {} }
    } else if (!id && st.opener) {
      const o = st.opener; st.opener = null;
      if (o.isConnected && seen(o)) { try { o.focus({ preventScroll: true }); } catch (x) {} } else { try { cv.focus({ preventScroll: true }); } catch (x) {} }
    }
  }
  function selectNow(id) {
    if (id && id !== st.selected) startWave(id);
    st.selected = id; dirty = true; kick();
    if (!id && !st.highlight && st.autoPaused) setPaused(false);
    if (id) st.body = null;
    if (id) st.multi = null;
    const box = $(".vg-inspector");
    renderHud();
    if (!id || opts.compact) { if (!st.multi) { box.hidden = true; box.dataset.id = ""; root.classList.remove("has-inspector"); } return; }
    const n = byId[id];
    box.hidden = false; root.classList.add("has-inspector");
    if (n.ghost || n.person || n.moc) box.dataset.id = "";
    if (n.ghost) return inspectGhost(n, box);
    if (n.person) return inspectPerson(n, box);
    if (n.moc) return inspectMoc(n, box);
    const groups = {};
    nb[id].forEach(m => (groups[byId[m].cluster] = groups[byId[m].cluster] || []).push(m));
    const touched = Object.keys(groups).map(Number).filter(c => c !== n.cluster && c >= 0);
    const gaps = links.filter(l => VGRules.isSuggestion(l) && (l.s.id === id || l.t.id === id));
    const stat = (value, label, hint) => ({ value, label, hint });
    const ser = seriesOf[id], people = peopleOf[id] || [];
    // redrawing the same note (an action published new state): keep the scroll, open groups and open task list
    const same = box.dataset.id === id, keepY = same ? box.scrollTop : 0, keepOpen = same ? [...box.querySelectorAll("details")].map(d => d.open) : null;
    box.dataset.id = id;
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head">
        <span class="vg-chip" style="--c:${colorOf(n.cluster)}">${esc(clusterTag(n.cluster))}</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button>
      </div>
      <h2 class="vg-ins-title">${esc(n.name)}</h2>
      <div class="vg-muted vg-ins-path">${esc(n.folder || "/")}</div>
      <div class="vg-ins-actions vg-wrap vg-noteacts"></div>
      ${VGParts.cards([stat(nb[id].size, "links", "Notes linked to this one, listed below by topic."), stat(rankText(id), "most connecting", "Its rank by how many routes between other notes run through it."),
        stat(n.mentions, wordFor(n.mentions, "daily mention"), "Daily notes that link or name it."), stat(n.recent, `of those, in ${DATA.recent_days} days`, `Daily notes that link or name it in the last ${DATA.recent_days} days.`),
        stat(n.tasks, "open tasks", "Tasks not yet finished in this note."), stat(n.age + "d", n.edited ? `unchanged · since ${esc(VGShared.shortDate(n.edited))}` : "since edit", "Days since the note's text last changed.")], { small: true })}
      ${mapLine(id)}
      <div class="vg-ins-sec vg-needs" hidden><div class="vg-ins-h">Needs attention <span class="vg-count"></span></div><div class="vg-needs-rows"></div></div>
      ${n.tasks && opts.readTasks ? `<div class="vg-ins-sec"><div class="vg-ins-h">Open tasks <span class="vg-count">${n.tasks}</span><button class="vg-btn vg-btn-sm vg-taskload">Show</button></div><div class="vg-tasksbox"></div></div>` : ""}
      ${ser ? renderSeriesSection(id, ser) : ""}
      ${touched.length ? `<div class="vg-ins-sec"><div class="vg-ins-h">Bridges into</div>${touched.map(c => `<button class="vg-chip is-btn" data-c="${c}" style="--c:${colorOf(c)}">${esc(clusterName(c))}</button>`).join(" ")}</div>` : ""}
      ${gaps.length ? `<div class="vg-ins-sec"><div class="vg-ins-h">Suggested links <span class="vg-count">${gaps.length}</span></div>` + gaps.map(l => suggestionRow(id, l)).join("") + `</div>` : ""}
      ${people.length ? `<div class="vg-ins-sec"><div class="vg-ins-h">People <span class="vg-count">${people.length}</span></div>${people.map(p => noteRow(p)).join("")}</div>` : ""}
      <div class="vg-ins-sec"><div class="vg-ins-h">Linked notes <span class="vg-count">${nb[id].size}</span></div>
      ${Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([c, ms]) =>
        groupHtml(c, ms, ms.length <= 8)).join("") || `<div class="vg-empty">No links to other knowledge notes.</div>`}</div>`;
    box.querySelector(".vg-ins-close").onclick = closeNote;
    VGParts.wire(box);
    wireAddToMap(box);
    const tl = box.querySelector(".vg-taskload");
    if (tl) { tl.onclick = () => toggleTasks(id, box.querySelector(".vg-tasksbox"));
      if (st.view === "clock" || openTasks.has(id)) renderTasks(id, box.querySelector(".vg-tasksbox")).then(() => { if (same) box.scrollTop = keepY; }); }
    if (keepOpen) box.querySelectorAll("details").forEach((d, i) => { if (i < keepOpen.length) d.open = keepOpen[i]; });
    if (same) box.scrollTop = keepY;
    // Open and Focus as buttons, the rest behind "⋯" (the menu lens rows use); fixes sit beside their problems
    const INS_MAIN = ["open", "focus"], acts = box.querySelector(".vg-noteacts");
    noteActions(n, acts, INS_MAIN);
    if (VGActions.forNote(n, actionCtx(), null, { skip: ["fix"] }).some(a => !INS_MAIN.includes(a.key))) {
      const more = document.createElement("button"); more.className = "vg-btn vg-more"; more.textContent = "⋯ More"; more.title = "All actions for this note";
      more.onclick = e => { e.stopPropagation(); actionMenu(more, id, { skip: ["fix"], except: INS_MAIN, extra: true }); };
      acts.appendChild(more); }
    needsAttention(n, box.querySelector(".vg-needs"));
    box.querySelectorAll(".vg-chip.is-btn").forEach(b => b.onclick = () => focusClusters([n.cluster, +b.dataset.c].filter(c => c >= 0)));
    wire(box); wireSheet(box);
    box.querySelectorAll("[data-link]").forEach(b => b.onclick = e => { e.stopPropagation(); actOnSuggestion("link", id, b.dataset.link, b, b.dataset.why); });
    box.querySelectorAll("[data-dismiss]").forEach(b => b.onclick = e => { e.stopPropagation(); actOnSuggestion("dismiss", id, b.dataset.dismiss, b); });
  }
  // The note's actions, shared with every other surface (vault_graph_actions.js); this surface adds Focus, Path and Map
  function actionCtx() {
    return {
      api: opts, data: { mocs, quality: DATA.quality, said_unlinked: saidUnlinked },
      ask: (title, text, ok) => confirmBox(title, esc(text), ok),
      pick: (placeholder, filter) => new Promise(resolve => openPalette({ pick: resolve, placeholder, filter })),
      done: (msg, undo) => { actionDone(); toast(msg, "ok", undo); },
      fail: msg => toast(msg, "warn"),
      focus: id => enterFocus(id), path: id => openPalette({ pathFrom: id }),
      copy: id => copy(mdLink(id), `Copied ${mdLink(id)}`),
      icon: (el, name) => el.insertAdjacentHTML("afterbegin", icon(name, 14) + " "),
      extra: opts.writeNote ? [{ key: "nbmap", group: "main", icon: "file", label: () => "Map", title: () => "Write this neighbourhood as a Markdown map note",
        when: n => !n.ghost && !n.person, run: n => { writeNeighbourhoodMap(n.id); return null; } }] : [],
    };
  }
  function noteActions(n, box, only, o) {
    if (!box) return;
    box.innerHTML = "";
    const c = actionCtx();
    VGActions.render(box, VGActions.forNote(n, c, only, o), n, c, { btn: "vg-btn", primary: "vg-btn-primary", ghost: "vg-btn-ghost" });
  }
  // what the note needs, each problem beside the action that fixes it (VGActions.problems); hidden when nothing is wrong
  function needsAttention(n, host) {
    if (!host) return;
    const c = actionCtx(), list = VGActions.problems(n, c), rows = host.querySelector(".vg-needs-rows");
    host.hidden = !list.length; rows.innerHTML = "";
    // counted as the rings count: a gap to fill (VGActions' minor problems) is listed after, apart
    const major = list.filter(p => !p.minor), minor = list.filter(p => p.minor);
    host.querySelector(".vg-ins-h").firstChild.textContent = major.length ? "Needs attention " : "Could add ";
    host.querySelector(".vg-count").textContent = (major.length ? major : minor).length;
    [...major, ...minor].forEach(p => { if (major.length && p === minor[0]) { const h = document.createElement("div"); h.className = "vg-need-also"; h.textContent = "Could also add"; rows.appendChild(h); }
      const r = document.createElement("div"); r.className = "vg-need"; r.dataset.problem = p.key;
      const t = document.createElement("span"); t.textContent = p.text; r.appendChild(t);
      if (p.fix) VGActions.render(r, [p.fix], n, c, { btn: "vg-btn vg-btn-sm" });
      rows.appendChild(r); });
  }
  // "⋯" on a note's row in a lens or the Today panel: the same actions as the inspector, in a menu
  const moreBtn = id => byId[id] && !byId[id].ghost && VGActions.forNote(byId[id], actionCtx()).length
    ? `<button class="vg-btn vg-btn-sm vg-more" data-more="${esc(id)}" title="All actions for this note" aria-label="All actions for ${esc(byId[id].name)}">⋯</button>` : "";
  // fixSlot(id, problem): where a lens row offers the fix for the problem the lens is about (VGActions.problems);
  // wireFixes fills each with that fix's button, or Open where the fix can't run here (the standalone page)
  const fixSlot = (id, problem) => `<span class="vg-sugg-acts"><span class="vg-fix" data-fix="${problem}" data-fid="${esc(id)}"></span></span>`;
  function wireFixes(scope) {
    const c = actionCtx();
    scope.querySelectorAll(".vg-fix").forEach(slot => { const n = byId[slot.dataset.fid]; slot.innerHTML = ""; if (!n) return;
      const p = VGActions.problems(n, c).find(x => x.key === slot.dataset.fix);
      const a = p && p.fix ? p.fix : VGActions.forNote(n, c, ["open"])[0];
      if (a) VGActions.render(slot, [a], n, c, { btn: "vg-btn vg-btn-sm" }); });
  }
  function wireMore(scope) { scope.querySelectorAll("[data-more]").forEach(b => b.onclick = e => { e.stopPropagation(); actionMenu(b, b.dataset.more); }); }
  // o.skip: action groups left out; o.except: keys already shown as buttons; o.extra: include the inspector's own (Map)
  function actionMenu(anchor, id, o = {}) {
    root.querySelectorAll(".vg-actmenu").forEach(m => m.remove());
    const n = byId[id]; if (!n) return;
    const menu = document.createElement("div"); menu.className = "vg-actmenu"; menu.setAttribute("role", "menu");
    menu.innerHTML = `<div class="vg-actmenu-h">${esc(n.name)}</div>`;
    const c0 = actionCtx(), c = { ...c0, extra: o.extra ? c0.extra : [] };   // a lens row's menu acts on the vault; Map stays in the inspector
    const close = () => { menu.remove(); document.removeEventListener("pointerdown", away, true); };
    const away = e => { if (!menu.contains(e.target)) close(); };
    VGActions.render(menu, VGActions.forNote(n, c, null, { skip: o.skip }).filter(a => !(o.except || []).includes(a.key)), n, { ...c, done: (msg, undo) => { close(); c.done(msg, undo); } }, { btn: "vg-actmenu-item", primary: "is-primary", fullLabels: true });
    menu.addEventListener("click", e => { if (e.target.closest("[data-act]")) setTimeout(() => { if (!menu.querySelector("button:disabled")) close(); }, 0); });
    menu.onkeydown = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    root.appendChild(menu);
    const r = anchor.getBoundingClientRect(), R0 = root.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(R0.width - mw - 8, r.right - R0.left - mw)) + "px";
    menu.style.top = (r.bottom - R0.top + mh + 8 > R0.height ? Math.max(8, r.top - R0.top - mh - 4) : r.bottom - R0.top + 4) + "px";
    setTimeout(() => document.addEventListener("pointerdown", away, true), 0);
    const first = menu.querySelector("button"); if (first) first.focus();
  }
  // the map that lists the note (not being listed is a problem: needsAttention shows it with its fix)
  function mapLine(id) {
    const m = mocOf[byId[id].cluster]; if (!m || !onMap(m, id)) return "";
    const listed = true, mid = byId[m.id] ? m.id : null;
    return `<div class="vg-mapline ${listed ? "" : "is-missing"}"><span class="vg-hex" style="--c:${colorOf(byId[id].cluster)}"></span>
      <span>${listed ? "Listed in" : "Not listed in its map"} ${mid ? `<button class="vg-linkbtn" data-id="${esc(m.id)}">${esc(m.title)}</button>` : esc(m.title)}</span>
      ${!listed && canAddToMap() ? `<button class="vg-btn vg-btn-sm" data-addmap="${esc(m.id)}" data-note="${esc(id)}">${icon("plus", 12)} Add</button>` : ""}</div>`;
  }
  // the plugin's shared "add to map" action when there is one (sidebar and graph write the same lines)
  const canAddToMap = () => !!(opts.addToMap || opts.appendSection);   // every Add-to-map button asks this
  const addToMapAction = (mocId, ids) => opts.addToMap ? opts.addToMap(mocId, ids)
    : opts.appendSection(mocId, `## Also in this topic (added ${today()})`, ids.map(i => `- ${mdLink(i, mocId)}`));
  async function addToMap(mocId, ids, button) {
    if (button) button.disabled = true;
    let wrote;
    try { wrote = await addToMapAction(mocId, ids); }
    catch (e) { if (button) button.disabled = false; toast("Couldn't update the map", "warn"); return false; }
    const m = mocs.find(x => x.id === mocId);
    const already = wrote === false;   // the plugin skipped it: the map already links to every one of them
    listedOnMap(mocId, ids, true);
    if (already) toast(`Already in ${m.title}`, "ok");
    else { toast(`Added ${plural(ids.length, "note")} to ${m.title}`, "ok"); actionDone(); }
    renderInsights(); rebuild(false); return true;
  }
  // notes just listed in a map: members, missing and the map's links as the next analysis will have them
  function listedOnMap(mocId, ids, quiet) {
    const m = mocs.find(x => x.id === mocId); if (!m) return;
    ids.forEach(i => { if (!byId[i]) return; if (!onMap(m, i)) m.members.push(i); Object.keys(m.missing).forEach(c => m.missing[c] = m.missing[c].filter(x => x !== i));
      if (byId[mocId] && !links.some(l => l.kind === "moc" && l.s.id === mocId && l.t.id === i)) links.push({ source: mocId, target: i, w: 1, kind: "moc", s: byId[mocId], t: byId[i] }); });
    if (!quiet) { renderInsights(); rebuild(false); }
  }
  function wireAddToMap(box) {
    box.querySelectorAll("[data-addmap]").forEach(b => b.onclick = async e => { e.stopPropagation(); if (await addToMap(b.dataset.addmap, [b.dataset.note], b)) select(st.selected); });
  }
  // a hub that owns no topic (a kind hub, a second map of a topic): the notes it lists, each opening its own detail
  function inspectHub(n, box) {
    const listed = [...(mocMembers[n.id] || [])].filter(i => byId[i]).sort((a, b) => (rankOf[a] || 1e9) - (rankOf[b] || 1e9));
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:${colorOf(n.cluster)}">Map</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${esc(n.name)}</h2>
      <div class="vg-muted vg-ins-path">${esc(n.id)}</div>
      <div class="vg-ins-actions vg-wrap"><span class="vg-noteacts"></span></div>
      <div class="vg-ins-sec"><div class="vg-ins-h">Notes it lists <span class="vg-count">${listed.length}</span></div>
      ${listed.slice(0, 60).map(i => `<div class="vg-sugg">${noteRow(i, clusterById[byId[i].cluster] ? esc(clusterName(byId[i].cluster)) : "")}</div>`).join("")}</div>`;
    box.querySelector(".vg-ins-close").onclick = closeNote;
    noteActions(n, box.querySelector(".vg-noteacts"), ["open", "copy", "current", "archive"]);
    wire(box); wireSheet(box);
  }
  function inspectMoc(n, box) {
    const m = mocs.find(x => x.id === n.id); if (!m) return inspectHub(n, box);
    const miss = m.clusters.flatMap(c => m.missing[c] || []).filter(i => byId[i]);
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:${colorOf(n.cluster)}">Map</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${esc(n.name)}</h2>
      <div class="vg-muted vg-ins-path">${esc(n.id)}</div>
      <div class="vg-ins-actions vg-wrap"><span class="vg-noteacts"></span>
        <button class="vg-btn" data-act="missing">${icon("target", 14)} Show missing</button>
        ${canAddToMap() && miss.length ? `<button class="vg-btn" data-act="addall">${icon("plus", 14)} Add top ${Math.min(10, miss.length)}</button>` : ""}</div>
      <div class="vg-ins-sec"><div class="vg-ins-h">Maps</div>${m.clusters.map(c => `<button class="vg-chip is-btn" data-c="${c}" style="--c:${colorOf(c)}">${esc(clusterById[c] ? clusterName(c) : "?")} · ${(clusterById[c] || { size: 0 }).size - (m.missing[c] || []).length}/${(clusterById[c] || { size: 0 }).size}</button>`).join(" ")}</div>
      <div class="vg-ins-sec"><div class="vg-ins-h">In the topic, not in the map <span class="vg-count">${miss.length}</span></div>
      ${miss.slice(0, 40).map(i => `<div class="vg-sugg">${noteRow(i, rankLine(i))}${canAddToMap() ? `<span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-addmap="${esc(n.id)}" data-note="${esc(i)}">${icon("plus", 12)} Add</button></span>` : ""}</div>`).join("") || `<div class="vg-empty">Everything in this topic is listed.</div>`}</div>`;
    box.querySelector(".vg-ins-close").onclick = closeNote;
    noteActions(n, box.querySelector(".vg-noteacts"), ["open", "copy", "current", "archive"]);
    box.querySelector('[data-act="missing"]').onclick = () => showMocMissing(n.id);
    const all = box.querySelector('[data-act="addall"]'); if (all) all.onclick = async () => { if (await addToMap(n.id, miss.slice(0, 10), all)) select(n.id); };
    box.querySelectorAll(".vg-chip.is-btn").forEach(b => b.onclick = () => focusClusters([+b.dataset.c]));
    wire(box); wireAddToMap(box); wireSheet(box);
  }
  function suggestionRow(id, l) {
    const o = l.s.id === id ? l.t.id : l.s.id;
    const acts = opts.linkNotes ? `<span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-link="${esc(o)}" title="Add to this note's Related section">${icon("link", 13)} Link</button>` +
      `<button class="vg-btn vg-btn-sm vg-btn-ghost" data-dismiss="${esc(o)}" title="Never suggest this pair again">Dismiss</button></span>` : "";
    const ev = (l.ev || []).map(([day, path, line]) => `<button class="vg-ev" data-open="${esc(path)}" title="Open ${esc(path)}">` +
      `<span class="vg-ev-day">${esc(day)}</span><span class="vg-ev-line">${line ? "“" + esc(line) + "”" : esc(VGShared.nameOf(path))}</span></button>`).join("");
    const mine = l.s.id === id ? l.pa : l.pb, theirs = l.s.id === id ? l.pb : l.pa;
    const pas = mine && theirs ? `<div class="vg-pass"><div><span class="vg-ev-day">${esc(byId[id].name)}${mine[0] ? " § " + esc(mine[0]) : ""}</span><span class="vg-ev-line">${esc(mine[1])}</span></div>` +
      `<div><span class="vg-ev-day">${esc(byId[o].name)}${theirs[0] ? " § " + esc(theirs[0]) : ""}</span><span class="vg-ev-line">${esc(theirs[1])}</span></div></div>` : "";
    return `<div class="vg-sugg-wrap"><div class="vg-sugg"><button class="vg-item" data-id="${esc(o)}"><span class="vg-dot" style="background:${colorOf(byId[o].cluster)}"></span>
      <span class="vg-item-main">${label(o)}<span class="vg-item-sub">${esc(VGRules.whyWords(l.why))}</span></span></button>${acts}</div>` +
      (ev ? VGParts.more({ cls: "vg-evs", label: "From your daily notes", body: ev }) : "") +
      (pas ? VGParts.more({ cls: "vg-evs", label: "Where they meet (shared words)", body: pas }) : "") + `</div>`;
  }
  function renderSeriesSection(id, { s, k }) {
    const prev = s.notes[k - 1], next = s.notes[k + 1];
    const row = (other, rel) => other ? `<div class="vg-sugg"><button class="vg-item" data-id="${esc(other)}"><span class="vg-dot" style="background:${colorOf(byId[other].cluster)}"></span>
      <span class="vg-item-main">${label(other)}<span class="vg-item-sub">${rel}${nb[id].has(other) ? " · linked" : ""}</span></span></button>
      ${opts.linkNotes && !nb[id].has(other) ? `<span class="vg-sugg-acts"><button class="vg-btn vg-btn-sm" data-link="${esc(other)}" data-why="${rel} in the ${esc(s.name)} series">${icon("link", 13)} Link</button></span>` : ""}</div>` : "";
    return `<div class="vg-ins-sec"><div class="vg-ins-h">Series · ${esc(s.name)} <span class="vg-count">${k + 1} of ${s.notes.length}</span></div>${row(prev, "previous")}${row(next, "next")}</div>`;
  }
  function inspectGhost(n, box) {
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:${css("--vg-muted")}">Not written yet</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${esc(n.name)}</h2>
      <div class="vg-muted vg-ins-path">Linked from ${plural(n.from.length, "note")} — the links point at a note that doesn't exist.</div>
      <div class="vg-ins-actions">${opts.writeNote && n.creatable && !n.created ? `<button class="vg-btn vg-btn-primary" data-act="create">${icon("file", 14)} Create note</button>` : ""}
        ${n.created ? `<span class="vg-muted">Created in ${FOLDERS.inbox}</span>` : ""}${!n.creatable ? `<span class="vg-muted">The name has characters a file can't use — rename the links first.</span>` : ""}</div>
      <div class="vg-ins-sec"><div class="vg-ins-h">Linked from</div>${n.from.filter(id => byId[id]).map(id => noteRow(id)).join("")}</div>`;
    box.querySelector(".vg-ins-close").onclick = closeNote;
    const c = box.querySelector('[data-act="create"]');
    if (c) c.onclick = async () => {
      const md = `---\ncreated: ${today()}\n---\n# ${n.name}\n\n` +
        `${VGRules.createdFromLine(n.from.filter(id => byId[id]).map(id => byId[id].name))}\n\n`;
      try { await opts.writeNote(`${FOLDERS.inbox}/${safeName(n.name)}.md`, md, { mode: "create", open: true }); n.created = true; toast(`Created ${n.name} in ${FOLDERS.inbox}`, "ok"); select(n.id); dirty = true; }
      catch (e) { toast("Couldn't create the note", "warn"); }
    };
    wire(box); wireSheet(box);
  }
  function inspectPerson(n, box) {
    const notes = links.filter(l => l.kind === "person" && l.s.id === n.id).map(l => l.t.id), groups = {};
    notes.forEach(m => (groups[byId[m].cluster] = groups[byId[m].cluster] || []).push(m));
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:${css("--vg-person")}">Person</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${esc(n.name)}</h2>
      <div class="vg-muted vg-ins-path">${plural(notes.length, "linked note")} · named alongside topics in ${plural(n.mentions, "daily mention")}</div>
      <div class="vg-ins-actions vg-noteacts"></div>
      <div class="vg-ins-sec"><div class="vg-ins-h">Topics</div>${Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([c, ms]) =>
        groupHtml(c, ms, true)).join("")}</div>`;
    box.querySelector(".vg-ins-close").onclick = closeNote;
    noteActions(n, box.querySelector(".vg-noteacts"), ["open", "copy"]);
    wire(box); wireSheet(box);
  }
  // bottom-sheet handle (narrow panes): drag to resize, snap to peek / half / full, flick down to close
  function wireSheet(box) {
    const h = box.querySelector(".vg-sheet-handle"); if (!h) return;
    let start = null;
    h.onpointerdown = e => { if (!narrow()) return; h.setPointerCapture(e.pointerId); start = { y: e.clientY, h: box.offsetHeight }; box.classList.add("is-resizing"); };
    h.onpointermove = e => { if (!start) return; box.style.maxHeight = "none"; box.style.height = Math.max(60, Math.min(root.clientHeight * 0.95, start.h - (e.clientY - start.y))) + "px"; };
    h.onpointerup = e => {
      if (!start) return; box.classList.remove("is-resizing");
      const frac = box.offsetHeight / root.clientHeight; start = null;
      if (frac < 0.18) { box.style.height = ""; box.style.maxHeight = ""; st.multi ? clearMulti() : select(null); return; }
      const snap = [0.32, 0.55, 0.92].reduce((a, b) => Math.abs(b - frac) < Math.abs(a - frac) ? b : a);
      box.style.height = Math.round(root.clientHeight * snap) + "px";
    };
  }
  // Link writes "- [[other]] — <evidence>" into the selected note (plugin only); Dismiss records the
  // pair so the analysis never suggests it again. Either way the dashed edge goes away right here.
  // a link just written: the suggestion goes, the link is drawn (quiet: the caller says what happened)
  function noteLinked(id, other, quiet) {
    if (!byId[id] || !byId[other]) return;
    for (let i = links.length - 1; i >= 0; i--) { const l = links[i]; if (VGRules.isSuggestion(l) && ((l.s.id === id && l.t.id === other) || (l.s.id === other && l.t.id === id))) links.splice(i, 1); }
    if (!nb[id].has(other)) { links.push({ source: id, target: other, w: 1, kind: "link", s: byId[id], t: byId[other] }); nb[id].add(other); nb[other].add(id); }
    byId[id].age = 0;
    if (!quiet) rebuild(false);
  }
  async function actOnSuggestion(action, id, other, button, whyOverride) {
    const gap = links.find(l => VGRules.isSuggestion(l) && ((l.s.id === id && l.t.id === other) || (l.s.id === other && l.t.id === id)));
    button.disabled = true;
    try {
      if (action === "link") {
        // Write the Related line into the staler note: linking it is a touch, so it stops being stale
        const [from, to] = byId[other] && byId[id] && byId[other].age > byId[id].age ? [other, id] : [id, other];
        await opts.linkNotes(from, to, whyOverride || (gap ? gap.why : "suggested by Vault Graph"));
        if (byId[from]) byId[from].age = 0;
      }
      else await opts.dismissPair(id, other, gap ? gap.kind : "gap");
    } catch (err) { button.disabled = false; toast("That didn't work — see the notice", "warn"); return; }
    if (action === "link") noteLinked(id, other, true);
    else for (let i = links.length - 1; i >= 0; i--) if (links[i] === gap) links.splice(i, 1);
    toast(action === "link" ? `Linked ${byId[id].name} → ${byId[other].name}` : "Suggestion dismissed", "ok");
    actionDone();
    rebuild(false); select(id);
  }
  // Live sync (plugin): fresh vault data with the same notes patches this graph in place -- links, link counts,
  // unlinked/stale flags and map members -- so layout, orbits and selection stay put. Notes added or removed
  // return false and the host remounts instead.
  const LAYOUT_KEYS = new Set(["x", "y", "z", "vx", "vy", "vz", "fx", "fy", "bx", "by", "bz", "z0"]);
  function applyLive(D) {
    if (destroyed || !D || !D.nodes) return false;
    attnCache = null;
    const fresh = new Map(D.nodes.map(n => [n.id, n]));
    if (fresh.size !== DATA.nodes.length || DATA.nodes.some(n => !fresh.has(n.id))) return false;
    // what a patch can't express -- a wanted note written (its placeholder goes), a new map -- remounts from the new state
    const ids = xs => (xs || []).map(x => x.id).sort().join("|");
    if (ids(D.wanted) !== ids(DATA.wanted) || ids((D.mocs || []).filter(m => !m.nav)) !== ids(mocs)) return false;
    if (JSON.stringify(D.scenes || []) !== JSON.stringify(DATA.scenes || [])) return false;   // a scene block edited: its scene is rebuilt
    // topics are the frame everything else hangs on (names, colours, maps, gaps): a re-analysis that changed them, or moved
    // a note to another topic, remounts instead of patching notes onto the old topic list
    const topics = d => JSON.stringify([(d.clusters || []).map(c => [c.id, c.name, c.size]), d.gaps || [], d.pairs || []]);
    if (topics(D) !== topics(DATA) || DATA.nodes.some(n => (fresh.get(n.id).cluster ?? -1) !== (n.cluster ?? -1))) return false;
    DATA.nodes.forEach(n => { const f = fresh.get(n.id); if (n.age > 0 && f.age === 0) liveEdits.push({ id: n.id, t: performance.now() }); });   // edited just now
    if (liveEdits.length > 30) liveEdits.splice(0, liveEdits.length - 30);
    // every field the state carries (links, tasks, tags, age, references...); positions are the view's own
    DATA.nodes.forEach(n => { const f = fresh.get(n.id); for (const k in f) if (!LAYOUT_KEYS.has(k)) n[k] = f[k]; });
    saidUnlinked.length = 0; (D.said_unlinked || []).filter(([id]) => byId[id]).forEach(x => saidUnlinked.push(x));
    DATA.said_unlinked = D.said_unlinked; DATA.near_dupes = D.near_dupes;
    links.length = 0; linkGen++;
    D.links.forEach(l => { const s = byId[l.source], t = byId[l.target]; if (s && t) links.push({ ...l, s, t }); });
    nodes.forEach(n => nb[n.id].clear());
    links.forEach(l => { if (l.kind === "link") { nb[l.s.id].add(l.t.id); nb[l.t.id].add(l.s.id); } });
    Object.keys(peopleOf).forEach(k => delete peopleOf[k]);
    links.filter(l => l.kind === "person").forEach(l => (peopleOf[l.t.id] = peopleOf[l.t.id] || []).push(l.s.id));
    Object.keys(mocMembers).forEach(k => delete mocMembers[k]);
    links.filter(l => l.kind === "moc").forEach(l => (mocMembers[l.s.id] = mocMembers[l.s.id] || new Set()).add(l.t.id));
    (D.mocs || []).forEach(m => { const mine = mocs.find(x => x.id === m.id); if (mine) { mine.members = m.members; mine.missing = m.missing; } });
    countLeaves();
    DATA.live = D.live; healthCache.clear();
    if (D.journalHistory) { DATA.journalHistory = D.journalHistory; survivalLives = null; }   // a page built outside Obsidian carries its journals: the lenses read the new ones
    if (D.hq) DATA.hq = D.hq;
    rebuild(false);
    if (st.selected && byId[st.selected]) select(st.selected);   // its link list and suggestions are current again
    else if (st.body && isCosmos()) selectBody(st.body);
    if (!opts.compact) updateTodaySoon();
    renderToday(); refreshLens();   // an open lens shows the new state too
    libDrop();   // a library view was given the old data when it mounted: it mounts again from this
    return true;
  }
  function reveal(id) {
    if (isCosmos() && !st.paused) setPaused(true, true);   // hold still while you look
    const n = byId[id]; if (!n) return;
    const was = st.selected && st.noteFrame || frameNow();
    if (!baseVisible(n)) {
      st.hidden.delete(id); st.hiddenClusters.delete(n.cluster);
      if (n.isolated) { st.isolated = true; $(".vg-isolated").checked = true; }
      if (leafOf[id]) { st.leaves = false; $(".vg-leaves").checked = false; }
      if (n.ghost) setLayer("wanted", true);
      if (n.person) setLayer("people", true);
    }
    if (st.focusDist && !st.focusDist.has(id)) { st.focus = null; st.focusDist = null; $(".vg-focusbar:not(.vg-pathbar)").hidden = true; if (!neural()) cam.cx = cam.cy = cam.cz = 0; }
    closeDrawer(true);
    rebuild(false); select(id); setTimeout(() => { centreOn(id, neural() ? 1.8 : 2.5); was.to = frameNow().cam; st.noteFrame = was; }, 30);
  }
  function wire(el) {
    el.querySelectorAll("[data-id]").forEach(d => d.onclick = () => reveal(d.dataset.id));
    el.querySelectorAll("[data-open]").forEach(d => d.onclick = e => { e.stopPropagation(); if (opts.openNote) opts.openNote(d.dataset.open, e.ctrlKey || e.metaKey); });
  }
  // where the map is, or is on its way to: what a highlight or an opened note goes back to
  const frameNow = () => ({ view: st.view, fit: lastFit, turn: cam.turn, cam: Object.fromEntries(TWEEN_KEYS.map(k => [k, tween ? tween.to[k] : cam[k]])) });
  function returnTo(b) { lastFit = b.fit; cam.turn = b.turn; animateTo(b.cam, 400); }
  // closing a note (its ×, Escape, the back gesture) undoes what opening it did: the map row's lights, and the move to the note unless the person has moved the map since
  function closeNote() {
    const tied = st.highlightTied === st.selected, b = st.noteFrame, now = frameNow();
    select(null); st.noteFrame = null;
    if (tied) dismissHighlight();
    else if (b && b.view === st.view && TWEEN_KEYS.every(k => Math.abs(now.cam[k] - b.to[k]) <= 1e-3 * Math.max(1, Math.abs(b.to[k])))) returnTo(b);
  }
  // where the map was before something was lit up, so Clear and Escape can go back to it
  function setHighlight(set, labelText) { if (set && !st.highlight) st.beforeLit = frameNow(); st.highlight = set; st.highlightLabel = labelText; if (isCosmos() && set && !st.paused) setPaused(true, true); renderStatus(); dirty = true; kick(); }
  // the person's Clear and Escape: put the lights out and, if lighting them up reframed the map, return to where it was
  function dismissHighlight() { const b = st.beforeLit; clearHighlight(); if (b && b.view === st.view && b.fit !== lastFit) returnTo(b); }
  function clearHighlight() { st.beforeLit = null; st.highlightTied = null; if (st.autoPaused && !st.selected) setPaused(false); st.highlight = null; st.highlightLabel = null; markLists(); renderStatus(); dirty = true; kick(); }
  function focusClusters(ids) {
    ids.forEach(c => st.hiddenClusters.delete(c));
    closeDrawer();
    rebuild(false);
    setHighlight(new Set(nodes.filter(n => ids.includes(n.cluster)).map(n => n.id)), ids.map(clusterName).join(" ↔ "));
    const lit = st.highlight;   // the framing outlives the highlight (a resize re-fits after it's cleared)
    select(null); fit(n => lit.has(n.id)); markLists(ids);
  }
  function markLists(ids) {
    ids = ids || [];
    $$(".vg-cluster").forEach(e => e.classList.toggle("is-on", ids.length === 1 && ids[0] == e.dataset.c));
    $$(".vg-gap").forEach(e => e.classList.toggle("is-on", ids.length === 2 && e.dataset.a == ids[0] && e.dataset.b == ids[1]));
  }

  // ---------------------------------------------------------------- writing notes (plugin only)
  const MARK = "%% vault-graph:generated — edit above this line; everything below is regenerated %%";
  const membersOf = c => topicNotes(c).sort(byInfluence);
  async function write(path, md, mode, what) {
    try { const p = await opts.writeNote(path, md, { mode, open: true }); toast(`${what}: ${VGShared.baseOf(p || path)}`, "ok"); actionDone(); }
    catch (e) { toast(`Couldn't write the ${what.toLowerCase()}`, "warn"); }
  }
  function writeHub(c) {
    const ms = membersOf(c), name = clusterName(c);
    const bridges = ms.filter(n => [...nb[n.id]].some(m => byId[m].cluster !== c && byId[m].cluster >= 0)).slice(0, 12);
    const md = `---\ntags:\n  - meta/hub\nupdated: ${today()}\n---\n# ${name} Hub\n\n` +
      `Topic as of ${DATA.date} (${plural(ms.length, "note")}).\n\n${MARK}\n\n` +
      `## Core\n${ms.slice(0, 6).map(n => `- ${mdLink(n.id)}`).join("\n")}\n\n` +
      (bridges.length ? `## Bridges to other topics\n${bridges.map(n => `- ${mdLink(n.id)} — also links ${[...new Set([...nb[n.id]].map(m => byId[m].cluster).filter(x => x !== c && x >= 0))].map(clusterName).join(", ")}`).join("\n")}\n\n` : "") +
      `## All notes\n${ms.map(n => `- ${mdLink(n.id)}`).join("\n")}\n`;
    write(`${FOLDERS.inbox}/${safeName(name)} Hub.md`, md, "regen", "Map");
  }
  function writeBridge(a, b) {
    const A = clusterName(a), B = clusterName(b), ma = membersOf(a).slice(0, 5), mb = membersOf(b).slice(0, 5);
    const pairs = links.filter(l => VGRules.isSuggestion(l) && ((l.s.cluster === a && l.t.cluster === b) || (l.s.cluster === b && l.t.cluster === a)));
    const g = DATA.gaps.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    const md = `---\ncreated: ${today()}\n---\n# Bridge — ${A} ↔ ${B}\n\n` +
      `> Drafted by Vault Graph on ${today()}. These topics come up together in your daily notes${g ? ` (${g.comentions} co-mentions)` : ""} but barely link` +
      `${g ? ` (${plural(g.links, "link")})` : ""}. Fill this in, then link it from both sides.\n\n` +
      `## ${A}\n${ma.map(n => `- ${mdLink(n.id)}`).join("\n")}\n\n## ${B}\n${mb.map(n => `- ${mdLink(n.id)}`).join("\n")}\n\n` +
      (pairs.length ? `## Where they already meet\n${pairs.slice(0, 6).map(l => `- ${mdLink(l.s.id)} ↔ ${mdLink(l.t.id)} — ${l.why}` +
        ((l.ev || []).find(e => e[2]) ? `\n  - e.g. ${(l.ev.find(e => e[2]))[0]}: “${(l.ev.find(e => e[2]))[2]}”` : "")).join("\n")}\n\n` : "") +
      `## Questions\n- How does ${A} depend on ${B}, or the other way round?\n- Which decisions in one changed the other?\n` +
      `- What would break in ${B} if ${A} changed?\n- Is there a process or person that already connects them?\n\n## Notes\n\n`;
    write(`${FOLDERS.inbox}/Bridge — ${safeName(A)} ↔ ${safeName(B)}.md`, md, "create", "Bridge note");
  }
  function writeNeighbourhoodMap(id) {
    const depth = Math.max(2, st.focusDepth), dist = new Map([[id, 0]]), via = new Map(), queue = [id];
    while (queue.length) { const v = queue.shift(), d = dist.get(v); if (d >= depth) continue; nb[v].forEach(m => { if (!dist.has(m)) { dist.set(m, d + 1); via.set(m, v); queue.push(m); } }); }
    const rings = {}; dist.forEach((d, m) => { if (d) (rings[d] = rings[d] || []).push(m); });
    const md = `---\ncreated: ${today()}\n---\n# Map — ${byId[id].name}\n\n> Neighbourhood of ${mdLink(id)} within ${depth} links, from Vault Graph (${DATA.date}).\n\n` +
      Object.entries(rings).map(([d, ms]) => `## ${d} link${d > 1 ? "s" : ""} away (${ms.length})\n` +
        ms.sort((x, y) => byId[y].bc - byId[x].bc).map(m => `- ${mdLink(m)}${d > 1 ? ` — via ${mdLink(via.get(m))}` : ""}`).join("\n")).join("\n\n") + "\n";
    write(`${FOLDERS.inbox}/Map — ${safeName(byId[id].name)}.md`, md, "regen", "Map note");
  }
  function writeMap(ids, title) {
    const groups = {}; ids.forEach(id => (groups[byId[id].cluster] = groups[byId[id].cluster] || []).push(id));
    const md = `---\ncreated: ${today()}\n---\n# Map — ${title} ${today()}\n\n` + Object.entries(groups).map(([c, ms]) => `## ${clusterName(+c)}\n${ms.map(m => `- ${mdLink(m)}`).join("\n")}`).join("\n\n") + "\n";
    write(`${FOLDERS.inbox}/Map — ${title} ${today()}.md`, md, "create", "Map");
  }
  // What is on screen as a PNG: the library's canvas when its picture is up (the plugin's own is hidden then), else this one.
  async function picture() {
    draw(performance.now());
    if (libShown() && LIBV.handle) return (await fetch(LIBV.handle.snapshot())).blob();
    return new Promise(res => cv.toBlob(res, "image/png"));
  }
  async function saveImage() {
    const blob = await picture();
    if (!blob) { toast("Couldn't capture the image", "warn"); return; }
    const name = `Vault Graph ${today()} ${new Date().toTimeString().slice(0, 5).replace(":", "")}.png`;
    if (opts.saveBinary) {
      try { const p = await opts.saveBinary(`${VGRules.folders.attachments}/${name}`, await blob.arrayBuffer()); toast(`Saved ${VGShared.baseOf(p || name)}`, "ok"); } catch (e) { toast("Couldn't save the image", "warn"); }
    } else {
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  }
  $(".vg-png").onclick = saveImage;
  $(".vg-tourbtn").onclick = () => { closeDrawer(); startTour(); };
  $(".vg-keysbtn").onclick = () => showKeys();
  $$("[data-dim]").forEach(b => b.onclick = () => setDim(b.dataset.dim));


