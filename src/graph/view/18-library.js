  // ---------------------------------------------------------------- the graphs library's views, hosted
  // A view from the graphs in views/ (built into this file by build.js) draws on its own canvas laid over the
  // plugin's. This is the one host side of it: the data, the selection and the theme go in, and what it asks for comes back (a
  // note opened, the stat line, the Today strip, the actions it names). It is used two ways: a scene that is only the
  // library's (src/graph/scenes/library.js, lib: true), and the 3D of a view whose 2D the plugin draws (deep: { view, inputs() }).
  const LIBV = { host: null, key: null, handle: null, selected: undefined, size: "", marked: undefined, turn: null, again: false };
  function libDrop() { if (LIBV.handle) LIBV.handle.dispose(); LIBV.handle = null; LIBV.key = null; }   // the next draw mounts the library view again
  // mounts it again where it is: the same angle, and the picked note in the middle
  function libAgain() { LIBV.turn = LIBV.handle.keep(); LIBV.again = true; libDrop(); }
  function libHide() {
    if (!LIBV.host || LIBV.host.hidden) return;
    LIBV.host.hidden = true; cv.style.visibility = ""; LIBV.key = null;   // the library's canvas stays mounted: the next visit starts where this one stopped
    renderLegend(); renderToday(); syncViewHelp();   // all three follow the picture on screen
  }
  // A view whose 3D is a scene from the graphs library (deep: { view, inputs() }): 3D lays that scene over the canvas, where a
  // drag turns it. 2D is the plugin's own flat picture, and so is a Time-lapse (the library's scene has no dates to play).
  const deepOf = (v = st.view) => { const d = SCENES[v]; return d && d.deep && st.angles[v] === "tilt3d" && !replay && GL.ok() ? d.deep : null; };
  const libShown = () => !!((SCENES[st.view] && SCENES[st.view].lib) || deepOf());   // the picture on screen is the library's
  const libTheme = () => ({ bg: css("--vg-bg") || undefined, fg: css("--vg-fg") || undefined, muted: css("--vg-muted") || undefined, accent: css("--vg-accent") || undefined, palette: PALETTE });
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
    // the City's looks (Day / Night and the town plan): keep the choice, then mount it again, turned as it was
    look: d => setTimeout(() => { if (destroyed || !LIBV.handle || LIBV.handle.view !== "city") return; st.cityNight = !!(d && d.night); if (d && d.plan) st.cityPlan = d.plan; libAgain(); renderLegend(); persistSoon(); dirty = true; kick(); }),
    graph: () => setView("2d"), "guide-scan": () => openLens("guide"), triage: () => startTriage(),
    "add-link": d => { if (d && d.from && d.to) VGActions.runToday({ kind: "link", from: d.from, to: d.to, names: [VGShared.nameOf(d.from), VGShared.nameOf(d.to)], title: "Link " + VGShared.nameOf(d.from) + " to " + VGShared.nameOf(d.to), why: "suggested by the slime mould simulation" }, actionCtx(), null); },
    "decline-link": async d => { if (d && d.from && d.to) { await declineLink(d.from, d.to); if (LIBV.handle) LIBV.handle.update({ declined: declinedList() }); } },
  };
  // Mount the library's view for `key` (once, and again when the data it was built from changed), show it, keep it level
  // with the pane and with the selection, and put its stat line in the status. inputs() is what the view takes beyond the data.
  function libDraw(key, libView, inputs, remounted) {
    if (!LIBV.host) { LIBV.host = document.createElement("div"); LIBV.host.className = "vg-lib"; wrap.insertBefore(LIBV.host, wrap.firstChild); }
    const arrived = LIBV.key !== key;
    if (arrived) {
      if (LIBV.handle && LIBV.handle.view !== libView) libDrop();
      if (!LIBV.handle) {
        LIBV.host.innerHTML = "";
        LIBV.handle = VaultGraphViews.mountViews(LIBV.host, { view: libView, data: DATA, inputs: inputs(), onOpen: libOpen, onAction: (a, d) => (LIB_ACTIONS[a] || (() => {}))(d), onTilt: on => setDim(on ? "3d" : "2d"), theme: libTheme(), motion: true });
        LIBV.selected = undefined; LIBV.size = ""; LIBV.marked = undefined;
      }
      LIBV.key = key; LIBV.host.hidden = false; LIBV.tilted = undefined;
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
      if (!remounted && !LIBV.handle.fits()) { libAgain(); return libDraw(key, libView, inputs, true); }
    }
    // the same rings as the plugin's own views (drawAttention), drawn by the library over its notes; attentionOf() is a new Map whenever the notes change
    const want = st.layers.attention ? attentionOf() : null;
    if (want !== LIBV.marked) { LIBV.marked = want; LIBV.handle.mark(want, "needs attention"); }
    if (LIBV.turn) { LIBV.handle.turn(LIBV.turn); LIBV.turn = null; }
    if (st.selected !== LIBV.selected) {
      const first = LIBV.selected === undefined && !LIBV.again; LIBV.selected = st.selected; LIBV.handle.update({ selected: st.selected || null });
      // the picture goes to a note as it is picked, wherever it was picked, and back to the angle it had once nothing is; not
      // on arrival, where the whole view comes first
      if (!first) { if (st.selected) libFocus(st.selected); else LIBV.handle.back(); } }
    LIBV.again = false;
    setSceneStat(LIBV.handle.stat());
    if (arrived) { renderLegend(); renderToday(); syncViewHelp(); }   // all three follow the library's picture once it is up
  }
  // brings a note to the middle of the part of the picture no panel covers; false when the view doesn't show it
  function libFocus(id) { const v = visibleCentre(); return LIBV.handle.focus(id, v.x !== W / 2 || v.y !== H / 2 ? v : null); }
  const libToday = () => (LIBV.handle && LIBV.key === st.view ? LIBV.handle.today() : null);
  const libApi = () => ({ handle: () => LIBV.handle, host: () => LIBV.host, hidden: () => !LIBV.host || LIBV.host.hidden, drop: libDrop });
