  // ---------------------------------------------------------------- map views: terrain, city
  // Each lays the notes out once on a flat plane (no physics) and draws its own picture. Drawn notes go into P
  // with a screen spot and radius, so hover, click, search, the inspector, lenses and replay keep working.
  // ---------------------------------------------------------------- every view, defined once
  // VIEWS is the one list of what a person can open: a graph ("2d"), a map or scene ("weather", "dungeon"), a report beside the
  // picture ("lens:stale"). Each is defined in one call, view(key, { kind, name, icon, hint, menu, ... }), and everything that
  // names, lists, groups or opens a view reads it from here: the picker and its groups, the button, saved-view names, the legend,
  // the today strip, the first-time toast, the frame rate. SCENES (the maps) and LENSES (the reports) hold the same objects by
  // kind. A test fails on a second table of view names, icons or groups (tests/test_rules.js).
  const VIEWS = {};
  function view(key, def) { return VIEWS[key] = { icon: "grid", ...def }; }   // no field of its own beside the definition's: a scene has a key() already
  // the picker's groups, in order: a view says which it's in (menu); within one, views come in the order they're defined.
  // A view with no menu lands in "More".
  const VIEW_MENUS = [["see", "Whole vault"], ["reports", "Reports"], ["play", "Play"]];
  // A view merged into another (the library's table): its name, wherever it was kept or linked, opens the replacement with
  // the look it had.
  function nowView(v) {
    const old = VaultGraphViews.RETIRED[v];
    if (!old) return v;
    // a city already built with the other look is mounted again
    if (old.inputs.night != null && old.inputs.night !== st.cityNight) { st.cityNight = old.inputs.night; libDrop(); LIBV.key = null; dirty = true; kick(); }
    return old.view;
  }
  const canvasView = v => !!VIEWS[v] && VIEWS[v].kind !== "lens";   // drawn on the canvas, so st.view can hold it
  const viewName = v => (VIEWS[v] ? VIEWS[v].short || VIEWS[v].name : v);
  // the graphs' today strip: the biggest gap between two topics
  const gapToday = () => { const g = shownGaps()[0];
    return g ? { text: `Gap: ${clusterName(g.a)} ↔ ${clusterName(g.b)} · ${VGShared.gapWhy(g)}`, label: "Show both topics", run: () => focusClusters([g.a, g.b]), title: VGShared.GAP_RANK } : null; };
  view("2d", { kind: "graph", inDepth: "3d", name: "Graph", icon: "hub", menu: "see", hint: "Notes and links: topics, most connecting notes and gaps", today: gapToday });
  view("3d", { kind: "graph", name: "Graph in 3D", icon: "layers", menu: "see", hint: "The same graph in depth; drag to turn it", today: gapToday });
  // What a view is for, in one sentence, is written once, in the library: the menu says it (hint), the picture says it under its
  // count, and a flat map, which has no such line, says it when first opened.
  const goalOf = key => { const v = VaultGraphViews.VIEWS.find(x => x.id === key); return v ? v.goal : ""; };
  let brainMade = null;
  // Neural's 3D is the library's brain, in the colours picked, with the notes picked out lit in it; a time-lapse plays in it too. 2D and
  // a page without WebGL are the plugin's own drawing.
  view("neural", { kind: "graph", name: "Neural", icon: "brain", menu: "see", hint: goalOf("neural"), today: gapToday,
    deep: { view: "neural", inputs: () => ({ brain: { ...brainShown(), ...brainTint() }, lit: brainLit() }), // a time-lapse leaves notes out of the brain that is up (hide); it is not built again at each step
      made: () => (replay && brainMade ? brainMade : (brainMade = brainKey() + ":" + st.colorBy)),
      live: () => JSON.stringify(brainLit()), when: () => st.angles.neural !== "flat" && !opts.compact } });
  view("cosmos", { kind: "graph", inDepth: "cosmos3d", name: "Cosmos", icon: "orbit", menu: "see", hint: "Maps become stars; place planets and fly between them",
    fit: n => !n.ghost && !n.isolated });
  // ---------------------------------------------------------------- scene registry
  // A scene registers everything about itself in one call, in its own file (src/graph/scenes/*.js, put here by
  // the build): scene(key, { name, icon, hint, menu, toast, layout(geo) -> { pos: Map(id -> [x, y]), ... }, draw(now), fps,
  // press(phase, x, y) -> true (takes a drag off the notes, e.g. painting),
  // pointer(phase, event, x, y) -> true, wheel(event), escape() -> true, game: true (a game owns the canvas: raw pointers, keeps
  // running under reduced motion, no time-lapse),
  // fit(n) -> bool (what "fit" frames), lit(id) -> Set|null (what selecting a note lights), legend(item) -> html (not with lib: the library draws its own key),
  // today() -> { text, label, run } | null }. Everything else reads it (names, picker tiles, layouts, drawing, animation,
  // legend, today strip, toast), so a new scene touches no other code. The five maps below are scenes like any other.
  const SCENES = {};
  function scene(key, def) { SCENES[key] = view(key, { kind: "map", hint: goalOf(def.lib && def.lib !== true ? def.lib : key), ...def }); }
  scene("weather", { name: "Weather", icon: "cloud", menu: "see",
    // 3D is the library's Weather: this same pressure as land under a sky. live: it is worked out again as a time-lapse reaches another week.
    deep: { view: "weather", live: () => mapCache.weather.weeks, inputs: () => ({ weather: weatherShown() }) },
    layout: geo => weatherLayout(geo), draw: now => drawWeather(now),
    legend: item => item("<b style='color:#b91c1c'>L</b>", "low = named more than usual in daily notes") + item("<b style='color:#1d4ed8'>H</b>", "high = named less than usual") + item("⛈", "storm = jumped this week") + item("<i class='vg-lg-line' style='border-color:#dc2626'></i>", "front = two topics named in the same daily notes"),
    today() { const t = mapCache.weather && topBy(mapCache.weather.tops, x => x.a);
      return t && t.a > 0.35 ? { text: `${clusterName(t.c)} is ${t.ratio.toFixed(1)}× busier than usual in your daily notes${t.storm ? " (storm this week)" : ""}`, label: mocOf[t.c] && opts.openNote ? "Open its map" : "Show topic",
        run: () => mocOf[t.c] && opts.openNote ? opts.openNote(mocOf[t.c].id, false) : focusClusters([t.c]) } : null; } });
  scene("foodweb", { name: "Food web", icon: "leaf", menu: "see",
    // 3D is the library's layers in space. Levels come from the direction of the written links, through one converter
    // (webForViews); with no host index (the test page) no link has a direction, so every note sits at level 1.
    deep: { view: "foodweb", ownPlaces: true, inputs: () => ({ web: VGScience.webForViews(directedNotes() || VGScience.directedGraph(sciNotes().map(n => n.id), [])), keystones: Object.fromEntries(keystones().map(x => [x.n.id, x.deps])) }) },
    layout: geo => foodwebLayout(geo), draw: now => drawFoodweb(now),
    legend: item => item("↑", "bottom = other notes link to it, top = it links to others") + item("<b style='color:#f87171'>◯</b>", `red ring = not edited in ${Q.stale_days}+ days, and 3 or more notes depend on it`),
    today() { const ks = keystones(), x = ks[0];
      return x ? { text: `Relied on and stale: ${x.n.name} · ${x.deps} notes depend on it, unchanged for ${x.n.age} days (${ks.length} like it)`, label: "Review", run: () => { reveal(x.n.id); } } : null; } });
  /*@scenes*/
  const mapView = () => !!SCENES[st.view];
  let geoCache = null, mapCache = {}, impMax = null;
  // how much the vault leans on a note, 0-1 (links in, daily mentions, influence)
  // One measure everywhere (City, Terrain, the Important-but-stale lens): links in, daily mentions,
  // influence, and recent mentions
  const importance = n => {
    if (!impMax) { const ns = nodes.filter(m => !special(m) && !m.ghost), mx = f => Math.max(1e-9, ...ns.map(f));
      impMax = { i: mx(m => Math.log1p(m.inlinks || 0)), m: mx(m => Math.log1p(m.mentions || 0)), b: mx(m => m.bc || 0),
        r: mx(m => Math.log1p(m.recent || 0)) }; }
    return 0.4 * Math.log1p(n.inlinks || 0) / impMax.i + 0.3 * Math.log1p(n.mentions || 0) / impMax.m + 0.2 * (n.bc || 0) / impMax.b
      + 0.1 * Math.log1p(n.recent || 0) / impMax.r;
  };
  // Where notes sit on the familiar 2D map (saved layout, or the 2D view just left); topics round a circle otherwise
  function geography() {
    const L = layouts["2d"], pos = new Map();
    if (!layoutSeed()) nodes.forEach(n => { const p = L[n.id] || (geoCache && geoCache.get(n.id)); if (p) pos.set(n.id, [p[0], p[1]]); });
    if (pos.size < nodes.length * 0.5) {
      pos.clear();
      const cs = topicOrder(), ang = {};
      cs.forEach((c, i) => { ang[c.id] = i / cs.length * 2 * Math.PI; });
      nodes.forEach(n => { const h = seededHash(n.id), a = ang[n.cluster] ?? (h % 628) / 100, r = n.cluster >= 0 ? 420 : 760;
        pos.set(n.id, [Math.cos(a) * r + (h % 160) - 80, Math.sin(a) * r + ((h >>> 9) % 160) - 80]); });
    }
    nodes.forEach(n => { if (!pos.has(n.id)) { const m = [...nb[n.id]].find(id => pos.has(id)); pos.set(n.id, m ? pos.get(m).map(v => v + (hash(n.id) % 31) - 15) : [0, 0]); } });
    // spread to a common size (outliers ignored), centred on 0
    const core = nodes.filter(n => !special(n) && !n.ghost).map(n => pos.get(n.id));
    const q = (arr, f) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(arr.length * f)))];
    const xs = core.map(p => p[0]).sort((a, b) => a - b), ys = core.map(p => p[1]).sort((a, b) => a - b);
    const cx = q(xs, 0.5), cy = q(ys, 0.5), s = Math.min(1300 / Math.max(1, q(xs, 0.95) - q(xs, 0.05)), 850 / Math.max(1, q(ys, 0.95) - q(ys, 0.05)));
    const out = new Map(); pos.forEach((p, id) => out.set(id, [(p[0] - cx) * s, (p[1] - cy) * s]));
    return out;
  }

  // City: each topic is a district and each note a building. Height = how much the vault relies on it,
  // footprint = how long it is, lit windows = recent edits and mentions, grey and dark = stale, a crane = new.
  // Notes you link to but haven't written are empty lots in the Planned district.
  const U = 22;   // one lot, in world units
  const iso = (gx, gy) => [(gx - gy) * U * 0.866, (gx + gy) * U * 0.5];
  function applyMapLayout(animate) {
    impMax = null;
    const geo = geography(), v = st.view;
    const M = mapCache[v] = SCENES[v].layout(geo);
    // a third number is depth: only a scene in real space (space: true) gives one
    if (animate) morphTo(n => { const p = M.pos.get(n.id); return p ? [p[0], p[1], p[2] || 0] : null; }, 950);
    else nodes.forEach(n => { const p = M.pos.get(n.id); if (p) { n.x = p[0]; n.y = p[1]; n.z = p[2] || 0; } });
  }
  const mapFitPred = () => (VIEWS[st.view] && VIEWS[st.view].fit) || (n => !special(n) && !n.ghost);

  function mapFrame() {
    const dpr = screenDpr();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, W, H);   // the theme background can be see-through (Hearth cards): without this, frames smear
    P.clear(); labelRects = []; spots = [];
    return { dpr, R: rot(), litSet: lit(), font: css("--vg-font") || "system-ui, sans-serif", k: cam.k };
  }
  // Clickable areas a scene draws that aren't notes (a floor, a lever, a palette chip): spot(x, y, w, h, fn) each
  // frame; a click on empty canvas inside one runs fn
  let spots = [];
  const spot = (x, y, w, h, fn, title) => spots.push([x, y, w, h, fn, title]);
  const spotAt = (x, y) => spots.slice().reverse().find(([sx, sy, w, h]) => x >= sx && x <= sx + w && y >= sy && y <= sy + h);   // the one on top
  let pressing = false;   // a scene's press() has the pointer
  // 2D or 3D: one control in every view, the same place and the same key (3). The graph swaps its two layouts, Neural turns or lies flat, a view with a library 3D shows it, and in every one
  // a drag in 3D turns what's there. Nothing tilts the flat picture to stand in for depth.
  // A game has no switch: it's already first-person.
  const isGame = () => !!(SCENES[st.view] && SCENES[st.view].game);
  // why real 3D can't run here, in the words the button says (null: it can). Views drawn with WebGL ask; nothing fakes it.
  const why3D = (v = st.view) => { const d = SCENES[v] || {}; if (!d.deep) return null;
    return hasWebGL() ? null : "3D needs WebGL, which isn't available here"; };
  // A scene in real space (space: true): its layout gives each note [x, y, z], it draws through proj(), and it opens in 3D
  // with the graph's own camera (drag turns it, the wheel zooms, fit frames it). 2D is the same shape seen from above.
  const SPACE_HOME = { yaw: 0.6, pitch: -0.35 };
  const isSpace = (v = st.view) => !!(VIEWS[v] && VIEWS[v].space);
  // flatFirst: it opens in 2D until 3D is chosen (a saved "tilt3d" is that choice, from when 3D only leaned the page)
  const spaceOn = (v = st.view) => isSpace(v) && (VIEWS[v].flatFirst ? ["3d", "tilt3d"].includes(st.angles[v]) : st.angles[v] !== "flat");
  function enterSpace(v = st.view) { st.three = spaceOn(v); cam.spin = null; cv.style.cursor = st.three ? "grab" : "default"; return st.three ? VIEWS[v].home || SPACE_HOME : { yaw: 0, pitch: 0 }; }   // home: the angle a scene asks to open at
  const laySpace = () => { animateTo({ ...enterSpace(), d: 0 }, 600); afterMorph(() => fit(mapFitPred(), 600), 650); };
  // Two views that are one thing to a person, [flat, in depth]: the View box lists the first, the 2D / 3D switch moves
  // between them, and st.angles[first] keeps which was last chosen (setView writes it, openChosen reads it).
  // The flat view's definition names its depth one (inDepth).
  const pairOf = v => { const flat = Object.keys(VIEWS).find(k => VIEWS[k].inDepth && (k === v || VIEWS[k].inDepth === v)); return flat ? [flat, VIEWS[flat].inDepth] : null; };
  const entryOf = v => (pairOf(v) || [v])[0];
  const chosenOf = k => { const p = pairOf(k); return p && st.angles[p[0]] === "3d" ? p[1] : k; };
  function dimOf() {
    const v = st.view, p = pairOf(v);
    if (p) return v === p[1] ? "3d" : "2d";
    if (neural()) return st.three ? "3d" : "2d";
    if (isSpace()) return spaceOn() ? "3d" : "2d";
    return !isGame() && st.angles[v] === "tilt3d" && !why3D(v) ? "3d" : "2d";
  }
  function setDim(d) {
    const v = st.view; if (isGame() || d === dimOf()) return;
    const why = d === "3d" && why3D(v); if (why) return toast(why, "warn");
    const p = pairOf(v);
    if (p) return d === "3d" && (SCENES[p[1]] || {}).lib && !hasWebGL() ? toast("3D needs WebGL, which isn't available here", "warn") : setView(p[d === "3d" ? 1 : 0]);
    if (neural()) { st.angles.neural = d === "2d" ? "flat" : "3d"; layNeural(); brainLayout(true); }
    else if (isSpace()) { st.angles[v] = d === "2d" ? "flat" : "3d"; laySpace(); }
    else { st.angles[v] = d === "3d" ? "tilt3d" : "flat"; }
    syncDim(); syncLayoutBtns(); syncSelects(); persistSoon(); dirty = true; kick();
  }
  function layNeural() { st.three = st.angles.neural !== "flat"; if (!st.three) { cam.spin = null; animateTo({ yaw: 0, pitch: 0 }, 500); } cv.style.cursor = st.three ? "grab" : "default"; }
  // the switch is the way between two pictures there (view.css keeps it on a narrow toolbar); not over a report
  const markPaired = () => root.classList.toggle("vg-paired", !!pairOf(st.view) && !lensKey);
  function syncDim() {
    markPaired();
    const d = dimOf(), seg = $(".vg-dimseg"), status = $(".vg-status"); if (seg) seg.hidden = isGame();
    if (status) status.style.display = isGame() ? "none" : "";   // a count of notes means nothing in a game, and it sits on the game's own text
    $$("[data-dim]").forEach(b => b.setAttribute("aria-pressed", b.dataset.dim === d));
    syncViewHelp();
  }
  // A grid for n things, as square as it gets: stretch > 1 makes it wider than tall. { cols, rows }, never 0 columns
  const gridDims = (n, stretch = 1) => { const cols = Math.max(1, Math.ceil(Math.sqrt(n * stretch))); return { cols, rows: Math.ceil(n / cols) }; };
  // A timed event: true about perSecond times a second, for a frame dt ms long (a shot, a falling leaf)
  const chance = (perSecond, dt) => Math.random() < perSecond * dt / 1000;
  const scr = (x, y, R) => proj(x, y, 0, R);
  // Every map label goes through here: it stays inside the pane (shifted in from the edge, or cut with "…" when
  // wider than the pane), so small panes and sidebars don't show names running off the side.
  function haloText(text, x, y, fill, halo, font, align, hw) {
    if (W > 40 && (x < 0 || x > W)) return;   // what it names has left the pane: don't push the name to the edge, beside something else
    ctx.font = font; ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
    if (W > 40) {
      let w = ctx.measureText(text).width;
      if (w > W - 8) { text = fitW(text, font, W - 8); w = ctx.measureText(text).width; }
      const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x, shift = Math.max(4 - left, Math.min(0, W - 4 - (left + w)));
      x += shift;
    }
    ctx.lineWidth = hw || 3; ctx.strokeStyle = halo; ctx.lineJoin = "round"; ctx.strokeText(text, x, y); ctx.fillStyle = fill; ctx.fillText(text, x, y);
  }
  const { clip } = VaultGraphViews;
  // The pane's backdrop: a top-to-bottom gradient through the colours given, evenly spaced, or [stop, colour] pairs
  // ... and a soft vignette (Neural's depth): the edges darken toward the corners. A last { vignette: false } skips it.
  function backdrop(...cols) {
    const o = cols.length && cols[cols.length - 1] && typeof cols[cols.length - 1] === "object" && !Array.isArray(cols[cols.length - 1]) ? cols.pop() : {};
    const g = ctx.createLinearGradient(0, 0, 0, H);
    cols.forEach((c, i) => Array.isArray(c) ? g.addColorStop(c[0], c[1]) : g.addColorStop(cols.length > 1 ? i / (cols.length - 1) : 0, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (o.vignette === false) return;
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.38)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }
  // A topic's health in a few words (Neural's lobes and the scenes' topic labels): notes, active this week, share stale
  const topicReadout = c => { const g = lobeStats[c]; return g && g.notes ? `${plural(g.notes, "note")} · ${g.fresh} edited this week · ${Math.round(100 * g.stale / g.notes)}% stale (${Q.stale_days}d+)` : ""; };
  // The longest start of `text` that fits maxW pixels in `font`, with "…" when cut ("" when not even that fits).
  // Labels in small panes and narrow rooms end cleanly instead of running into their neighbours.
  function fitW(text, font, maxW) {
    ctx.font = font;
    const key = font + "|" + maxW + "|" + text; let out = fitCache.get(key); if (out !== undefined) return out;
    if (ctx.measureText(text).width <= maxW) out = text;
    else { let lo = 0, hi = text.length;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ctx.measureText(text.slice(0, mid).trimEnd() + "…").width <= maxW) lo = mid; else hi = mid - 1; }
      out = lo >= 3 ? text.slice(0, lo).trimEnd() + "…" : ""; }
    if (fitCache.size > 4000) fitCache.clear();
    fitCache.set(key, out); return out;
  }
  const fitCache = new Map();

  const hexMix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
    return "#" + A.map((v, i) => VGShared.pad2(Math.round(v + (B[i] - v) * t).toString(16))).join(""); };
  // unlinked notes have a place of their own here (the nursery, the storeroom), so they show without "Show unlinked"
  const mapShown = n => visible(n) || (n.isolated && !replay && !st.focusDist && !st.hidden.has(n.id) && passes(n) && !st.hiddenClusters.has(n.cluster));

