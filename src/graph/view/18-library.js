  // ---------------------------------------------------------------- the graphs library's views, hosted
  // A view from the graphs in views/ (built into this file by build.js) draws on its own canvas laid over the
  // plugin's. This is the one host side of it: the data, the selection and the theme go in, and what it asks for comes back (a
  // note opened, the stat line, the Today strip, the actions it names). It is used two ways: a scene that is only the
  // library's (src/graph/scenes/library.js, lib: true), and the 3D of a view whose 2D the plugin draws (deep: { view, inputs(), ownPlaces: true when the scene sets where notes go }).
  const LIBV = { host: null, key: null, handle: null, selected: undefined, size: "", marked: undefined, left: null, live: undefined, turn: null, again: false, clocks: {} };   // clocks: paused or not and how fast, for each view that moves
  function libDrop() { const h = LIBV.handle; if (h) { if (h.play) LIBV.clocks[h.view] = h.play.state(); h.dispose(); } LIBV.handle = null; LIBV.key = null; }   // the next draw mounts the library view again
  // mounts it again where it is: the same angle, and the picked note in the middle
  function libAgain() { LIBV.turn = LIBV.handle.keep(); LIBV.again = true; libDrop(); }
  // The browser took the view's 3D away. It usually gives it back; when it hasn't, the view is mounted again on a new canvas.
  const LOST_WAIT = 2000;   // ms to wait for a lost context to be given back
  function libLost(e) {
    const was = LIBV.handle;
    setTimeout(() => { if (destroyed || LIBV.handle !== was || !e.target.getContext("webgl2").isContextLost()) return; libAgain(); dirty = true; kick(); }, LOST_WAIT);
  }
  function libHide() {
    if (!LIBV.host || LIBV.host.hidden) return;
    LIBV.host.hidden = true; root.classList.remove("has-lib"); cv.style.visibility = ""; LIBV.key = null;   // the library's canvas stays mounted: the next visit starts where this one stopped
    if (sceneStat.text === LIBV.said) setSceneStat("");   // the count line stops quoting a picture that is gone
    renderLegend(); renderToday(); syncViewHelp();   // all three follow the picture on screen
  }
  // A view whose 3D is a scene from the graphs library (deep: { view, inputs() }): 3D lays that scene over the canvas, where a
  // drag turns it. 2D is the plugin's own flat picture.
  // when(): what it needs of the moment; the plugin's own 3D is drawn otherwise (Neural's other looks, a traced path, a time-lapse).
  const deepOf = (v = st.view) => { const d = VIEWS[v]; return d && d.deep && (d.deep.when ? d.deep.when() : st.angles[v] === "tilt3d") && hasWebGL() ? d.deep : null; };
  const libShown = () => !!((SCENES[st.view] && SCENES[st.view].lib) || deepOf());   // the picture on screen is the library's
  // Can this view play a time-lapse? The plugin's own can, by drawing fewer notes; a library view says so itself (VIEWS' time).
  const canTime = (v = st.view) => { const d = SCENES[v], deep = deepOf(v), own = deep ? deep.view : d && (d.lib === true ? v : d.lib);   // lib names the picture where its key differs from the tab's
    return !(d && d.game) && (!own || VaultGraphViews.VIEWS.some(x => x.id === own && x.time)); };
  // what a library view leaves out at this point of the time-lapse: the notes not shown yet, and the journal days after its date
  const notYet = () => { const s = DATA.strand, day = st.timeAt || "";
    return [...nodes.filter(n => !replay.shown.has(n.id)).map(n => n.id), ...(s && s.paths ? s.paths.filter((p, i) => s.days[i] > day && !byId[p]) : [])]; };
  // a view mounted part way through a time-lapse is built from the whole vault, like any other, and then leaves notes out
  const ofNow = inputs => (!replay ? inputs() : asToday(() => {
    if (!(SCENES[st.view] || {}).layout) return inputs();   // nothing to lay out again (Neural's places are kept)
    const was = mapCache[st.view];
    try { mapCache[st.view] = SCENES[st.view].layout(geography()); return inputs(); }
    finally { mapCache[st.view] = was; }
  }));
  // runs f as if no time-lapse were open
  function asToday(f) {
    const was = { replay, at: st.timeAt };
    replay = null; st.timeAt = null;
    try { return f(); } finally { replay = was.replay; st.timeAt = was.at; }
  }
  // what is wrong with a marked note and what fixes it: the same problems and actions as the note's own panel (VGActions.problems)
  const libProblem = id => {
    const n = byId[id]; if (!n) return null;
    const c = actionCtx(), list = VGActions.attention(n, c);
    return { why: list.map(p => p.text).join(". "),
      fixes: [...new Set(list.map(p => p.fix))].filter(f => f && f.key !== "open").map(f => ({ label: f.label(n, c), title: f.title(n, c), run: e => VGActions.run(f, n, c, e) })) };
  };
  const libTheme = () => ({ bg: css("--vg-bg") || undefined, fg: css("--vg-fg") || undefined, muted: css("--vg-muted") || undefined, accent: css("--vg-accent") || undefined, line: css("--vg-line") || undefined, raised: css("--vg-raised") || undefined, font: css("--font-interface") || undefined, palette: PALETTE });
  // a note the library names: the shared detail when it is in the graph, the note itself otherwise (a journal day)
  const libOpen = id => { if (byId[id]) select(id); else if (opts.openNote) opts.openNote(id, false); };
  // Simulated links (Slime mould): Add goes through the one Link action every surface uses (confirmation, write into the staler
  // note's Related section, log, undo); Decline is only remembered, so nothing is written.
  // Declines are dismissed pairs: in the plugin they go through opts.dismissPair, so they are written to the vault, follow the notes
  // when they move and reach every device; a page with no plugin keeps them on this device (localStorage). Handed back as inputs.declined.
  const DECLINED_KEY = "vg-declined-links", declinedLinks = new Set();
  try { for (const k of JSON.parse(localStorage.getItem(DECLINED_KEY) || "[]")) declinedLinks.add(k); } catch (e) { /* none kept */ }
  const declinedList = () => [...(opts.dismissedPairs ? opts.dismissedPairs().map(p => ({ from: p.a, to: p.b })) : []), ...[...declinedLinks].map(k => { const [from, to] = k.split(" > "); return { from, to }; })];
  const declineLink = (from, to) => { if (opts.dismissPair) return opts.dismissPair(from, to, "slime"); declinedLinks.add(from + " > " + to); try { localStorage.setItem(DECLINED_KEY, JSON.stringify([...declinedLinks])); } catch (e) { /* nothing to keep it in */ } };
  const LIB_ACTIONS = {
    // the City's looks (Day / Night, the town plan and what height shows): keep the choice, then mount it again, turned as it was
    look: d => setTimeout(() => { if (destroyed || !LIBV.handle || LIBV.handle.view !== "city") return; st.cityNight = !!(d && d.night); if (d && d.plan) st.cityPlan = d.plan; if (d && d.height) st.cityHeight = d.height; libAgain(); renderLegend(); persistSoon(); dirty = true; kick(); }),
    graph: () => setView("2d"), triage: () => startTriage(),
    "add-link": d => { if (d && d.from && d.to) VGActions.runToday({ kind: "link", from: d.from, to: d.to, names: [VGShared.nameOf(d.from), VGShared.nameOf(d.to)], title: "Link " + VGShared.nameOf(d.from) + " to " + VGShared.nameOf(d.to), why: "suggested by the slime mould simulation" }, actionCtx(), null); },
    "decline-link": async d => { if (d && d.from && d.to) { await declineLink(d.from, d.to); if (LIBV.handle) LIBV.handle.update({ declined: declinedList() }); } },
  };
  // how tall the library's own hint and buttons are, which wrap on a narrow pane: what the plugin stands above them reads it as --vg-lib-row
  function libRow() {
    return watch("ResizeObserver", () => { const el = LIBV.host.querySelector(".vgv-controls"); if (el && el.offsetHeight) root.style.setProperty("--vg-lib-row", el.offsetHeight + "px"); }, LIBV.host);
  }
  // Mount the library's view for `key` (once, and again when the data it was built from changed), show it, keep it level
  // with the pane and with the selection, and put its stat line in the status. inputs() is what the view takes beyond the data.
  // made(): what the picture was built from, as a key; when it is another one, the view is mounted again, turned as it was.
  function libDraw(key, libView, inputs, remounted, live, made) {
    if (made && LIBV.handle && LIBV.handle.view === libView && LIBV.made !== made()) libAgain();
    if (made) LIBV.made = made();
    if (!LIBV.host) { LIBV.host = document.createElement("div"); LIBV.host.className = "vg-lib"; wrap.insertBefore(LIBV.host, wrap.firstChild); LIBV.host.addEventListener("webglcontextlost", libLost, true); LIBV.row = libRow(); }
    const arrived = LIBV.key !== key;
    if (arrived) {
      if (LIBV.handle && LIBV.handle.view !== libView) libDrop();
      if (!LIBV.handle) {
        LIBV.host.innerHTML = ""; DATA.nodes.forEach(n => { n.record = isRecord(n); });   // the vault's own rule for records, so stale means one thing
        LIBV.handle = VaultGraphViews.mountViews(LIBV.host, { view: libView, data: DATA, inputs: ofNow(inputs), onOpen: libOpen, onAction: (a, d) => (LIB_ACTIONS[a] || (() => {}))(d), onTilt: on => setDim(on ? "3d" : "2d"), theme: libTheme(), motion: true });
        if (LIBV.row) { LIBV.row.disconnect(); LIBV.row.observe(LIBV.host.querySelector(".vgv-controls")); }   // this picture's row, not the last one's
        if (LIBV.handle.play && LIBV.clocks[libView]) LIBV.handle.play.set(LIBV.clocks[libView]);
        LIBV.selected = undefined; LIBV.size = ""; LIBV.marked = undefined; LIBV.lit = null; LIBV.left = null; LIBV.hid = false; LIBV.live = replay || !live ? undefined : live();   // part way through a time-lapse it is mounted as of today (ofNow)
      }
      LIBV.key = key; LIBV.host.hidden = false; root.classList.add("has-lib"); LIBV.tilted = undefined;
    }
    // The 2D/3D switch drives the library's picture. A view that is only the library's is lifted or laid flat by it; a scene
    // that is another view's 3D is always lifted. A view's own Tilt or
    // Flat button comes back through onTilt and moves the switch.
    const tilt = !!deepOf() || spaceOn(st.view);
    if (tilt !== LIBV.tilted) { LIBV.tilted = tilt; LIBV.handle.tilt(tilt); }
    cv.style.visibility = "hidden";   // the plugin's canvas has nothing to show under the library's
    const size = W + "x" + H;
    if (size !== LIBV.size) {
      LIBV.size = size; LIBV.handle.resize();
      // a view built for the pane's old shape (the Heat clock's dials, side by side or stacked) is mounted again; once, never in a loop
      if (!remounted && !LIBV.handle.fits()) { libAgain(); return libDraw(key, libView, inputs, true, live, made); }
    }
    // the same rings as the plugin's own views (drawAttention), drawn by the library over its notes; attentionOf() is a new Map whenever the notes change
    const want = st.layers.attention ? attentionOf() : null;
    if (want !== LIBV.marked) { LIBV.marked = want; LIBV.handle.mark(want, "needs attention", libProblem); }
    // what is lit here (a search, a report's Show, the health overlays, a chain of links) glows in the picture too. The sets are
    // made anew when they change; the overlays' is worked out, so it is told apart by what went into it.
    const lit = st.path || st.highlight || (st.overlays.size ? [...st.overlays].join() + "|" + active.length : null);
    if (lit !== LIBV.lit) { LIBV.lit = lit; LIBV.handle.light(st.path ? st.path.set : marked()); }
    // a picture that is another one each week (Weather) is worked out again when the time-lapse reaches the next
    if (live && live() !== LIBV.live) { LIBV.live = live(); LIBV.handle.update((SCENES[st.view] || {}).layout ? inputs() : ofNow(inputs)); }
    // a time-lapse leaves out what wasn't there yet; the point in time is the count of notes shown so far
    const past = replay && replay.k < replay.order.length ? replay.k : null;
    const left = past + "|" + filterKey + [...st.hiddenClusters];
    if (left !== LIBV.left) { LIBV.left = left; const out = [...filteredOut(), ...(past === null ? [] : notYet())]; if (out.length || LIBV.hid) LIBV.handle.hide(out.length ? out : null); LIBV.hid = out.length > 0; }   // a picture that has nothing left out is not told so
    if (LIBV.turn) { LIBV.handle.turn(LIBV.turn); LIBV.turn = null; }
    if (st.selected !== LIBV.selected) {
      const first = LIBV.selected === undefined && !LIBV.again; LIBV.selected = st.selected; LIBV.handle.update({ selected: st.selected || null });
      // the picture goes to a note as it is picked, wherever it was picked, and back to the angle it had once nothing is; not
      // on arrival, where the whole view comes first
      if (!first) { if (st.selected) libFocus(st.selected); else LIBV.handle.back(); } }
    LIBV.again = false;
    // the bar takes the place of the view's own buttons and hint, and its count that of the stat line, which speaks of today
    LIBV.host.classList.toggle("is-lapse", !!replay);
    LIBV.said = replay ? "" : LIBV.handle.stat();
    setSceneStat(LIBV.said);
    if (arrived) { renderLegend(); renderToday(); syncViewHelp(); }   // all three follow the library's picture once it is up
  }
  // brings a note to the middle of the part of the picture no panel covers; false when the view doesn't show it
  function libFocus(id) { const v = visibleCentre(); return LIBV.handle.focus(id, v.x !== W / 2 || v.y !== H / 2 ? v : null); }
  const libToday = () => (LIBV.handle && LIBV.key === st.view ? LIBV.handle.today() : null);
  const libLeave = () => !!(LIBV.handle && LIBV.key === st.view && !LIBV.host.hidden && LIBV.handle.leave());   // steps out of a place the camera stands in (City's street)
  const libApi = () => ({ handle: () => LIBV.handle, host: () => LIBV.host, hidden: () => !LIBV.host || LIBV.host.hidden, drop: libDrop });
