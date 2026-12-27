  // ---------------------------------------------------------------- map views: subway, terrain, city
  // Each lays the notes out once on a flat plane (no physics) and draws its own picture. Drawn notes go into P
  // with a screen spot and radius, so hover, click, search, the inspector, lenses and replay keep working.
  // ---------------------------------------------------------------- every view, defined once
  // VIEWS is the one list of what a person can open: a graph ("2d"), a map or scene ("subway", "dungeon"), a report beside the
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
  const gapToday = () => { const g = (DATA.gaps || [])[0];
    return g ? { text: `Gap: ${clusterName(g.a)} ↔ ${clusterName(g.b)} · ${VGShared.gapWhy(g)}`, label: "Show both topics", run: () => focusClusters([g.a, g.b]), title: VGShared.GAP_RANK } : null; };
  view("2d", { kind: "graph", name: "Graph", short: "2D", icon: "hub", menu: "see", hint: "Notes and links: topics, most connecting notes and gaps", today: gapToday });
  view("3d", { kind: "graph", name: "Graph in 3D", short: "3D", icon: "layers", menu: "see", hint: "The same graph in depth; drag to turn it", today: gapToday });
  // What a view is for, in one sentence, is written once, in the library: the menu says it (hint), the picture says it under its
  // count, and a flat map, which has no such line, says it when first opened.
  const goalOf = key => { const v = [...VaultGraphViews.VIEWS, ...VaultGraphViews.FLAT_VIEWS].find(x => x.id === key); return v ? v.goal : ""; };
  let brainMade = null;
  // Neural's 3D is the library's brain, in the colours picked, with the notes picked out lit in it; a time-lapse plays in it too. 2D and
  // a page without WebGL are the plugin's own drawing.
  view("neural", { kind: "graph", name: "Neural", icon: "brain", menu: "see", hint: goalOf("neural"), today: gapToday,
    deep: { view: "neural", inputs: () => ({ brain: { ...brainShown(), ...brainTint() }, lit: brainLit() }), // a time-lapse leaves notes out of the brain that is up (hide); it is not built again at each step
      made: () => (replay && brainMade ? brainMade : (brainMade = brainKey() + ":" + st.colorBy)),
      live: () => JSON.stringify(brainLit()), when: () => st.angles.neural !== "flat" && !opts.compact } });
  view("cosmos", { kind: "graph", name: "Cosmos", icon: "orbit", menu: "see", hint: "Maps become stars; place planets and fly between them",
    space: true, flatFirst: true, home: { yaw: 0.5, pitch: -0.75 }, fit: n => !n.ghost && !n.isolated });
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
  scene("subway", { name: "Subway", icon: "subway", menu: "see",
    // 3D is the library's Subway: this same map with each line on a level of its own. The map is worked out here, once, for both.
    deep: { view: "subway", inputs: () => ({ subway: subwayShown() }) },
    layout: geo => subwayLayout(geo), draw: now => drawSubway(now), fit: n => mapCache.subway && mapCache.subway.stations.has(n.id),
    legend: item => item(`<i class="vg-lg-line" style="height:4px;background:${colorOf(0)}"></i>`, "line = topic") + item(`<i class="vg-lg-stn"></i>`, `circle = a note, bigger the more daily notes named it in ${DATA.recent_days} days`) + (mapCache.subway && [...mapCache.subway.stations.values()].some(interchange) ? item(`<i class="vg-lg-stn is-x"></i>`, "black ring = connects topics") : ""),
    today() { if (!mapCache.subway) return null; const sum = l => l.stops.reduce((a, id) => a + (byId[id].recent || 0), 0), L = topBy(mapCache.subway.lines, sum);
      return L ? { text: `Busiest line: ${clusterName(L.c)} · ${sum(L)} mentions in daily notes, last 30 days`, label: "Show it", run: () => focusClusters([L.c]) } : null; } });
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
    deep: { view: "foodweb", ownPlaces: true, inputs: () => ({ web: VGScience.webForViews(directedNotes() || VGScience.directedGraph(sciNotes().map(n => n.id), [])) }) },
    layout: geo => foodwebLayout(geo), draw: now => drawFoodweb(now),
    legend: item => item("↑", "bottom = other notes link to it, top = it links to others") + item("<b style='color:#f87171'>◯</b>", `red ring = not edited in ${Q.stale_days}+ days, and others link to it`),
    today() { const ks = keystones(), x = ks[0];
      return x ? { text: `Relied on and stale: ${x.n.name} · ${x.deps} notes depend on it, unchanged for ${x.n.age} days (${ks.length} like it)`, label: "Review", run: () => { reveal(x.n.id); } } : null; } });
  /*@scenes*/
  const mapView = () => !!SCENES[st.view];
  let geoCache = null, mapCache = {}, impMax = null;
  // how much the vault leans on a note, 0-1 (links in, daily mentions, influence)
  // One measure everywhere (City, Subway, Terrain, the Important-but-stale lens): links in, daily mentions,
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

  // Subway: each topic is a line through its most relied-on notes; notes from other topics that its notes
  // link to most become transfer stations. Positions keep the 2D geography, snapped to a grid; track runs
  // at 0/45/90 degrees like a transit map.
  const interchange = s => s.lines.length > 1 || !!byId[s.id].bridge;   // drawn with a black ring, and what puts "connects topics" in the key
  function subwayLayout(geo0) {
    const GRID = 46, SPREAD = 1.7, stations = new Map(), taken = new Map(), lines = [];
    const geo = new Map(); geo0.forEach((p, id) => geo.set(id, [p[0] * SPREAD, p[1] * SPREAD]));   // room for straight lines
    const placeNear = (id, x, y) => {
      if (stations.has(id)) return stations.get(id);
      const gx0 = Math.round(x / GRID), gy0 = Math.round(y / GRID);
      let gx = gx0, gy = gy0;
      outer: for (let r = 0; r < 16; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || taken.has(`${gx0 + dx},${gy0 + dy}`)) continue;
        gx = gx0 + dx; gy = gy0 + dy; break outer;
      }
      const s = { id, x: gx * GRID, y: gy * GRID, lines: [] }; taken.set(`${gx},${gy}`, id); stations.set(id, s); return s;
    };
    DATA.clusters.filter(c => c.size >= 4).sort((a, b) => b.size - a.size).slice(0, 18).forEach(c => {
      const own = topicNotes(c.id).sort(byImportance).slice(0, 9).map(n => n.id);
      const into = {};
      links.forEach(l => { if (l.kind !== "link") return;
        [[l.s, l.t], [l.t, l.s]].forEach(([a, b]) => { if (a.cluster === c.id && b.cluster !== c.id && b.cluster >= 0 && !special(b)) into[b.id] = (into[b.id] || 0) + 1; }); });
      const transfers = Object.entries(into).sort((a, b) => b[1] - a[1]).slice(0, 2).filter(([, k]) => k >= 2).map(([id]) => id);
      if (own.length + transfers.length < 2) return;
      // the line runs straight through its topic's centre, along its main direction snapped to 45 degrees
      const pts = own.map(id => geo.get(id)), mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      let sxx = 0, syy = 0, sxy = 0; pts.forEach(p => { sxx += (p[0] - mx) ** 2; syy += (p[1] - my) ** 2; sxy += (p[0] - mx) * (p[1] - my); });
      const th = Math.round(0.5 * Math.atan2(2 * sxy, sxx - syy) / (Math.PI / 4)) * (Math.PI / 4), ux = Math.cos(th), uy = Math.sin(th);
      const along = id => (geo.get(id)[0] - mx) * ux + (geo.get(id)[1] - my) * uy;
      own.sort((a, b) => along(a) - along(b));
      const step = GRID * (Math.abs(ux) > 0.1 && Math.abs(uy) > 0.1 ? 1 : 1.4);   // diagonal steps are already longer
      own.forEach((id, i) => { const t = (i - (own.length - 1) / 2) * step; placeNear(id, mx + ux * t, my + uy * t); });
      transfers.forEach(id => { const g = geo.get(id); placeNear(id, g[0], g[1]); });   // another line may already own it
      const stops = [...own, ...transfers].sort((a, b) => { const sa = stations.get(a), sb = stations.get(b); return (sa.x - mx) * ux + (sa.y - my) * uy - ((sb.x - mx) * ux + (sb.y - my) * uy); });
      const li = lines.length; lines.push({ c: c.id, color: colorOf(c.id), stops });
      stops.forEach(id => { const st0 = stations.get(id); if (!st0.lines.includes(li)) st0.lines.push(li); });
    });
    const pos = new Map(geo); stations.forEach(s => pos.set(s.id, [s.x, s.y]));
    return { lines, stations, pos };
  }
  const legs = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.abs(dx), Math.abs(dy));
    return [[a[0] + Math.sign(dx) * d, a[1] + Math.sign(dy) * d], b]; };   // diagonal first, then straight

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
  function dimOf() {
    const v = st.view;
    if (v === "2d" || v === "3d") return v;
    if (neural()) return st.three ? "3d" : "2d";
    if (isSpace()) return spaceOn() ? "3d" : "2d";
    return !isGame() && st.angles[v] === "tilt3d" && !why3D(v) ? "3d" : "2d";
  }
  function setDim(d) {
    const v = st.view; if (isGame() || d === dimOf()) return;
    const why = d === "3d" && why3D(v); if (why) return toast(why, "warn");
    if (v === "2d" || v === "3d") return setView(d);
    if (neural()) { st.angles.neural = d === "2d" ? "flat" : "3d"; layNeural(); brainLayout(true); }
    else if (isSpace()) { st.angles[v] = d === "2d" ? "flat" : "3d"; laySpace(); }
    else { st.angles[v] = d === "3d" ? "tilt3d" : "flat"; }
    syncDim(); syncLayoutBtns(); syncSelects(); persistSoon(); dirty = true; kick();
  }
  function layNeural() { st.three = st.angles.neural !== "flat"; if (!st.three) { cam.spin = null; animateTo({ yaw: 0, pitch: 0 }, 500); } cv.style.cursor = st.three ? "grab" : "default"; }
  function syncDim() {
    const d = dimOf(), seg = $(".vg-dimseg"), status = $(".vg-status"); if (seg) seg.hidden = isGame() || !!(VIEWS[st.view] && VIEWS[st.view].flat);   // a view that is only flat (the courtyard) has no 3D to switch to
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

  // the stops and lines the flat map draws: notes the filters hide are left out, and so is a line with one stop left
  function subwayShown() {
    const S = mapCache.subway, shown = id => visible(byId[id]);
    return { lines: S.lines.map(l => ({ c: l.c, name: shortName(l.c), stops: l.stops.filter(shown) })).filter(l => l.stops.length > 1),
      stations: [...S.stations.values()].filter(s => shown(s.id)).map(({ id, x, y }) => ({ id, x, y })) };
  }
  function drawSubway(now) {
    const { R, litSet: lit0, font, k } = mapFrame(), S = mapCache.subway;
    // only dim when something lit is actually on the map (a note that isn't a station would grey out everything)
    const litSet = lit0 && S && [...S.stations.keys()].some(id => lit0.has(id)) ? lit0 : null;
    const bg = css("--vg-bg"), fg = css("--vg-fg");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (!S) return;
    const at = id => { const n = byId[id]; return [n.x, n.y]; }, lw = Math.max(2.5, 7 * Math.sqrt(k));
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    S.lines.forEach(L => {
      const on = !litSet || L.stops.some(id => litSet.has(id)), stops = L.stops.filter(id => visible(byId[id]));
      if (stops.length < 2) return;
      ctx.globalAlpha = on ? 1 : 0.14; ctx.strokeStyle = L.color; ctx.lineWidth = lw; ctx.beginPath();
      stops.forEach((id, i) => { const p = at(id);
        if (!i) { const s0 = scr(p[0], p[1], R); ctx.moveTo(s0.x, s0.y); return; }
        legs(at(stops[i - 1]), p).forEach(([x, y]) => { const s1 = scr(x, y, R); ctx.lineTo(s1.x, s1.y); }); });
      ctx.stroke();
    });
    // trains run each line, back and forth, more of them on busier topics; riders wait at stations named in recent dailies
    // and board when a train stops by
    const stn = id => { const s0 = S.stations.get(id); return [s0.x, s0.y]; };   // final spots, not mid-morph positions
    if (!S.paths) S.paths = S.lines.map(L => { const pts = []; L.stops.forEach((id, i) => { const p = stn(id); if (!i) pts.push(p); else pts.push(...legs(stn(L.stops[i - 1]), p)); });
      const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, len }; });
    const boarded = S.boarded || (S.boarded = new Map()), trainAt = [];
    S.lines.forEach((L, li) => {
      const { pts, len } = S.paths[li], total = len[len.length - 1]; if (!total || (litSet && !L.stops.some(id => litSet.has(id)))) return;
      const busy = L.stops.reduce((a, id) => a + activity(byId[id]), 0), trains = 1 + Math.min(3, Math.round(busy * 1.5));
      for (let j = 0; j < trains; j++) {
        let dist = ((reducedMotion() ? 0.3 : now * 0.045) + j * 2 * total / trains + hash(String(L.c)) % 500) % (2 * total); if (dist > total) dist = 2 * total - dist;   // back and forth
        let i = 1; while (i < len.length - 1 && len[i] < dist) i++;
        const a = pts[i - 1], b = pts[i], f = (dist - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]), x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
        const sp = scr(x, y, R), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), w = Math.max(16, 24 * Math.sqrt(k)), h = Math.max(7, 9 * Math.sqrt(k));
        ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(ang); ctx.fillStyle = L.color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, h / 2) : ctx.rect(-w / 2, -h / 2, w, h); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.85)"; for (let q = -1; q <= 1; q++) ctx.fillRect(q * w / 4 - 1, -h / 4, 2, h / 2); ctx.restore();
        trainAt.push([x, y]);
      }
    });
    S.stations.forEach(st0 => { if (trainAt.some(([x, y]) => Math.hypot(x - st0.x, y - st0.y) < 10)) boarded.set(st0.id, now); });
    // stations: white with the line colour, interchanges (several lines, or a bridge note) ringed in black
    const order = [...S.stations.values()].filter(s => visible(byId[s.id])).sort((a, b) => importance(byId[b.id]) - importance(byId[a.id]));
    order.forEach(s => {
      const n = byId[s.id], p = scr(n.x, n.y, R), inter = interchange(s), base = inter ? 7 : 4.6, r = Math.max(3.5, base * Math.sqrt(k)) * (1 + Math.min(14, n.recent || 0) * 0.35 / base);   // grown after the floor, so busy stays bigger zoomed out
      const on = !litSet || litSet.has(s.id);
      ctx.globalAlpha = on ? 1 : 0.25; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.lineWidth = Math.max(1.6, (inter ? 2.6 : 2.1) * Math.sqrt(k)); ctx.strokeStyle = inter ? "#111" : (S.lines[s.lines[0]] || {}).color || "#888"; ctx.stroke();
      if (st.selected === s.id) { ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, 0, 2 * Math.PI); ctx.strokeStyle = css("--vg-accent"); ctx.lineWidth = 2; ctx.stroke(); }
      P.set(s.id, { x: p.x, y: p.y, s: p.s, depth: 0, r: r + 3, a: on ? 1 : 0.3 });
      if (n.recent > 0 && on) {   // riders: one per recent mention (up to 6), back gradually after a train takes them
        const since = now - (boarded.get(s.id) || -1e9), want = Math.min(6, n.recent), shown = Math.min(want, Math.floor(since / 700));
        ctx.fillStyle = "#facc15"; for (let q = 0; q < shown; q++) { const a = q / 6 * 2 * Math.PI + 0.3; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * (r + 5), p.y + Math.sin(a) * (r + 5), 1.6, 0, 2 * Math.PI); ctx.fill(); }
      }
    });
    ctx.globalAlpha = 1;
    // stations hold their places before any name is written, line names included
    order.forEach(s => { const p = P.get(s.id); if (p) labelRects.push([p.x - p.r + 3, p.y - p.r + 3, 2 * p.r - 6, 2 * p.r - 6]); });
    // line names at each end, as coloured pills
    S.lines.forEach(L => {
      const stops = L.stops.filter(id => visible(byId[id])); if (stops.length < 2) return;
      const name = clip(shortName(L.c), 22);
      [stops[0]].forEach((id, e) => {
        const n = byId[id], p = scr(n.x, n.y, R); if (p.x < 0 || p.x > W) return; ctx.font = `700 11px ${font}`;
        const w = ctx.measureText(name).width + 14, x = Math.max(4, Math.min(W - w - 4, p.x + (e ? 12 : -12 - w))), y = [p.y - 24, p.y + 24, p.y - 44, p.y + 44].find(v => freeSpot(x, v - 9, w, 18));
        if (y == null) return;
        ctx.globalAlpha = !litSet || L.stops.some(i => litSet.has(i)) ? 1 : 0.25;
        ctx.fillStyle = L.color; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y - 9, w, 18, 9) : ctx.rect(x, y - 9, w, 18); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(name, x + 7, y + 0.5);
        spot(x, y - 9, w, 18, () => focusClusters([L.c]), `Show ${clusterName(L.c)}`);
      });
    });
    // station names where there's room, most relied-on first; the rest show as you zoom in. The stations take their places first and
    // each name keeps a small gap on both sides, so two names never read as one
    const GAP = 4;
    order.forEach(s => {
      const n = byId[s.id], p = P.get(s.id); if (!p) return;
      const on = !litSet || litSet.has(s.id), text = clip(n.name, MOBILE ? 22 : 30), f = `${s.lines.length > 1 ? 600 : 500} 11px ${font}`;
      ctx.font = f; const w = ctx.measureText(text).width;
      let x = p.x + p.r + 3, al = "left";
      if (!freeSpot(x - GAP, p.y - 7, w + 2 * GAP, 14)) { x = p.x - p.r - 3; al = "right"; if (!freeSpot(x - w - GAP, p.y - 7, w + 2 * GAP, 14)) return; }
      ctx.globalAlpha = on ? 1 : 0.3; haloText(text, x, p.y, fg, bg, f, al);
    });
    ctx.globalAlpha = 1;
  }

  const hexMix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
    return "#" + A.map((v, i) => VGShared.pad2(Math.round(v + (B[i] - v) * t).toString(16))).join(""); };
  // unlinked notes have a place of their own here (the nursery, the storeroom), so they show without "Show unlinked"
  const mapShown = n => visible(n) || (n.isolated && !replay && !st.focusDist && !st.hidden.has(n.id) && !st.hiddenClusters.has(n.cluster));

