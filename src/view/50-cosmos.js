  // ---------------------------------------------------------------- cosmos: a sandbox of celestial bodies
  // Place bodies in space and they reorganise the graph around a question: a STAR (a note or MOC) pulls
  // linked notes into orbit by link distance; a PLANET (a search) captures matching notes as moons;
  // BINARY stars (two MOCs) orbit each other with shared notes at the middle; a BLACK HOLE (a filter such
  // as "stale") swallows matching notes into a review queue; a REPULSOR pushes a topic out of the way.
  // Automatic: comets (notes in recent dailies), wormholes (link suggestions), an asteroid belt (notes
  // to write) and a nebula (unlinked notes). Placing bodies only changes the view; anything that writes
  // to a note asks, as everywhere else. XP and achievements come from real vault changes.
  const BODY = {
    star: { label: "Star", glyph: "☀", hint: "A note or map: linked notes orbit it by link distance", mass: 1 },
    planet: { label: "Planet", glyph: "◍", hint: "A search (tag:, folder:, topic:, map: or words): matching notes become moons", mass: 0.5 },
    binary: { label: "Binary", glyph: "⚭", hint: "Two maps orbiting each other: notes linked to both sit in the middle", mass: 1.2 },
    blackhole: { label: "Black hole", glyph: "●", hint: "A filter — stale, stubs, dead ends… — matching notes fall into a review queue", mass: 2.2 },
    repulsor: { label: "Repulsor", glyph: "◎", hint: "Pushes a topic away to clear space", mass: -1 },
  };
  const BH_FILTERS = { stale: "Stale (not edited in " + Q.stale_days + "+ days)", orphans: VGRules.LINK_WORDS.noIn, stubs: "Stubs (under " + Q.stub_words + " words)",
    deadends: "Dead ends (link nowhere)", tasks: "Open tasks", notinmap: "Not in their topic's map" };
  const NEBULA = [-640, 460], BELT_R = 720;
  // The nebula (unlinked notes) is a gas cloud on a slow circular orbit about the core; its notes circle inside it
  const NEB_R = Math.hypot(...NEBULA), NEB_A0 = Math.atan2(NEBULA[1], NEBULA[0]), GM_NEB = 6;
  const nebulaPos = () => { const a = NEB_A0 + physT * Math.sqrt(GM_CORE / Math.pow(NEB_R, 3)); return [Math.cos(a) * NEB_R, Math.sin(a) * NEB_R]; };
  let cos = { bodies: [], auto: { links: true, comets: true, wormholes: true, belt: true, nebula: true, grid: true, motion: true, trails: true }, done: [], ach: {}, xp: 0 };
  // A body's two caption lines go under it; where a ring or number badge is in the way: further down, to a side, or above
  function captionBox(x, y, s, w, marks) {
    const under = s + 16, over = -s - 40, side = s + 14 + w / 2;
    const spots = [[0, under], [0, under + 24], [0, under + 40], [side, -12], [-side, -12], [0, over], [0, over - 24]].map(([dx, dy]) => [x + dx - w / 2, y + dy, w, 25]);
    return spots.find(([l, t, wide, h]) => !marks.some(b => l < b.x + b.r && l + wide > b.x - b.r && t < b.y + b.r && t + h > b.y - b.r)) || spots[0];
  }
  let bodySpots = [];   // where each body's caption was drawn this frame: [{ home, box }], box = [x, y, w, h] on screen
  let capture = new Map(), repelled = new Map(), bodyCaptured = new Map();
  const mocMembers = {}; links.filter(l => l.kind === "moc").forEach(l => (mocMembers[l.s.id] = mocMembers[l.s.id] || new Set()).add(l.t.id));
  const graphNb = id => new Set([...(nb[id] || []), ...(mocMembers[id] || [])]);
  // A star can sit on any note, even one the graph leaves out (a navigation map, a hub list): what it lists orbits it
  const stemOf = VGShared.nameOf;
  const anchorNb = id => byId[id] ? graphNb(id) : new Set([...(((DATA.mocs || []).find(m => m.id === id) || {}).members || []),
    ...(opts.outlinksOf ? opts.outlinksOf(id) : [])].filter(x => byId[x]));
  const bodyName = b => b.name || (b.type === "star" && b.target ? (byId[b.target] ? byId[b.target].name : ((DATA.mocs || []).find(m => m.id === b.target) || {}).title || stemOf(b.target)) : b.type === "binary" && Array.isArray(b.target) ? b.target.map(x => byId[x] ? byId[x].name : "?").join(" & ")
    : b.type === "blackhole" ? (BH_FILTERS[b.target] || b.target || "Black hole").split(" (")[0] : b.target || BODY[b.type].label);
  function matchQuery(q) {
    q = String(q || "").trim(); if (!q) return () => false;
    const m = q.match(/^(\w+):\s*(.+)$/), v = (m ? m[2] : q).toLowerCase();
    if (m && m[1] === "tag") return n => (n.tags || []).some(x => x === v || x.startsWith(v + "/"));
    if (m && m[1] === "folder") return n => (n.folder || "").toLowerCase().startsWith(v);
    if (m && (m[1] === "topic" || m[1] === "cluster")) return n => String(n.cluster) === v || clusterName(n.cluster).toLowerCase().includes(v);
    if (m && (m[1] === "map" || m[1] === "moc")) { const mm = mocs.find(x => x.title.toLowerCase().includes(v)); return n => onMap(mm, n.id); }
    return n => n.name.toLowerCase().includes(v) || (n.tags || []).some(x => x.includes(v));
  }
  const bhTest = f => f === "notinmap" ? (n => inMoc(n.id) === false) : OVERLAYS[f] ? OVERLAYS[f].test : matchQuery(f);
  function cosmosCapture() {
    capture = new Map(); repelled = new Map(); bodyCaptured = new Map();
    const vis = active.filter(n => !special(n) || n.moc);
    // One claim table for every body: each body offers the notes it would hold at a distance (black hole 0, a
    // binary's or planet's notes 1, a star's ring 1-3) and each note goes to the nearest. Equal distances go to
    // the more specific body (RANK), then by target and id, so placement order never matters.
    const RANK = { blackhole: 0, binary: 1, planet: 2, star: 3 }, key = b => [].concat(b.target || "").join("|");
    const anchors = new Set(cos.bodies.flatMap(b => b.type === "star" ? [b.target] : b.type === "binary" ? (b.target || []) : []));
    const claims = new Map();
    const better = (x, y) => x.d - y.d || RANK[x.b.type] - RANK[y.b.type] || key(x.b).localeCompare(key(y.b)) || String(x.b.id).localeCompare(String(y.b.id));
    const claim = (id, b, d, info) => { if (anchors.has(id)) return; const c = { b, d, info }, prev = claims.get(id); if (!prev || better(c, prev) < 0) claims.set(id, c); };
    for (const b of cos.bodies) {
      if (b.type === "star" && b.target) {
        const dist = new Map([[b.target, 0]]), queue = [b.target];
        for (let i = 0; i < queue.length; i++) {
          const v = queue[i], d = dist.get(v);
          if (d >= 3) continue;
          (v === b.target ? anchorNb(v) : graphNb(v)).forEach(m => { if (!dist.has(m)) { dist.set(m, d + 1); queue.push(m); } });
        }
        // one link out and the star doesn't link back (it links to the map, the map doesn't list it): retrograde
        const out = byId[b.target] ? new Set([...links.filter(l => l.kind === "link" && l.s.id === b.target).map(l => l.t.id), ...(mocMembers[b.target] || [])]) : anchorNb(b.target);
        vis.forEach(n => { const d = dist.get(n.id); if (d) claim(n.id, b, d, { r: 30 + d * 55, spin: 0.55 / Math.sqrt(d), ring: d, retro: d === 1 && !out.has(n.id) }); });
      } else if (b.type === "planet") {
        const ms = vis.filter(matchQuery(b.target)); ms.forEach((n, i) => claim(n.id, b, 1, { r: 34 + Math.sqrt(ms.length) * 5 + (i % 3) * 8, spin: 0.7 }));
      } else if (b.type === "binary" && Array.isArray(b.target)) {
        const [na, nB] = b.target.map(anchorNb);
        vis.forEach(n => { const ia = na.has(n.id), ib = nB.has(n.id);
          if (ia && ib) claim(n.id, b, 1, { r: 6 + (hash(n.id) % 18), spin: 0.2, lagrange: true }); else if (ia || ib) claim(n.id, b, 1, { r: 42, spin: 0.6, anchor: ia ? 0 : 1 }); });
      } else if (b.type === "blackhole") {
        const test = bhTest(b.target), kept = new Set([...(cos.kept || []), ...(cos.gone || [])]); vis.filter(n => !n.moc && !kept.has(n.id) && test(n)).forEach((n, i) => claim(n.id, b, 0, { r: 12 + (i % 6) * 5, spin: 1.4, hole: true }));
      } else if (b.type === "repulsor") {
        vis.filter(matchQuery(b.target)).forEach(n => repelled.set(n.id, b));
      }
    }
    cos.bodies.forEach(b => bodyCaptured.set(b.id, []));
    vis.forEach(n => { const c = claims.get(n.id); if (c) { capture.set(n.id, { b: c.b, ...c.info }); bodyCaptured.get(c.b.id).push(n.id); } });
    for (const n of nodes) {
      const c = capture.get(n.id);
      if (!c) {   // field notes: circular orbits about the galactic centre (inner ones faster: differential rotation)
        if (n.isolated && cos.auto.nebula && active.includes(n)) {
          if (!n.orb || n.orb.role !== "nebula") { const h = hash(n.id), r = 18 + h % 130, a = (h >>> 8) % 628 / 100, v = Math.sqrt(GM_NEB / r) * (h % 5 ? 1 : -1);
            n.orb = { b: "nebula", role: "nebula", rx: Math.cos(a) * r, ry: Math.sin(a) * r, vx: -Math.sin(a) * v, vy: Math.cos(a) * v }; }
          continue;
        }
        if (n.isolated || n.ghost || anchors.has(n.id) || !active.includes(n)) { n.orb = null; continue; }
        if (!n.orb || n.orb.role !== "galaxy") { const r = Math.max(80, Math.hypot(n.x, n.y)), a = Math.atan2(n.y, n.x), v = Math.sqrt(GM_GAL / r);
          n.orb = { b: "galaxy", role: "galaxy", rx: Math.cos(a) * r, ry: Math.sin(a) * r, vx: -Math.sin(a) * v, vy: Math.cos(a) * v }; }
        continue;
      }
      const role = c.lagrange ? "trojan" : c.hole ? "hole" : "orbit";
      if (!n.orb || n.orb.b !== c.b.id || n.orb.role !== role || n.orb.anchor !== c.anchor || n.orb.retro !== !!c.retro) initOrbit(n, c);
    }
  }
  // ---- orbital mechanics (real Newtonian gravity, in vault units)
  // Each captured note is a test particle in its captor's gravity field: a = -GM r / |r|^3 (softened),
  // integrated with symplectic Euler, so energy is conserved and orbits are true Kepler ellipses.
  // Captured notes start on circular orbits, v = sqrt(GM/r); notes from recent dailies start at
  // perihelion of an ellipse (e = 0.6), like comets. Binary stars orbit their barycentre at the rate
  // Kepler's third law gives; notes linked to both sit at the stable L4/L5 Lagrange points. Black holes
  // swallow through a viscous accretion disc down to the innermost stable circular orbit (3 r_s).
  // Each body's influence is its own (patched conics): a note feels only the body that captured it.
  const GM_UNIT = 30;   // a 100-unit orbit around a 1x star takes ~19 s at 60 fps
  const BODY_GM = { star: 1, planet: 0.3, binary: 0.8, blackhole: 3, repulsor: 0 };
  const gmOf = b => GM_UNIT * (BODY_GM[b.type] || 0) * (b.mass || 1);
  const SOFT2 = 36;     // gravitational softening (6 units): no singularity at r -> 0
  const GM_GAL = GM_UNIT * 6;   // the galaxy's central mass: field notes take about a minute per lap at r = 400
  const BIN_SEP = 156;  // binary separation a; each star sits a/2 from the barycentre
  const rsOf = b => 4 + 4 * (b.mass || 1);   // Schwarzschild radius, at display scale
  let physT = 0;        // simulation clock (frames), advanced by the time warp
  // ---- binary physics (the two stars integrate their own relative orbit; nothing is on rails)
  // Equal masses, so the stars sit at +/- rel/2 from the barycentre and rel obeys rel'' = -(2 GM) rel / |rel|^3.
  // Kick-drift-kick leapfrog is symplectic: energy and angular momentum stay bounded over long runs.
  function binInit(gm, sep, phase) {
    const w = Math.sqrt(2 * gm / (sep * sep * sep));
    return { x: Math.cos(phase) * sep, y: Math.sin(phase) * sep, vx: -Math.sin(phase) * sep * w, vy: Math.cos(phase) * sep * w };
  }
  function binStep(bin, gm, dt) {
    const k = 2 * gm, acc = () => { const r2 = bin.x * bin.x + bin.y * bin.y, i = 1 / (r2 * Math.sqrt(r2)); return [-k * bin.x * i, -k * bin.y * i]; };
    let [ax, ay] = acc(); bin.vx += ax * dt / 2; bin.vy += ay * dt / 2;
    bin.x += bin.vx * dt; bin.y += bin.vy * dt;
    [ax, ay] = acc(); bin.vx += ax * dt / 2; bin.vy += ay * dt / 2;
  }
  // a test particle in the field of both stars (positions relative to the barycentre), softened like every other orbit
  function binAccel(bin, gm, px, py) {
    let ax = 0, ay = 0;
    for (const sgn of [1, -1]) { const dx = px - sgn * bin.x / 2, dy = py - sgn * bin.y / 2, d2 = dx * dx + dy * dy + SOFT2, i = gm / (d2 * Math.sqrt(d2)); ax -= dx * i; ay -= dy * i; }
    return [ax, ay];
  }
  // ---- end binary physics
  const binOf = b => b.bin || (b.bin = binInit(gmOf(b), BIN_SEP, hash(b.id) % 6));
  function anchorPos(b, i) {
    const r = binOf(b), s = i ? -0.5 : 0.5;
    return [b.x + r.x * s, b.y + r.y * s];
  }
  function centreOf(c) { return c.anchor != null ? anchorPos(c.b, c.anchor) : [c.b.x, c.b.y]; }
  // put a note on a fresh orbit around its captor: keep its bearing, set radius and the right speed
  function initOrbit(n, c) {
    const [cx, cy] = centreOf(c), gm = gmOf(c.b);
    let dx = n.x - cx, dy = n.y - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    // Shape carries meaning: a comet (named in recent dailies) plunges in on e = 0.6; a stale note drifts onto a
    // long ellipse (e up to 0.55 as it goes untouched), which precesses into a rosette; a current one stays round.
    const comet = n.recent > 0 && !c.hole && !c.lagrange;
    const e = comet ? 0.6 : c.hole || c.lagrange ? 0 : Math.min(0.55, Math.max(0, ((n.age || 0) - 30) / (Q.stale_days * 2)));
    const r = c.lagrange ? BIN_SEP * 2.6 + c.r : c.r * (1 - e), dir = c.retro ? -1 : 1;   // start at perihelion; c.r is the orbit's semi-major axis
    const v = Math.sqrt((c.lagrange ? 2 * gm : gm) * (1 + e) / r) * dir;
    n.orb = { b: c.b.id, role: c.lagrange ? "trojan" : c.hole ? "hole" : "orbit", anchor: c.anchor, rx: dx * r, ry: dy * r, vx: -dy * v, vy: dx * v, isco: 0, retro: !!c.retro };
    if (c.hole) n.orb.isco = 3 * rsOf(c.b) + (hash(n.id) % 6) * 3;
  }
  function stepOrbits(dt) {
    for (const b of cos.bodies) if (b.type === "binary") { const n = Math.max(1, Math.ceil(dt / 2)); for (let i = 0; i < n; i++) binStep(binOf(b), gmOf(b), dt / n); }
    for (const n of active) {
      const o = n.orb; if (!o || n.pin) continue;
      if (o.role === "galaxy") {
        const r2 = o.rx * o.rx + o.ry * o.ry, inv = 1 / Math.pow(r2 + SOFT2, 1.5);
        o.vx -= GM_GAL * o.rx * inv * dt; o.vy -= GM_GAL * o.ry * inv * dt;
        if (wells.length) {   // moving bodies raise wakes in the disc as they pass; its gas drag smooths them out again
          for (const [bx, by, gm] of wells) { const ex = bx - o.rx, ey = by - o.ry, d2 = ex * ex + ey * ey; if (d2 > 250000) continue;
            const f = gm * FIELD_COUPLE / Math.pow(d2 + 1600, 1.5) * dt; o.vx += ex * f; o.vy += ey * f; }
          const r = Math.sqrt(r2) || 1, vc = Math.sqrt(GM_GAL / Math.max(r, 40));
          o.vx += (-o.ry / r * vc - o.vx) * GAS_DRAG * dt; o.vy += (o.rx / r * vc - o.vy) * GAS_DRAG * dt;
        }
        o.rx += o.vx * dt; o.ry += o.vy * dt;
        n.x = o.rx; n.y = o.ry; n.vx = n.vy = 0; continue;
      }
      if (o.role === "nebula") {   // swirling in the cloud (a fifth of it the other way round: turbulence)
        const r2 = o.rx * o.rx + o.ry * o.ry, inv = 1 / Math.pow(r2 + 400, 1.5), [cx, cy] = nebulaPos();
        o.vx -= GM_NEB * o.rx * inv * dt; o.vy -= GM_NEB * o.ry * inv * dt; o.rx += o.vx * dt; o.ry += o.vy * dt;
        n.x = cx + o.rx; n.y = cy + o.ry; n.vx = n.vy = 0; continue;
      }
      const c = capture.get(n.id); if (!c) { n.orb = null; continue; }
      if (o.role === "trojan") {   // linked to both stars: a test particle in both fields. L4 and L5 are unstable for equal masses, so it orbits the pair
        const bin = binOf(c.b), g = gmOf(c.b);
        let [ax, ay] = binAccel(bin, g, o.rx, o.ry); o.vx += ax * dt / 2; o.vy += ay * dt / 2;
        o.rx += o.vx * dt; o.ry += o.vy * dt;
        [ax, ay] = binAccel(bin, g, o.rx, o.ry); o.vx += ax * dt / 2; o.vy += ay * dt / 2;
        n.x = c.b.x + o.rx; n.y = c.b.y + o.ry; n.vx = n.vy = 0; continue;
      }
      const gm = gmOf(c.b);
      const r2 = o.rx * o.rx + o.ry * o.ry, L = o.rx * o.vy - o.ry * o.vx;
      // a 1/r^3 term, as in general relativity (exaggerated so you can see it): ellipses precess into rosettes
      const inv = (1 + PREC * L * L / (r2 + SOFT2)) / Math.pow(r2 + SOFT2, 1.5);
      o.vx -= gm * o.rx * inv * dt; o.vy -= gm * o.ry * inv * dt;
      if (o.role === "hole") {   // viscous accretion: lose energy until the innermost stable orbit, then stay on it
        const r = Math.sqrt(r2);
        if (r > o.isco) { const k = 1 - 0.006 * dt; o.vx *= k; o.vy *= k; }
        else { const v = Math.sqrt(gm / o.isco), ux = o.rx / (r || 1), uy = o.ry / (r || 1); o.rx = ux * o.isco; o.ry = uy * o.isco; o.vx = -uy * v; o.vy = ux * v; }
      }
      repelled.forEach(b => {   // radiation pressure (1/r^2, outward) perturbs orbits too
        const [cx, cy] = centreOf(c), dx = cx + o.rx - b.x, dy = cy + o.ry - b.y, d2 = dx * dx + dy * dy + SOFT2;
        if (d2 < 360 * 360) { const f = 900 * (b.mass || 1) / d2 * dt / Math.sqrt(d2); o.vx += dx * f * 0.02; o.vy += dy * f * 0.02; }
      });
      o.rx += o.vx * dt; o.ry += o.vy * dt;
      const [cx, cy] = centreOf(c); n.x = cx + o.rx; n.y = cy + o.ry; n.vx = n.vy = 0;
    }
  }
  // ---- the bodies move too: a galactic core holds them, they tug on each other, planets orbit a star
  // Stars, binaries, black holes and repulsors orbit the core (GM_CORE). A planet orbits the star or binary whose
  // notes it shares most, in that body's frame, as moons do. Bodies change each other's orbits only on close passes (passBys): a constant pull
  // (BODY_COUPLE, a fraction of their strength as Plummer spheres the size of a system) is off at 0, because it needed friction to stay bound and
  // lost a body from a crowded sky after about 100,000 frames (tests/test_cosmos_coupling.js). Set it above 0 for resonances and tides. arrangeOrbits() lays out rings of up to three co-orbital bodies 120 degrees apart.
  // Neighbouring rings' periods differ by the golden ratio (radius ratio phi^(2/3), Kepler III): the least resonant
  // spacing (KAM), since a 2:1 chain pumped eccentricities until stars were flung out. Dynamical friction with the
  // disc slowly re-circularises stars and planets after a disturbance; the black hole keeps its diving ellipse and
  // repulsors their wide retrograde one.
  const GM_CORE = 260, BODY_COUPLE = 0, BODY_GM_CAP = 45, BODY_SOFT2 = 150 * 150, RING0 = 360, RING_RATIO = Math.pow((1 + Math.sqrt(5)) / 2, 2 / 3), DYN_FRICTION = 0.0003, PASS_BY = 1, PASS_REACH = 0.5;
  const FIELD_COUPLE = 0.35, GAS_DRAG = 0.0025, PREC = 3 / 27;
  let wells = [];   // [x, y, GM] of each body, refreshed every step; field notes feel them
  const bodyById = id => cos.bodies.find(b => b.id === id);
  const parentOf = b => b.parent ? bodyById(b.parent) || null : null;
  const holdGm = p => p ? Math.max(gmOf(p), 12) : GM_CORE;
  function planetParent(b) {   // the star or binary sharing most of this planet's notes
    const test = matchQuery(b.target), ms = nodes.filter(n => !special(n) && test(n)).map(n => n.id);
    let best = null, bn = 0;
    cos.bodies.filter(x => x.type === "star" || x.type === "binary").forEach(x => {
      const own = new Set([...(bodyCaptured.get(x.id) || []), ...[].concat(x.target || []).flatMap(t => [...anchorNb(t)])]);
      const k = ms.filter(id => own.has(id)).length; if (k > bn) { bn = k; best = x; }
    });
    return best;
  }
  // put a body on an orbit about its parent (or the core): semi-major axis a, eccentricity e, starting at
  // perihelion at angle th, prograde (dir 1) or retrograde (-1)
  function setOrbit(b, parent, a, e, th, dir) {
    const r = a * (1 - e), v = Math.sqrt(holdGm(parent) * (1 + e) / r) * dir;
    b.parent = parent ? parent.id : null; b.rx = Math.cos(th) * r; b.ry = Math.sin(th) * r; b.vx = -Math.sin(th) * v; b.vy = Math.cos(th) * v;
    placeFromOrbit(b);
  }
  function placeFromOrbit(b) { const p = parentOf(b); b.x = (p ? p.x : 0) + b.rx; b.y = (p ? p.y : 0) + b.ry; }
  function circularHere(b, parent) {   // keep where it is, give it the speed of a circular orbit there
    const px = parent ? parent.x : 0, py = parent ? parent.y : 0, dx = b.x - px, dy = b.y - py, r = Math.max(60, Math.hypot(dx, dy));
    setOrbit(b, parent, r, 0, Math.atan2(dy, dx), b.type === "repulsor" ? -1 : 1);
  }
  // A saved view's sky, in place of the current one. A copy, so moving bodies around doesn't change the view. Bodies with
  // no orbit yet (a view written by hand) get arranged.
  function restoreSky(sky) {
    cos.bodies = structuredClone(sky.bodies || []); cos.auto = { ...cos.auto, ...(sky.auto || {}) };
    delete layoutSeeds.cosmos; delete layoutBackup.cosmos; syncLayoutBtns();   // Reset goes back within a sky, not across saved ones
    if (st.body) { st.body = null; $(".vg-inspector").hidden = true; root.classList.remove("has-inspector"); }
    $$(".vg-autobtn").forEach(b => b.setAttribute("aria-pressed", !!cos.auto[b.dataset.auto]));
    trails.clear(); noteTrails.clear();
    if (cos.bodies.some(b => b.rx == null)) { cos.bodies.forEach(b => { b.x = b.x || 0; b.y = b.y || 0; }); arrangeOrbits(false); } else { cos.bodies.forEach(placeFromOrbit); cosmosCapture(); persistSoon(); kick(); }
  }
  // Randomize: every body on an orbit of its own, in either direction, kept apart so they don't all land in one place. Which bodies
  // there are stays yours; Reset puts each back where it was (a body added since stays where you put it).
  const ORBIT_KEYS = ["x", "y", "rx", "ry", "vx", "vy", "parent"];
  function randomizeSky() {
    if (!layoutBackup.cosmos) layoutBackup.cosmos = { arranged: cos.arranged, bodies: Object.fromEntries(cos.bodies.map(b => [b.id, Object.fromEntries(ORBIT_KEYS.map(k => [k, b[k]]))])) };
    const inner = RING0 * 0.55, outer = RING0 * Math.pow(RING_RATIO, 3), placed = [];
    cos.bodies.forEach(b => {
      for (let tries = 0; tries < 40; tries++) {
        setOrbit(b, null, inner + Math.random() * (outer - inner), Math.random() * 0.3, Math.random() * 2 * Math.PI, Math.random() < 0.5 ? 1 : -1);
        if (placed.every(o => Math.hypot(o.x - b.x, o.y - b.y) >= 170)) break;
      }
      placed.push(b);
    });
    cos.arranged = 2; settleSky();
  }
  function resetSky() {
    const back = layoutBackup.cosmos; delete layoutBackup.cosmos; if (!back) return;
    cos.bodies.forEach(b => { if (back.bodies[b.id]) Object.assign(b, back.bodies[b.id]); });
    cos.arranged = back.arranged; settleSky();
  }
  function settleSky() { trails.clear(); noteTrails.clear(); cosmosCapture(); kick(); setTimeout(() => { if (!destroyed && isCosmos()) fit(); }, 500); }
  function arrangeOrbits(announce) {
    const ring = cos.bodies.filter(b => b.type === "star" || b.type === "binary").sort((a, b) => gmOf(b) - gmOf(a) || (a.id < b.id ? -1 : 1));
    ring.forEach((b, i) => { const k = Math.floor(i / 3); setOrbit(b, null, RING0 * Math.pow(RING_RATIO, k), 0.04, (i % 3) * 2 * Math.PI / 3 + k * Math.PI / 3, 1); });
    const outer = RING0 * Math.pow(RING_RATIO, Math.max(0, Math.ceil(ring.length / 3) - 1));
    cos.bodies.filter(b => b.type === "blackhole").forEach((b, i) => setOrbit(b, null, (RING0 + outer) / 2 + 90 + 70 * i, 0.5, 2.3 + i * 2.4, 1));
    cos.bodies.filter(b => b.type === "repulsor").forEach((b, i) => setOrbit(b, null, outer * 1.4 + 60 * i, 0.15, 4 + i * 2, -1));
    const moons = {};
    cos.bodies.filter(b => b.type === "planet").forEach((b, i) => {
      const p = planetParent(b), j = moons[p ? p.id : ""] = (moons[p ? p.id : ""] || 0) + 1;
      if (p) setOrbit(b, p, 205 + 45 * (j - 1), 0.08, i * 2.4, 1); else setOrbit(b, null, outer * 1.18 + 50 * j, 0.1, i * 2.4, 1);
    });
    cos.arranged = 2; trails.clear(); noteTrails.clear();
    cosmosCapture(); persistSoon(); kick();
    if (announce) toast("Bodies arranged: co-orbital rings 120° apart at golden-ratio spacing, the black hole on a diving ellipse");
  }
  function stepBodies(dt) {
    const held = drag && drag.body;
    // core-orbiting bodies first (they carry the planets), then planets in their parent's frame
    const order = [...cos.bodies.filter(b => !b.parent), ...cos.bodies.filter(b => b.parent)];
    const pos = new Map(cos.bodies.map(b => [b.id, [b.x, b.y]]));
    for (const b of order) {
      if (b.rx == null) circularHere(b, parentOf(b));
      const p = parentOf(b);
      if (b === held) { b.rx = b.x - (p ? p.x : 0); b.ry = b.y - (p ? p.y : 0); b.vx = b.vy = 0; continue; }
      const gm = holdGm(p), r2 = b.rx * b.rx + b.ry * b.ry, inv = 1 / Math.pow(r2 + SOFT2, 1.5);
      let ax = -gm * b.rx * inv, ay = -gm * b.ry * inv;
      for (const o of cos.bodies) {
        if (o === b || o === p || o.parent === b.id) continue;
        const g = Math.min(gmOf(o), BODY_GM_CAP) * BODY_COUPLE; if (!g) continue;   // capped: a black hole nudges, it doesn't eject
        const [ox, oy] = pos.get(o.id), ex = ox - b.x, ey = oy - b.y, f = g / Math.pow(ex * ex + ey * ey + BODY_SOFT2, 1.5);
        ax += ex * f; ay += ey * f;
        if (p) { const qx = ox - p.x, qy = oy - p.y, h = g / Math.pow(qx * qx + qy * qy + BODY_SOFT2, 1.5); ax -= qx * h; ay -= qy * h; }   // a tide: the parent feels it too
      }
      if (b.type !== "blackhole" && b.type !== "repulsor") {   // dynamical friction: toward a circular orbit at this radius
        const r0 = Math.hypot(b.rx, b.ry) || 1, h = b.rx * b.vy - b.ry * b.vx >= 0 ? 1 : -1, vc = Math.sqrt(gm / r0) * h;
        ax += (-b.ry / r0 * vc - b.vx) * DYN_FRICTION; ay += (b.rx / r0 * vc - b.vy) * DYN_FRICTION;
      }
      b.vx += ax * dt; b.vy += ay * dt; b.rx += b.vx * dt; b.ry += b.vy * dt;
      const r = Math.hypot(b.rx, b.ry);
      if (p ? r > 520 : r > 2600) setOrbit(b, p, p ? 230 : Math.min(r, 1400), 0, Math.atan2(b.ry, b.rx), 1);   // flung out: it settles back in
      placeFromOrbit(b);
    }
    passBys();
    wells = cos.bodies.filter(b => gmOf(b) > 0).map(b => [b.x, b.y, gmOf(b)]);
  }
  // Pass-by events: when two bodies that don't hold each other sweep past periapsis within PASS_REACH mutual Hill radii on an
  // unbound relative orbit, their relative velocity turns by the hyperbolic deflection angle tan(d/2) = GM/(b v^2) toward each other.
  // Speed relative to each other is kept, momentum is shared by mass, so the pair's energy and momentum are conserved
  // and the new orbits come from the integration. Periapsis distance stands in for the impact parameter.
  let passPrev = new Map(), passByCount = 0;
  const absV = b => { const p = parentOf(b); return p ? [b.vx + absV(p)[0], b.vy + absV(p)[1]] : [b.vx, b.vy]; };
  function passBys() {
    if (!PASS_BY) return;
    const bs = cos.bodies.filter(b => gmOf(b) > 0 && b.rx != null), vs = new Map(bs.map(b => [b.id, absV(b)])), seen = new Map();
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const b = bs[i], o = bs[j]; if (b.parent === o.id || o.parent === b.id) continue;
      const key = b.id + "|" + o.id, ex = b.x - o.x, ey = b.y - o.y, [bvx, bvy] = vs.get(b.id), [ovx, ovy] = vs.get(o.id), wx = bvx - ovx, wy = bvy - ovy;
      const rv = ex * wx + ey * wy; seen.set(key, rv);
      if (!(passPrev.get(key) < 0 && rv >= 0)) continue;   // only the step that crosses periapsis
      const d = Math.hypot(ex, ey), gb = gmOf(b), go = gmOf(o), gm = gb + go, rbar = (Math.hypot(b.x, b.y) + Math.hypot(o.x, o.y)) / 2;
      const reach = PASS_REACH * rbar * Math.cbrt(gm / (3 * GM_CORE)), v2 = wx * wx + wy * wy;
      if (d > reach || v2 / 2 < gm / Math.max(d, 1)) continue;   // too far, or bound to each other
      const dl = 2 * Math.atan(gm / (Math.max(d, 40) * v2)) * (ex * wy - ey * wx >= 0 ? 1 : -1), c = Math.cos(dl), s = Math.sin(dl);
      const dx = wx * c - wy * s - wx, dy = wx * s + wy * c - wy;
      b.vx += dx * go / gm; b.vy += dy * go / gm; o.vx -= dx * gb / gm; o.vy -= dy * gb / gm; passByCount++;
    }
    passPrev = seen;
  }
  // let go of a dragged body: it keeps the throw, or settles on a circular orbit where it was dropped. A planet
  // dropped near a star or binary is captured by it.
  function releaseBody(b, fvx, fvy) {
    if (!cos.auto.motion) return;
    const dist = x => Math.hypot(x.x - b.x, x.y - b.y);
    const parent = b.type === "planet" ? cos.bodies.filter(x => (x.type === "star" || x.type === "binary") && dist(x) < 360).sort((x, y) => dist(x) - dist(y))[0] || null : null;
    circularHere(b, parent);
    if (Math.hypot(fvx, fvy) > 0.4) { b.vx += fvx * 0.35; b.vy += fvy * 0.35; toast(`${bodyName(b)} thrown onto a new orbit`); }
    trails.delete(b.id); persistSoon();
  }
  function orbitText(b) {   // osculating elements, from the current state
    const p = parentOf(b), gm = holdGm(p), r = Math.hypot(b.rx, b.ry), v2 = b.vx * b.vx + b.vy * b.vy, E = v2 / 2 - gm / r;
    if (!(E < 0)) return `escaping ${p ? bodyName(p) : "the core"}`;
    const a = -gm / (2 * E), h = b.rx * b.vy - b.ry * b.vx, e = Math.sqrt(Math.max(0, 1 + 2 * E * h * h / (gm * gm)));
    return `orbits ${p ? bodyName(p) : "the galactic core"}${h < 0 ? " (retrograde)" : ""} · a ${Math.round(a)} · e ${e.toFixed(2)} · ${(2 * Math.PI * Math.sqrt(a * a * a / gm) / 60).toFixed(0)} s per lap`;
  }
  // trails: recent positions of the bodies, and of the selected body's notes
  const trails = new Map(), noteTrails = new Map(), TRAIL = 220, NOTE_TRAIL = 90;
  let trailTick = 0;
  function recordTrails() {
    if (!cos.auto.trails || ++trailTick % 3) return;
    const push = (m, id, x, y, z, max) => { let t = m.get(id); if (!t) m.set(id, t = []); t.push(x, y, z); if (t.length > max * 3) t.splice(0, 3); };
    cos.bodies.forEach(b => push(trails, b.id, b.x, b.y, bodyZ(b), TRAIL));
    const ids = st.body ? bodyCaptured.get(st.body) || [] : [];
    if (noteTrails.size && ![...noteTrails.keys()].every(id => ids.includes(id))) noteTrails.clear();
    ids.slice(0, 80).forEach(id => { const n = byId[id]; if (n) push(noteTrails, id, n.x, n.y, noteZ(n), NOTE_TRAIL); });
  }
  function drawTrail(t, col, w) {   // older segments fainter
    const k = 6, pts = t.length / 3, seg = Math.ceil(pts / k);
    for (let c = 0; c < k; c++) {
      const i0 = c * seg, i1 = Math.min(pts - 1, (c + 1) * seg); if (i1 <= i0) continue;
      ctx.globalAlpha = 0.05 + 0.32 * (c + 1) / k; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      for (let i = i0; i <= i1; i++) { const [x, y] = toScreen(t[3 * i], t[3 * i + 1], t[3 * i + 2]); i === i0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function cosmosForces() {
    if (st.paused) return;
    const warp = st.warp || 1, sub = warp > 1 ? 4 : 2, dt = warp / sub;
    if (cos.auto.motion && cos.arranged !== 2 && cos.bodies.length) arrangeOrbits(false);   // first run with moving bodies
    const fx = st.follow && bodyById(st.follow), before = fx ? toScreen(fx.x, fx.y, bodyZ(fx)) : null;
    for (let s = 0; s < sub; s++) { physT += dt; if (cos.auto.motion) stepBodies(dt); else wells = []; stepOrbits(dt); }
    if (fx && !drag) { const [ax, ay] = toScreen(fx.x, fx.y, bodyZ(fx)); cam.tx -= ax - before[0]; cam.ty -= ay - before[1]; }   // the camera rides along with the selected body
    recordTrails();
    cos.bodies.forEach(b => {
      if (b.type === "star" && byId[b.target]) { const n = byId[b.target]; n.x = b.x; n.y = b.y; n.vx = n.vy = 0; }
    });
    cos.bodies.forEach(b => {
      if (b.type === "binary" && Array.isArray(b.target)) b.target.forEach((id, i) => { const n = byId[id]; if (n) { [n.x, n.y] = anchorPos(b, i); n.vx = n.vy = 0; } });
    });
    for (const n of active) {
      if (n.pin || n.orb) continue;
      if (n.isolated && cos.auto.nebula) {   // nebula: gas held loosely together, drifting
        const dx = n.x - NEBULA[0], dy = n.y - NEBULA[1], d = Math.hypot(dx, dy) || 1, r = 20 + hash(n.id) % 110, f = (d - r) * 0.02;
        n.vx -= dx / d * f; n.vy -= dy / d * f; n.vx += -dy / d * 0.05 * warp; n.vy += dx / d * 0.05 * warp;
      } else if (n.ghost && cos.auto.belt) {   // asteroid belt: Kepler's v = sqrt(GM/r), inner rocks overtake outer ones
        const r = BELT_R + (hash(n.id) % 60) - 30, w = Math.sqrt(GM_UNIT * 40 / Math.pow(r, 3)) * warp, a = Math.atan2(n.y, n.x) + w;
        const tx = Math.cos(a) * r, ty = Math.sin(a) * r; n.vx += (tx - n.x) * 0.2; n.vy += (ty - n.y) * 0.2;
      }
    }
    repelled.forEach((b, id) => { const n = byId[id]; if (!n || n.pin || n.orb) return; const dx = n.x - b.x, dy = n.y - b.y, d2 = dx * dx + dy * dy + SOFT2;
      if (d2 < 360 * 360) { const f = 2600 * (b.mass || 1) / d2 * warp; const d = Math.sqrt(d2); n.vx += dx / d * f; n.vy += dy / d * f; } });   // radiation pressure
  }
  function periodSec(b, r) { const gm = gmOf(b); return gm ? 2 * Math.PI * Math.sqrt(r * r * r / gm) / 60 : 0; }   // Kepler III
  function setPaused(on, auto) {
    st.paused = on; st.autoPaused = on && !!auto;
    const pill = $(".vg-pausepill"); if (pill) pill.hidden = !on || !isCosmos();
    $$(".vg-pausebtn").forEach(x => x.setAttribute("aria-pressed", on)); dirty = true; kick();
  }
  // Depth. Orbits are worked out in one plane; in 3D each system gets its own level and its notes' orbits lean, both fixed by
  // the body's id, so every computer draws the same sky. 2D ignores z.
  const LIFT = { body: 280, moon: 90, tilt: 0.55, nebula: 170, belt: 45, free: 110 };
  const spread = key => (hash(key) % 2001) / 1000 - 1;   // -1..1
  function bodyZ(b) { const p = parentOf(b); return (p ? bodyZ(p) : 0) + (b.lift ?? spread("lift" + b.id) * (p ? LIFT.moon : LIFT.body)); }
  const tiltOf = b => [spread("tx" + b.id) * LIFT.tilt, spread("ty" + b.id) * LIFT.tilt];
  function noteZ(n) {
    const c = capture.get(n.id);
    if (c) { const [tx, ty] = tiltOf(c.b); return bodyZ(c.b) + (n.x - c.b.x) * tx + (n.y - c.b.y) * ty; }
    return spread("z" + n.id) * (n.isolated ? LIFT.nebula : n.ghost ? LIFT.belt : LIFT.free);
  }
  function cosmosLift() {
    if (!st.three) return;
    for (const n of active) if (!n.pin) n.z = noteZ(n);
    for (const b of cos.bodies) for (const id of b.type === "star" ? [b.target] : b.type === "binary" && Array.isArray(b.target) ? b.target : []) { const n = byId[id]; if (n) n.z = bodyZ(b); }
  }
  const toWorld = (sx, sy, z = 0) => unproj(sx, sy, z);
  const spotOf = (x, y, z = 0) => proj(x, y, z, rot());
  const toScreen = (x, y, z = 0) => { const p = spotOf(x, y, z); return p ? [p.x, p.y] : [-1e5, -1e5]; };
  const nearness = (x, y, z) => { const p = st.three && spotOf(x, y, z); return p ? p.s / cam.k : 1; };   // how much perspective grows what is there
  const depthOf = b => { const p = spotOf(b.x, b.y, bodyZ(b)); return p ? p.depth : 0; };
  const farFirst = () => st.three ? [...cos.bodies].sort((a, b) => depthOf(b) - depthOf(a)) : cos.bodies;
  // a circle lying in a body's orbit plane (or the level one), added to the current path
  function disc(x, y, z, r, [tx, ty] = [0, 0]) {
    if (!st.three) { const [sx, sy] = toScreen(x, y); ctx.arc(sx, sy, r * cam.k, 0, 2 * Math.PI); return; }
    for (let i = 0; i <= 48; i++) { const a = i * Math.PI / 24, dx = r * Math.cos(a), dy = r * Math.sin(a), [sx, sy] = toScreen(x + dx, y + dy, z + dx * tx + dy * ty); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }
  }
  // a dragged body stays under the pointer on its own level; returns how far it moved in the world
  function dragBody(b, sx, sy, dx, dy) {
    const z = bodyZ(b), from = toWorld(sx - dx, sy - dy, z), to = toWorld(sx, sy, z);
    if (!from || !to) return [0, 0];
    const wx = to[0] - from[0], wy = to[1] - from[1]; b.x += wx; b.y += wy; return [wx, wy];
  }
  const bodySize = b => nearness(b.x, b.y, bodyZ(b)) * ({ star: 20, planet: 13, binary: 11, blackhole: 15, repulsor: 15 }[b.type]) * Math.max(0.6, Math.pow(cam.k, 0.5)) * (0.75 + 0.25 * Math.sqrt(b.mass || 1));
  function bodyHit(sx, sy) {
    for (const b of [...farFirst()].reverse()) { const [x, y] = toScreen(b.x, b.y, bodyZ(b)); if (Math.hypot(x - sx, y - sy) < bodySize(b) + 10) return b; }
    return null;
  }
  function wormholeHit(sx, sy) {
    if (!cos.auto.wormholes || !st.gaps) return null;
    for (const l of visLinks) { if (l.kind !== "gap" && l.kind !== "similar") continue;
      for (const n of [l.s, l.t]) { const p = P.get(n.id); if (p && Math.hypot(p.x - sx, p.y - sy) < 11 && Math.hypot(p.x - sx, p.y - sy) > 3) return l; } }
    return null;
  }
  const healthCache = new Map();
  function health(b) {   // cached for a second: it walks every captured note
    const c = healthCache.get(b.id), now = performance.now();
    if (c && now - c[0] < 1000) return c[1];
    const v = healthNow(b); healthCache.set(b.id, [now, v]); return v;
  }
  function healthNow(b) {   // share of a system's notes that are mapped, linked and current
    if (b.type === "blackhole" || b.type === "repulsor") return null;   // a review queue and a push hold no system to score
    const ids = bodyCaptured.get(b.id) || []; if (!ids.length) return null;
    const s = ids.reduce((acc, id) => { const n = byId[id], m = inMoc(id); return acc + ((m === null ? 0.5 : m ? 1 : 0) + (nb[id].size >= 2 ? 1 : 0) + (!staleFor(n, Q.stale_days) ? 1 : 0)) / 3; }, 0);
    return Math.round(100 * s / ids.length);
  }
  const STARFIELD = Array.from({ length: 260 }, (_, i) => { const h = hash("star" + i); return [(h % 10000) / 10000, ((h >>> 14) % 10000) / 10000, 0.3 + ((h >>> 7) % 70) / 100, (h >>> 3) % 3]; });
  // Every link as one long path: on a phone that's most of a frame, and these lines are too faint to need redrawing each time. So a phone
  // keeps them as a picture, at one pixel per point, made again a couple of times a second, and slides and scales it with the camera.
  const LINKS_EVERY_MS = 500;
  let linkLayer = null;
  function strokeFaintLinks(c) {
    c.beginPath(); c.strokeStyle = "rgba(148,197,255,.07)"; c.lineWidth = 0.8;
    for (const l of visLinks) { if (l.kind !== "link" && l.kind !== "moc") continue; const a = P.get(l.s.id), b = P.get(l.t.id); if (a && b) { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); } }
    c.stroke();
  }
  function drawFaintLinks(now) {
    if (!MOBILE) { strokeFaintLinks(ctx); return; }
    const ox = W / 2 + cam.tx, oy = H / 2 + cam.ty, turn = st.three ? cam.yaw.toFixed(3) + "/" + cam.pitch.toFixed(3) : "";
    if (!linkLayer || linkLayer.W !== W || linkLayer.H !== H) linkLayer = { W, H, canvas: Object.assign(document.createElement("canvas"), { width: Math.ceil(W), height: Math.ceil(H) }), at: -Infinity };
    if (linkLayer.at === -Infinity ? !drag && !tween : linkLayer.turn !== turn || (now - linkLayer.at >= LINKS_EVERY_MS && !drag && !tween)) {
      const c = linkLayer.canvas.getContext("2d"); c.clearRect(0, 0, W, H); strokeFaintLinks(c);
      Object.assign(linkLayer, { at: now, turn, k: cam.k, ox, oy, made: (linkLayer.made || 0) + 1 });
    }
    if (linkLayer.at === -Infinity) return;
    const s = cam.k / linkLayer.k; ctx.drawImage(linkLayer.canvas, ox - linkLayer.ox * s, oy - linkLayer.oy * s, W * s, H * s);
  }
  function drawCosmos(now) {
    const dpr = screenDpr();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
    bg.addColorStop(0, "#0a1024"); bg.addColorStop(1, "#010208"); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    for (const [u, v, a, s] of STARFIELD) {   // distant stars drift slowly with the camera (parallax)
      const swing = st.three ? [cam.yaw * 220, cam.pitch * 220] : [0, 0];   // the far stars swing as the sky turns
      const x = ((u * W + (cam.tx * 0.06 + swing[0] * 0.5) * (s + 1)) % W + W) % W, y = ((v * H + (cam.ty * 0.06 + swing[1] * 0.5) * (s + 1)) % H + H) % H;
      ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(now / 900 + u * 40)); ctx.fillStyle = "#e0ecff"; ctx.fillRect(x, y, s ? 1.4 : 1, s ? 1.4 : 1);
    }
    ctx.globalAlpha = 1;
    project();
    const litSet = lit(), font = css("--vg-font");
    // spacetime grid, warped toward mass
    if (cos.auto.grid && cos.bodies.length) {
      // spacing adapts to zoom (about 55 px on screen, never finer than 70 world units); bodies' masses read once
      const step = Math.max(70, Math.ceil(55 / cam.k / 35) * 35);
      // flat: what the pane shows · in 3D: a floor under the bodies, which has edges to turn by
      const reach = st.three ? Math.ceil(Math.max(...cos.bodies.map(b => Math.max(Math.abs(b.x), Math.abs(b.y)))) / step + 2) * step : 0;
      const [x0, y0] = st.three ? [-reach, -reach] : toWorld(0, 0), [x1, y1] = st.three ? [reach - step, reach - step] : toWorld(W, H);
      const ms = cos.bodies.map(b => [b.x, b.y, BODY[b.type].mass * (b.mass || 1) * 5200]);
      const warp = (x, y) => {
        let dx = 0, dy = 0;
        for (const [bx, by, m] of ms) { const ex = bx - x, ey = by - y, d = Math.sqrt(ex * ex + ey * ey) || 1, pull = Math.min(d * 0.7, m / (d + 90)); dx += ex / d * pull; dy += ey / d * pull; }
        return toScreen(x + dx, y + dy);
      };
      ctx.strokeStyle = theme().grid; ctx.globalAlpha = 0.09; ctx.lineWidth = 1;
      const sx = Math.floor(x0 / step) * step, sy = Math.floor(y0 / step) * step;
      for (let gx = sx; gx <= x1 + step; gx += step) { ctx.beginPath(); for (let gy = sy; gy <= y1 + step; gy += step / 3) { const [px, py] = warp(gx, gy); gy === sy ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } ctx.stroke(); }
      for (let gy = sy; gy <= y1 + step; gy += step) { ctx.beginPath(); for (let gx = sx; gx <= x1 + step; gx += step / 3) { const [px, py] = warp(gx, gy); gx === sx ? ctx.moveTo(px, py) : ctx.lineTo(px, py); } ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // nebula and belt guides
    if (cos.auto.nebula) { const [nx, ny] = toScreen(...nebulaPos()), r = 170 * cam.k * nearness(...nebulaPos(), 0), g = ctx.createRadialGradient(nx, ny, 0, nx, ny, r);
      g.addColorStop(0, "rgba(168,85,247,.22)"); g.addColorStop(0.5, "rgba(56,189,248,.08)"); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(nx, ny, r, 0, 2 * Math.PI); ctx.fill();
      if (cam.k > 0.25) { ctx.fillStyle = "rgba(216,180,254,.55)"; ctx.font = `600 10px ${css("--vg-mono")}`; ctx.textAlign = "center"; ctx.fillText("NEBULA · UNLINKED NOTES", nx, ny - r * 0.75); } }
    if (cos.auto.belt && ghosts.length && st.view) { ctx.strokeStyle = "rgba(148,163,184,.12)"; ctx.setLineDash([2, 6]); ctx.lineWidth = 18 * cam.k;
      ctx.beginPath(); disc(0, 0, 0, BELT_R); ctx.stroke(); ctx.setLineDash([]); }
    // the galactic core the bodies orbit, and their trails
    if (cos.auto.motion && cos.bodies.length) {
      const [ox, oy] = toScreen(0, 0), r = Math.max(18, 46 * cam.k) * nearness(0, 0, 0), g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
      g.addColorStop(0, "rgba(255,244,214,.55)"); g.addColorStop(0.35, "rgba(251,191,36,.16)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy, r, 0, 2 * Math.PI); ctx.fill();
    }
    if (cos.auto.trails) {
      ctx.globalCompositeOperation = "lighter";
      const TC = { star: "rgba(253,224,71,1)", planet: "rgba(165,180,252,1)", binary: "rgba(191,219,254,1)", blackhole: "rgba(251,146,60,1)", repulsor: "rgba(125,211,252,1)" };
      cos.bodies.forEach(b => { const t = trails.get(b.id); if (t && t.length > 4) drawTrail(t, TC[b.type], 1.6); });
      noteTrails.forEach((t, id) => { if (t.length > 4 && byId[id]) drawTrail(t, neonOf(byId[id].cluster), 0.9); });
      ctx.globalCompositeOperation = "source-over";
    }
    // orbit guides
    cos.bodies.forEach(b => {
      const z = bodyZ(b); ctx.strokeStyle = "rgba(186,230,253,.12)"; ctx.lineWidth = 1; ctx.setLineDash([3, 6]);
      if (b.type === "star") for (let d = 1; d <= 3; d++) { ctx.beginPath(); disc(b.x, b.y, z, 30 + d * 55, tiltOf(b)); ctx.stroke(); }
      if (b.type === "binary") { ctx.beginPath(); disc(b.x, b.y, z, 78, tiltOf(b)); ctx.stroke(); }
      ctx.setLineDash([]);
      if (st.three) {   // how far above or below the floor it hangs
        const [x, y] = toScreen(b.x, b.y, z), [fx, fy] = toScreen(b.x, b.y, 0); ctx.strokeStyle = "rgba(186,230,253,.28)";
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(fx, fy); ctx.stroke(); ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, 2 * Math.PI); ctx.stroke();
      }
    });
    // links, faint
    ctx.globalCompositeOperation = "lighter";
    if (cos.auto.links) drawFaintLinks(now);
    // wormholes: link suggestions as unstable portals at both ends
    if (cos.auto.wormholes && st.gaps) {
      for (const l of visLinks) { if (l.kind !== "gap" && l.kind !== "similar") continue;
        const a = P.get(l.s.id), b = P.get(l.t.id); if (!a || !b) continue;
        const on = !litSet || (litSet.has(l.s.id) && litSet.has(l.t.id));
        ctx.globalAlpha = on ? 0.35 : 0.05; ctx.strokeStyle = l.kind === "gap" ? "#f472b6" : "#c084fc"; ctx.setLineDash([2, 7]); ctx.lineDashOffset = -now / 60;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + (b.y - a.y) * 0.2, (a.y + b.y) / 2 - (b.x - a.x) * 0.2, b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = on ? 0.9 : 0.1;
        if (on || cam.k > 1.2) for (const p of [a, b]) for (let i = 0; i < 2; i++) { const r0 = 5 + i * 2.5, s = now / 400 * (i % 2 ? -1 : 1) + i; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, r0, s, s + Math.PI * 1.2); ctx.stroke(); }
      }
      ctx.lineDashOffset = 0;
    }
    ctx.globalAlpha = 1;
    // comets: notes from recent dailies trail a tail pointing away from what they orbit
    const order = active.filter(n => P.has(n.id));
    if (st.three) order.sort((a, b) => P.get(b.id).depth - P.get(a.id).depth);
    if (cos.auto.comets) for (const n of order) {
      if (!n.recent) continue; const p = P.get(n.id), c = capture.get(n.id);
      const [cx, cy] = c ? toScreen(c.b.x, c.b.y, bodyZ(c.b)) : toScreen(0, 0); let dx = p.x - cx, dy = p.y - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const L = (14 + Math.sqrt(n.recent) * 14) * Math.max(0.6, Math.pow(cam.k, 0.6)), g = ctx.createLinearGradient(p.x, p.y, p.x + dx * L, p.y + dy * L);
      g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(0.3, rgba(neonOf(n.cluster), 0.45)); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + dx * L, p.y + dy * L); ctx.stroke(); ctx.lineCap = "butt";
    }
    // notes: small glowing worlds; notes to write are grey rocks; unlinked notes are nebula dust
    for (const n of order) {
      const p = P.get(n.id); let a = litSet && !litSet.has(n.id) ? 0.12 : 1;
      if (st.focusDist) a *= UI.focusAlpha[Math.min(st.focusDist.get(n.id) || 0, 4)];
      const col = n.moc ? neonOf(n.cluster) : n.person ? css("--vg-person") : neonOf(n.cluster);
      const r = Math.max(1.3, worldRadius(n) * 0.55 * Math.pow(cam.k, 0.8) * (st.three ? p.s / cam.k : 1));
      ctx.globalAlpha = a;
      if (n.ghost) { ctx.fillStyle = "#64748b"; ctx.beginPath(); for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3 + hash(n.id) % 3, rr = r * (0.7 + ((hash(n.id) >>> i) % 5) / 10); i ? ctx.lineTo(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr) : ctx.moveTo(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr); } ctx.fill(); }
      else if (n.isolated) { ctx.fillStyle = "rgba(216,180,254,.8)"; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, r * 0.6), 0, 2 * Math.PI); ctx.fill(); }
      else {
        if (a > 0.3 && (!MOBILE || r >= 5 || n.id === st.selected)) { ctx.globalAlpha = a * 0.45; blit("glow", col, p.x, p.y, r * 2.6); ctx.globalAlpha = a; }   // on a phone only the bigger notes glow: hundreds of small glows are half a frame
        if (n.moc) { ctx.fillStyle = col; ctx.beginPath(); hexagon(p.x, p.y, r * 1.3); ctx.fill(); }
        else blit("orb", col, p.x, p.y, r);
      }
      if (st.selected === n.id) { ctx.strokeStyle = UI.colour.selected; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, r + 6, 0, 2 * Math.PI); ctx.stroke(); }
      p.r = r; p.a = a;
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    // bodies
    bodySpots = []; const plan = placeRings(), marks = plan ? plan.groups.map(g => g.badge || plan.one.get(g.ids[0])) : [];   // this frame's rings and badges, which the captions clear
    for (const b of farFirst()) {
      const [x, y] = toScreen(b.x, b.y, bodyZ(b)), s = bodySize(b), sel = st.body === b.id;
      if (b.type === "star") {
        const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3.2); const sc = theme().star; g.addColorStop(0, `rgba(${sc[0]},1)`); g.addColorStop(0.25, `rgba(${sc[1]},.9)`); g.addColorStop(0.5, `rgba(${sc[2]},.35)`); g.addColorStop(1, `rgba(${sc[2]},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 3.2, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = "#fffbea"; ctx.beginPath(); ctx.arc(x, y, s * 0.75, 0, 2 * Math.PI); ctx.fill();
      } else if (b.type === "planet") {
        const g = ctx.createRadialGradient(x - s * 0.35, y - s * 0.35, 0, x, y, s); g.addColorStop(0, "#c7d2fe"); g.addColorStop(0.6, "#6366f1"); g.addColorStop(1, "#1e1b4b");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = "rgba(199,210,254,.7)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, s * 1.9, s * 0.55, -0.35, 0, 2 * Math.PI); ctx.stroke();
      } else if (b.type === "binary") {
        [0, 1].forEach(i => { const [ax, ay] = toScreen(...anchorPos(b, i), bodyZ(b)), g = ctx.createRadialGradient(ax, ay, 0, ax, ay, s * 2.4);
          g.addColorStop(0, i ? "rgba(191,219,254,1)" : "rgba(254,240,138,1)"); g.addColorStop(0.35, i ? "rgba(96,165,250,.6)" : "rgba(250,204,21,.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax, ay, s * 2.4, 0, 2 * Math.PI); ctx.fill(); });
        ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 2 * Math.PI); ctx.fill();
      } else if (b.type === "blackhole") {
        const rot = now / 700;
        for (let i = 0; i < 3; i++) { ctx.strokeStyle = `rgba(251,${146 + i * 30},60,${0.55 - i * 0.15})`; ctx.lineWidth = 3 - i * 0.6;
          ctx.beginPath(); ctx.ellipse(x, y, s * (2 + i * 0.35), s * (0.7 + i * 0.12), 0.35, rot + i, rot + i + Math.PI * 1.6); ctx.stroke(); }
        const g = ctx.createRadialGradient(x, y, s * 0.7, x, y, s * 1.5); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.7, "rgba(251,191,36,.35)"); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 1.5, 0, 2 * Math.PI); ctx.fill(); ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(x, y, s * 0.8, 0, 2 * Math.PI); ctx.fill();
      } else if (b.type === "repulsor") {
        for (let i = 0; i < 3; i++) { const ph = ((now / 1600 + i / 3) % 1); ctx.strokeStyle = `rgba(125,211,252,${(1 - ph) * 0.7})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, s * (0.6 + ph * 3), 0, 2 * Math.PI); ctx.stroke(); }
        ctx.fillStyle = "#e0f2fe"; ctx.beginPath(); ctx.arc(x, y, s * 0.5, 0, 2 * Math.PI); ctx.fill();
      }
      const hp = health(b);
      if (hp != null) {   // system health ring
        ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, s + 9, 0, 2 * Math.PI); ctx.stroke();
        ctx.strokeStyle = hp >= 70 ? "#4ade80" : hp >= 40 ? "#facc15" : "#f87171"; ctx.beginPath(); ctx.arc(x, y, s + 9, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * hp / 100); ctx.stroke();
      }
      if (sel) { ctx.strokeStyle = "#e0f2fe"; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, s + 15, now / 900, now / 900 + 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); }
      const count = (bodyCaptured.get(b.id) || []).length + (b.type === "repulsor" ? [...repelled.values()].filter(v => v === b).length : 0);
      const txt = `${bodyName(b).toUpperCase()}`.slice(0, 40), sub = b.type === "blackhole" ? `${count} TO REVIEW` : b.type === "repulsor" ? `${count} PUSHED` : `${count} IN ORBIT${hp != null ? ` · ${hp}% HEALTHY` : ""}`;
      const nameFont = `600 10.5px ${css("--vg-mono")}`, subFont = `500 9.5px ${css("--vg-mono")}`;
      ctx.font = subFont; const subW = ctx.measureText(sub).width; ctx.font = nameFont; const cw = Math.max(subW, ctx.measureText(txt).width);
      const box = captionBox(x, y, s, cw, marks), cx = box[0] + cw / 2, top = box[1];
      bodySpots.push({ home: captionBox(x, y, s, cw, []), box });
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = "#e0f2fe"; ctx.fillText(txt, cx, top);
      ctx.fillStyle = "rgba(186,230,253,.65)"; ctx.font = subFont; ctx.fillText(sub, cx, top + 13);
    }
    labelRects = [];
    labelRects.push(...bodySpots.map(c => c.box));
    drawLabels(order.slice().sort((a, b) => P.get(b.id).depth - P.get(a.id).depth), litSet, st.focusDist, font, "#e0f2fe", "#000", true);
    if (st.placing) {   // where to click, said once, under the toolbar and the Paused pill when it shows
      const pill = $(".vg-pausepill"), y = pill.hidden ? 64 : pill.getBoundingClientRect().bottom - cv.getBoundingClientRect().top + 10;
      const hint = `${MOBILE ? "TAP" : "CLICK IN"} SPACE TO PLACE A ${BODY[st.placing].label.toUpperCase()}`; ctx.font = `600 12px ${css("--vg-mono")}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
      const hw = ctx.measureText(hint).width + 16; ctx.fillStyle = "rgba(4,8,22,.82)"; ctx.fillRect(W / 2 - hw / 2, y - 5, hw, 22); ctx.fillStyle = "#e0f2fe"; ctx.fillText(hint, W / 2, y); }
    // supernovas: talked about in your dailies, never linked -- they flare until you link them
    const now2 = now || performance.now();
    for (const [id, cnt] of saidUnlinked) {
      const p = P.get(id); if (!p || p.a < 0.3) continue;
      const pulse = 0.5 + 0.5 * Math.sin(now2 / 300 + hash(id) % 7), R = (8 + Math.min(18, cnt * 1.5)) * Math.max(0.6, Math.pow(cam.k, 0.6)) * (0.8 + pulse * 0.4);
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(0.3, "rgba(253,186,116,.55)"); g.addColorStop(1, "rgba(253,186,116,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = `rgba(254,215,170,${0.35 + pulse * 0.4})`; ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + now2 / 4000; ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * R * 0.5, p.y + Math.sin(a) * R * 0.5); ctx.lineTo(p.x + Math.cos(a) * R * 1.5, p.y + Math.sin(a) * R * 1.5); ctx.stroke(); }
      ctx.globalCompositeOperation = "source-over";
    }
    // task moons: each open task is a small moon around its note
    moonSpots = [];
    if (cam.k > 0.45) for (const n of order) {
      if (!n.tasks || special(n)) continue; const p = P.get(n.id); if (!p || p.a < 0.3) continue;
      const k = Math.min(n.tasks, 6);
      for (let i = 0; i < k; i++) {
        const a = now2 / (1400 + i * 260) + i * 2 * Math.PI / k, rr = p.r + 5 + i * 2.2, x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr * 0.55;
        ctx.fillStyle = "rgba(186,230,253,.85)"; ctx.beginPath(); ctx.arc(x, y, 1.7, 0, 2 * Math.PI); ctx.fill();
        moonSpots.push([x, y, n.id]);
      }
    }
    // constellations: your saved views, traced in gold across the background
    constSpots = [];
    savedViews.filter(v => !v.cosmos).forEach(v => {
      const set = v.focus && byId[v.focus] ? [v.focus, ...nb[v.focus]] : active.filter(n => !special(n) && !(v.hiddenClusters || []).includes(n.cluster)).map(n => n.id);
      const stars = set.filter(id => P.has(id)).sort((a, b) => byId[b].bc - byId[a].bc).slice(0, 7);
      if (stars.length < 2) return;
      ctx.strokeStyle = "rgba(251,191,36,.28)"; ctx.lineWidth = 1; ctx.setLineDash([1, 4]); ctx.beginPath();
      stars.forEach((id, i) => { const q = P.get(id); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke(); ctx.setLineDash([]);
      stars.forEach(id => { const q = P.get(id); ctx.fillStyle = "rgba(253,230,138,.9)"; ctx.beginPath(); ctx.arc(q.x, q.y, 2.2, 0, 2 * Math.PI); ctx.fill(); });
      const q = P.get(stars[0]), label = `✦ ${v.name.toUpperCase()}`;
      ctx.font = `600 10px ${css("--vg-mono")}`; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.fillStyle = "rgba(253,230,138,.85)";
      const w = ctx.measureText(label).width; ctx.fillText(label, q.x + 6, q.y - 6); constSpots.push([q.x + 6, q.y - 18, w, 14, v]);
    });
    // ship mode reticle
    if (st.ship) {
      ctx.strokeStyle = "rgba(125,211,252,.8)"; ctx.lineWidth = 1.2; const cx = W / 2, cy = H / 2;
      ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 2 * Math.PI); ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 18, cy); ctx.moveTo(cx + 18, cy); ctx.lineTo(cx + 26, cy);
      ctx.moveTo(cx, cy - 26); ctx.lineTo(cx, cy - 18); ctx.moveTo(cx, cy + 18); ctx.lineTo(cx, cy + 26); ctx.stroke();
      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > 1) { ctx.strokeStyle = "rgba(224,242,254,.25)"; for (let i = 0; i < 14; i++) { const h = hash("s" + i), x = (h % 1000) / 1000 * W, y = ((h >>> 10) % 1000) / 1000 * H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ship.vx * 3, y + ship.vy * 3); ctx.stroke(); } }
      ctx.fillStyle = "rgba(186,230,253,.8)"; ctx.font = `600 10px ${css("--vg-mono")}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(MOBILE ? "SHIP · TAP A BODY OR SPACE TO WARP" : "SHIP · WASD TO FLY · Q/E ZOOM · CLICK TO WARP", cx, 60);
    }
  }
  const stopPlacing = () => { st.placing = null; root.classList.remove("is-placing"); $$(".vg-dockbtn").forEach(x => x.setAttribute("aria-pressed", "false")); };
  function placeBody(type, sx, sy) {
    const at = toWorld(sx, sy);
    if (!at) return toast("Turn the sky until the floor faces you, then place it", "warn");
    const [x, y] = at, b = { id: "b" + Date.now().toString(36), type, x, y, target: null, name: "" };
    if (st.three) b.lift = 0;   // on the floor, where it was clicked
    if (type === "blackhole") {   // each black hole collects something different; once every kind is placed, open the first
      const holes = cos.bodies.filter(x => x.type === "blackhole"), used = new Set(holes.map(x => x.target));
      b.target = Object.keys(BH_FILTERS).find(k => !used.has(k));
      if (!b.target) { stopPlacing(); selectBody(holes[0].id); return toast("Every kind of black hole is already placed"); }
    }
    if (type === "binary") b.target = mocs.slice(0, 2).map(m => m.id).filter(id => byId[id]);
    cos.bodies.push(b);
    if (cos.auto.motion) { if (type === "planet") releaseBody(b, 0, 0); else circularHere(b, null); }
    if (st.three && b.parent) b.lift = -bodyZ(parentOf(b));
    stopPlacing();
    cosmosCapture(); selectBody(b.id); persistSoon(); alpha = Math.max(alpha, 0.4); kick();
    if (type === "star" || type === "planet" || type === "repulsor") toast(type === "star" ? "Pick the note or map this star is" : "Type a search for this " + BODY[type].label.toLowerCase());
  }
  // ---- seed the sky from the vault: stars on the biggest maps and the Context notes, planets on the main project tags.
  // One rule set (SEED) decides what is proposed; the preview and the accept step both read its result, and anything
  // already in the sky is left out so running it twice proposes nothing new.
  const SEED = { maps: 6, minMapNotes: 3, contexts: 4, tags: 4, minTagNotes: 5, tagPrefix: "project/", contextName: /\bContext$/ };
  // "Fleet Maintenance", "Fleet Maintenance - Context" and project/fleet-maintenance are one subject: one body each
  const subjectOf = name => String(name).replace(/(\s+-)?\s+Context$/, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function seedProposal() {
    const sky = cos.bodies.filter(b => (b.type === "star" || b.type === "planet") && b.target);
    const taken = new Set(sky.map(b => subjectOf(b.type === "planet" ? String(b.target).replace(/^tag:\s*/i, "").replace(SEED.tagPrefix, "") : bodyName(b))));
    const held = new Set(); sky.forEach(b => { if (b.type === "star") { held.add(b.target); anchorNb(b.target).forEach(id => held.add(id)); } else nodes.filter(matchQuery(b.target)).forEach(n => held.add(n.id)); });
    // proposed only when its subject has no body yet and it would bring in a note no body lists
    const out = [], propose = (p, ids) => { const subject = subjectOf(p.name); if (taken.has(subject) || !ids.some(id => !held.has(id))) return; taken.add(subject); out.push({ ...p, count: ids.length }); };
    const star = (target, name, kind) => propose({ type: "star", target, name, kind }, [...anchorNb(target)]);
    mocs.filter(m => byId[m.id] && (m.members || []).length >= SEED.minMapNotes).sort((a, b) => b.members.length - a.members.length || a.title.localeCompare(b.title)).slice(0, SEED.maps).forEach(m => star(m.id, m.title, "Map"));
    nodes.filter(n => !n.ghost && !n.moc && SEED.contextName.test(n.name)).sort((a, b) => b.bc - a.bc || a.name.localeCompare(b.name)).slice(0, SEED.contexts).forEach(n => star(n.id, n.name, "Context"));
    const tagged = {}; nodes.forEach(n => !n.ghost && (n.tags || []).forEach(t => { if (t.startsWith(SEED.tagPrefix)) (tagged[t] = tagged[t] || []).push(n.id); }));
    Object.entries(tagged).filter(([, ids]) => ids.length >= SEED.minTagNotes).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, SEED.tags)
      .forEach(([t, ids]) => propose({ type: "planet", target: "tag:" + t, name: t.slice(SEED.tagPrefix.length), kind: "Tag" }, ids));
    return out;
  }
  function acceptSeed(items) {
    const before = Object.fromEntries(cos.bodies.map(b => [b.id, Object.fromEntries(ORBIT_KEYS.map(k => [k, b[k]]))]));
    const added = items.map((it, i) => ({ id: "b" + Date.now().toString(36) + i, type: it.type, x: 0, y: 0, target: it.target, name: "" }));
    cos.bodies.push(...added);
    if (cos.auto.motion) arrangeOrbits(false); else { cosmosCapture(); persistSoon(); kick(); }
    toast(`Added ${added.length} ${added.length === 1 ? "body" : "bodies"}`, "ok", () => {
      const gone = new Set(added.map(b => b.id)); cos.bodies = cos.bodies.filter(b => !gone.has(b.id));
      cos.bodies.forEach(b => before[b.id] && ORBIT_KEYS.forEach(k => { b[k] = before[b.id][k]; })); cos.bodies.forEach(placeFromOrbit); trails.clear(); noteTrails.clear(); cosmosCapture(); persistSoon(); kick(); });
  }
  function seedPreview() {
    select(null); st.body = null; const box = $(".vg-inspector"), items = seedProposal(); box.hidden = false; root.classList.add("has-inspector");
    const rows = items.map((it, i) => `<label class="vg-seed-row"><input type="checkbox" data-seed="${i}" checked> <span class="vg-chip" style="--c:#fbbf24">${BODY[it.type].glyph} ${esc(it.kind)}</span> <b>${esc(it.name)}</b> <span class="vg-muted">${plural(it.count, "note")}</span></label>`).join("");
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:#fbbf24">✦ Populate from the vault</span><button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${items.length ? `${items.length} bodies proposed` : "Nothing new to add"}</h2>
      <div class="vg-muted vg-ins-path">${items.length ? "Maps, Context notes and project tags that have no body yet." : "Every map, Context note and project tag that qualifies is already covered."}</div>
      ${rows ? `<div class="vg-ins-sec">${rows}</div><div class="vg-ins-actions vg-wrap"><button class="vg-btn" data-seed="go">Add selected</button><button class="vg-btn vg-btn-ghost" data-seed="cancel">Cancel</button></div>` : `<div class="vg-ins-actions vg-wrap"><button class="vg-btn vg-btn-ghost" data-seed="cancel">Close</button></div>`}`;
    const close = () => { box.hidden = true; root.classList.remove("has-inspector"); };
    box.querySelector(".vg-ins-close").onclick = close;
    box.querySelector('[data-seed="cancel"]').onclick = close;
    const go = box.querySelector('[data-seed="go"]');
    if (go) go.onclick = () => { const pick = [...box.querySelectorAll('input[data-seed]')].filter(c => c.checked).map(c => items[+c.dataset.seed]); close(); if (pick.length) acceptSeed(pick); };
  }
  function selectBody(id) {
    const unfolded = st.body === id && !!$(".vg-inspector details.ds-more[open]");   // a changed setting re-renders: keep the fold as it was
    select(null); st.body = id; const b = cos.bodies.find(x => x.id === id); if (!b) { st.body = null; return; }
    st.follow = cos.auto.motion ? id : null;
    const box = $(".vg-inspector"); box.hidden = false; root.classList.add("has-inspector");
    const got = (bodyCaptured.get(b.id) || []).filter(i => byId[i]), hp = health(b), kept = (cos.kept || []).filter(i => byId[i]);
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`;
    const noteOpts = cur => mocs.filter(m => byId[m.id]).map(m => opt(m.id, "Map · " + m.title, cur)).join("") + ranked.slice(0, 40).map(i => opt(i, byId[i].name, cur)).join("");
    const cfg = b.type === "star" ? `<div class="vg-field"><span class="vg-flabel">Centre</span><button class="vg-btn" data-b="pick">${icon("search", 14)} ${b.target && byId[b.target] ? esc(byId[b.target].name) : "Choose a note or map…"}</button></div>`
      : b.type === "binary" ? `<div class="vg-field"><span class="vg-flabel">Stars</span><select class="vg-select" data-b="ba">${noteOpts((b.target || [])[0])}</select><select class="vg-select" data-b="bb">${noteOpts((b.target || [])[1])}</select></div>`
      : b.type === "blackhole" ? `<div class="vg-field"><span class="vg-flabel">Swallows</span><select class="vg-select" data-b="filter">${Object.entries(BH_FILTERS).map(([k, l]) => opt(k, l, b.target)).join("")}</select></div>`
      : `<div class="vg-field"><span class="vg-flabel">Search</span><input class="vg-input" data-b="query" value="${esc(b.target || "")}" placeholder="tag:technology/aws · folder:02-Projects · cluster:5 · moc:Odoo · words" list="vg-q-suggest">
         <datalist id="vg-q-suggest">${[...new Set(nodes.flatMap(n => n.tags || []))].sort().slice(0, 200).map(x => `<option value="tag:${esc(x)}">`).join("")}${mocs.map(m => `<option value="moc:${esc(m.title)}">`).join("")}</datalist></div>`;
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:#fbbf24">${BODY[b.type].glyph} ${BODY[b.type].label}</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${esc(bodyName(b))}</h2><div class="vg-muted vg-ins-path">${esc(BODY[b.type].hint)}</div>
      ${hp != null ? `${VGParts.cards([{ value: got.length, label: "in orbit" }, { value: `${hp}%`, label: "healthy" }, { value: got.filter(i => inMoc(i) === false).length, label: "not in a map" }], { small: true })}<div class="vg-muted vg-lens-note">Healthy averages three things across its notes: being on a map, having at least two links, and being edited recently.</div>` : ""}
      <div class="vg-ins-actions vg-wrap"><button class="vg-btn" data-b="light">${icon("target", 14)} Light up</button><button class="vg-btn vg-btn-ghost" data-b="del">Remove body</button></div>
      ${VGParts.more({ label: "Settings and orbit", open: unfolded || !got.length, body: `
      <div class="vg-field"><span class="vg-flabel">Name</span><input class="vg-input" data-b="name" value="${esc(b.name || "")}" placeholder="${esc(bodyName(b))}"></div>
      ${cfg}
      ${cos.auto.motion && b.rx != null ? `<div class="vg-physline">${esc(orbitText(b))}</div><div class="vg-muted vg-lens-note">a is its average distance. e is its orbit's shape: 0 is a circle, near 1 a long ellipse. Retrograde means it runs against the others.</div>` : ""}
      ${gmOf(b) ? `<div class="vg-physline">GM ${Math.round(gmOf(b))} · ${b.type === "blackhole" ? `r<sub>s</sub> ${rsOf(b)} · ISCO ${3 * rsOf(b)}` : b.type === "binary" ? `binary period ${Math.round(2 * Math.PI / Math.sqrt(2 * gmOf(b) / Math.pow(BIN_SEP, 3)) / 60)} s` : `orbit 1 link out: ${periodSec(b, 85).toFixed(1)} s · 3 links: ${periodSec(b, 195).toFixed(1)} s`} <span class="vg-muted">(Kepler: T = 2π√(r³/GM))</span></div><div class="vg-muted vg-lens-note">GM is how hard it pulls, set by Gravity below.${b.type === "blackhole" ? " r<sub>s</sub> is the event horizon, and ISCO the closest orbit that stays stable." : " T is the time for one lap: further out takes longer."}</div>` : ""}
      <div class="vg-field"><label class="vg-flabel">Gravity <b class="vg-mass-val">${(b.mass || 1).toFixed(1)}×</b></label><input type="range" class="vg-range" data-b="mass" min="0.3" max="3" step="0.1" value="${b.mass || 1}" aria-label="Gravity"></div>` })}
      <div class="vg-ins-sec"><div class="vg-ins-h">${b.type === "blackhole" ? "Review queue" : "Captured"} <span class="vg-count">${got.length}</span></div>
        ${got.sort((x, y) => byId[y].bc - byId[x].bc).slice(0, 40).map(i => b.type === "blackhole"
          ? `<div class="vg-bh-row">${noteRow(i, `${byId[i].age} days since edit · ${esc(clusterName(byId[i].cluster))}`)}<span class="vg-bh-acts">
             ${opts.stampReviewed ? `<button class="vg-btn vg-btn-sm" data-bhr="${esc(i)}" title="Stamp reviewed: today in its frontmatter">Reviewed</button>` : ""}
             ${opts.moveNote ? `<button class="vg-btn vg-btn-sm" data-bha="${esc(i)}" title="Move to ${FOLDERS.archive} (links keep working)">Archive</button>` : ""}
             <button class="vg-btn vg-btn-sm vg-btn-ghost" data-bhk="${esc(i)}" title="Leave this note out of review queues">Keep</button></span></div>`
          : noteRow(i, esc(clusterName(byId[i].cluster)))).join("") || `<div class="vg-empty">Nothing captured yet.</div>`}
        ${b.type === "blackhole" && kept.length ? `<div class="vg-ins-actions"><span class="vg-muted">${kept.length} kept out of review</span><button class="vg-btn vg-btn-sm vg-btn-ghost" data-b="unkeep">Put back</button></div>` : ""}</div>`;
    const q = s => box.querySelector(`[data-b="${s}"]`), changed = () => { cosmosCapture(); persistSoon(); alpha = Math.max(alpha, 0.4); kick(); if (st.body === b.id) selectBody(b.id); };
    box.querySelector(".vg-ins-close").onclick = () => { st.body = null; box.hidden = true; root.classList.remove("has-inspector"); };
    q("name").onchange = e => { b.name = e.target.value.trim(); changed(); };
    q("mass").oninput = e => { b.mass = +e.target.value; box.querySelector(".vg-mass-val").textContent = b.mass.toFixed(1) + "×"; alpha = Math.max(alpha, 0.4); kick(); persistSoon(); };
    if (q("pick")) q("pick").onclick = () => openPalette({ pickFor: b.id });
    if (q("ba")) q("ba").onchange = e => { b.target = [e.target.value, (b.target || [])[1]]; changed(); };
    if (q("bb")) q("bb").onchange = e => { b.target = [(b.target || [])[0], e.target.value]; changed(); };
    if (q("filter")) q("filter").onchange = e => { b.target = e.target.value; changed(); };
    if (q("query")) q("query").onchange = e => { b.target = e.target.value.trim(); changed(); };
    q("light").onclick = () => setHighlight(new Set(got), bodyName(b));
    box.querySelectorAll("[data-bhr]").forEach(x => x.onclick = async e => { e.stopPropagation(); const id = x.dataset.bhr;
      if (await VGActions.run("current", byId[id], actionCtx(), e)) changed(); });
    box.querySelectorAll("[data-bha]").forEach(x => x.onclick = async e => { e.stopPropagation(); const id = x.dataset.bha;
      if (await VGActions.run("archive", byId[id], actionCtx(), e)) { cos.gone = [...(cos.gone || []), id]; changed(); } });
    box.querySelectorAll("[data-bhk]").forEach(x => x.onclick = e => { e.stopPropagation(); const id = x.dataset.bhk; cos.kept = [...new Set([...(cos.kept || []), id])]; logDiscovery(`Kept ${byId[id].name}`); changed();
      toast(`Kept ${byId[id].name} out of review`, "ok", () => { cos.kept = cos.kept.filter(k => k !== id); changed(); }); });
    if (q("unkeep")) q("unkeep").onclick = () => { cos.kept = []; changed(); };
    q("del").onclick = () => { cos.bodies = cos.bodies.filter(x => x !== b); st.body = null; box.hidden = true; root.classList.remove("has-inspector"); cosmosCapture(); persistSoon(); kick(); };
    wire(box); wireSheet(box);
  }
  function seedCosmos() {   // first visit: each map of content becomes a star, plus a black hole for stale notes
    const ms = mocs.filter(m => byId[m.id]).slice(0, 6);
    ms.forEach((m, i) => { const a = i / Math.max(1, ms.length) * 2 * Math.PI; cos.bodies.push({ id: "b" + i + Date.now().toString(36), type: "star", x: Math.cos(a) * 340, y: Math.sin(a) * 260, target: m.id, name: "" }); });
    cos.bodies.push({ id: "bh" + Date.now().toString(36), type: "blackhole", x: -40, y: -470, target: "stale", name: "" });
  }

  // ---- game layer: XP, ranks, streak and achievements over the Today list, all measured from the vault itself
  const RANKS = [[0, "Cadet"], [50, "Navigator"], [150, "Cartographer"], [300, "Astronomer"], [600, "Architect"]];
  const rankOfXp = xp => RANKS.filter(r => xp >= r[0]).pop()[1];
  const ACH = [
    { id: "first", name: "First contact", hint: "Do one of the day's three", test: () => (cos.done || []).length >= 1 || !!(cos.daily && cos.daily.quests.some(q => q.done)) },
    { id: "wormholes", name: "Wormhole engineer", hint: "Link 5 suggested pairs", test: () => (cos.log || []).filter(e => /^Linked/.test(e.text)).length >= 5 },
    { id: "cartographer", name: "Cartographer", hint: "Every topic of 6+ notes has a map", test: () => DATA.clusters.filter(c => c.size >= 6).every(c => mocOf[c.id]) },
    { id: "complete", name: "Complete atlas", hint: "A map lists every note in its topic", test: () => mocs.some(m => m.clusters.every(c => !(m.missing[c] || []).length)) },
    { id: "nebula", name: "Nebula tamer", hint: "Fewer than 150 unlinked notes", test: () => nodes.filter(n => n.isolated && !special(n)).length < 150 },
    { id: "gardener", name: "Gardener", hint: "Act on 5 suggestions between two analyses", test: () => ((DATA.changes || {}).acted || []).length >= 5 },
    { id: "constellations", name: "Constellations", hint: "Save 3 views", test: () => savedViews.length >= 3 },
  ];

  // ---- game: XP for real actions, streaks, daily quests, weekly challenge, vault health, themes
  // XP only ever comes from things that changed the vault (or your review queue) -- never from clicking around.
  const XP_FOR = [[/^Linked/, 10], [/^Added/, 5], [/^Checked off/, 3], [/^Cancelled/, 1], [/^Completed/, 5], [/^Reviewed/, 3], [/^Moved/, 3], [/^Archived/, 2], [/^Logged an update/, 4],
    [/^(Hub note|Bridge note|Map note)/, 15], [/^Applied/, 10], [/^Dismissed/, 1], [/^Kept/, 1]];
  const THEMES = {
    classic: { name: "Classic", xp: 0, star: ["255,247,214", "253,224,71", "251,146,60"], grid: "#5b8cff" },
    aurora: { name: "Aurora", xp: 50, star: ["220,255,240", "74,222,128", "168,85,247"], grid: "#34d399" },
    solar: { name: "Solar flare", xp: 150, star: ["255,240,230", "251,113,133", "249,115,22"], grid: "#fb7185" },
    gold: { name: "Gold", xp: 300, star: ["255,251,235", "250,204,21", "202,138,4"], grid: "#facc15" },
    prism: { name: "Prism", xp: 600, star: ["240,249,255", "56,189,248", "232,121,249"], grid: "#a78bfa" },
  };
  const theme = () => THEMES[cos.theme] && cos.xp >= THEMES[cos.theme].xp ? THEMES[cos.theme] : THEMES.classic;
  function awardXp(n, why) {
    if (!n) return;
    const before = rankOfXp(cos.xp); cos.xp += n;
    const after = rankOfXp(cos.xp);
    if (after !== before) { celebrate(`Rank up: ${after}`); toast(`Rank up — you're now ${after}!`, "ok"); const th = Object.values(THEMES).find(x => x.xp === RANKS.find(r => r[1] === after)[0]); if (th) toast(`Unlocked the ${th.name} Cosmos theme`, "ok"); }
    persistSoon();
  }
  function streak() {
    const days = new Set((cos.log || []).filter(e => !/^Warped/.test(e.text)).map(e => e.date));
    let d = new Date(), n = 0;
    if (!days.has(localDay(d))) d.setDate(d.getDate() - 1);   // today not done yet: the streak still stands
    while (days.has(localDay(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function vaultHealth() {
    const notes = nodes.filter(n => !special(n)), iso = notes.filter(n => n.isolated).length;
    const big = DATA.clusters.filter(c => c.size >= 6), size = big.reduce((s, c) => s + c.size, 0);
    const covered = big.reduce((s, c) => { const m = mocOf[c.id]; return s + (m ? c.size - (m.missing[c.id] || []).length : 0); }, 0);
    const fresh = notes.filter(n => !staleFor(n, Q.stale_days)).length / Math.max(1, notes.length);
    return Math.round(100 * (0.4 * (1 - iso / Math.max(1, notes.length)) + 0.35 * (size ? covered / size : 0) + 0.25 * fresh));
  }
  const questDone = q => VGRules.questDone(q, liveGraph);
  function ensureDaily() {
    if (cos.daily && cos.daily.date === today()) return;
    cos.daily = { date: today(), bonus: false, quests: VGRules.todayPick(todayItems()) };
  }
  // the next item not already picked, to fill a pick that was hidden or skipped
  const nextPick = () => { const have = new Set(cos.daily.quests.map(q => q.key)); return VGRules.todayPick(todayItems().filter(it => !have.has(it.key)), 1)[0]; };
  // "Not for me" (from the sidebar or another device): the item goes, and stays gone; a pick is replaced with the next
  // item so the day still has three
  function hideGameItem(key) {
    cos.hidden = [...new Set([...(cos.hidden || []), key])].slice(-500);
    if (cos.daily && cos.daily.quests && cos.daily.quests.some(q => q.key === key)) {
      cos.daily.quests = cos.daily.quests.filter(q => q.key !== key);
      const next = nextPick(); if (next) cos.daily.quests.push(next);
    }
    updateGame(false); persistSoon();
  }
  const weekStart = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localDay(d); };
  const weeklyCount = () => (cos.log || []).filter(e => e.date >= weekStart() && /^Linked/.test(e.text)).length;
  function updateDaily(announce) {
    ensureDaily();
    cos.daily.quests.forEach(q => { if (!q.done && questDone(q)) { q.done = true; awardXp(8, "quest"); if (announce) toast(`Daily quest done: ${q.title} · +8 XP`, "ok"); } });
    if (!cos.daily.bonus && cos.daily.quests.length && cos.daily.quests.every(q => q.done)) { cos.daily.bonus = true; awardXp(25, "daily bonus"); if (announce) { celebrate("All daily quests"); toast("All three daily quests done · +25 XP", "ok"); } }
    const wk = weekStart();
    if (!cos.weekly || cos.weekly.week !== wk) cos.weekly = { week: wk, claimed: false };
    if (!cos.weekly.claimed && weeklyCount() >= 10) { cos.weekly.claimed = true; awardXp(50, "weekly"); if (announce) { celebrate("Weekly challenge"); toast("Weekly challenge: 10 links this week · +50 XP", "ok"); } }
  }
  // celebration bursts (screen space; drawn over any view)
  const bursts = [];
  function celebrate(label) {
    if (reducedMotion() || !W) return;
    const cols = ["#fbbf24", "#38bdf8", "#4ade80", "#f472b6", "#a78bfa"];
    bursts.push({ x: W / 2, y: H / 2, t0: performance.now(), label, parts: Array.from({ length: 70 }, (_, i) => { const a = Math.random() * 2 * Math.PI, v = 2 + Math.random() * 6; return [Math.cos(a) * v, Math.sin(a) * v - 2, cols[i % cols.length]]; }) });
    kick();
  }
  function drawBursts(now) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i], t = (now - b.t0) / 1000; if (t > 1.8) { bursts.splice(i, 1); continue; }
      for (const [vx, vy, c] of b.parts) { const x = b.x + vx * t * 60, y = b.y + vy * t * 60 + 90 * t * t; ctx.globalAlpha = Math.max(0, 1 - t / 1.8); ctx.fillStyle = c; ctx.fillRect(x, y, 3, 3); }
      ctx.globalAlpha = Math.max(0, 1 - t / 1.8); ctx.fillStyle = "#fde68a"; ctx.font = `700 18px ${css("--vg-mono")}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(b.label.toUpperCase(), b.x, b.y - 40 - t * 20);
    }
    ctx.globalAlpha = 1;
    return bursts.length > 0;
  }

  // A pick built on a suggestion that no longer exists (relinked elsewhere, dismissed, or the analysis no longer
  // finds the pair related) is dropped, not left as a dead end.
  const stillSuggested = (a, b) => links.some(l => VGRules.isSuggestion(l) && ((l.s.id === a && l.t.id === b) || (l.s.id === b && l.t.id === a)));
  const stillValid = m => VGRules.missionValid(m, liveGraph);
  function updateGame(announce) {
    if (cos.daily && cos.daily.quests) cos.daily.quests = cos.daily.quests.filter(q => q.done || stillValid(q));
    updateDaily(announce);
    ACH.forEach(a => { if (!cos.ach[a.id] && a.test()) { cos.ach[a.id] = today(); if (announce) { toast(`Achievement unlocked: ${a.name}`, "ok"); celebrate(a.name); } } });
    persistSoon();
  }
  $$(".vg-dockbtn").forEach(b => b.onclick = () => {
    const on = st.placing !== b.dataset.body; st.placing = on ? b.dataset.body : null;
    $$(".vg-dockbtn").forEach(x => x.setAttribute("aria-pressed", x === b && on)); root.classList.toggle("is-placing", on);
    if (on) toast(`${BODY[b.dataset.body].hint}.`); dirty = true; kick();
  });
  $$(".vg-arrangebtn").forEach(b => b.onclick = () => arrangeOrbits(true));
  $$(".vg-seedbtn").forEach(b => b.onclick = () => seedPreview());
  $$(".vg-autobtn").forEach(b => b.onclick = () => { const k = b.dataset.auto; cos.auto[k] = !cos.auto[k]; b.setAttribute("aria-pressed", cos.auto[k]); if (isCosmos()) cosmosCapture(); persistSoon(); alpha = Math.max(alpha, 0.2); kick(); });
  // ---- deeper cosmos: moons, supernovas, constellations, time travel, expeditions, ship
  let moonSpots = [], constSpots = [];
  const ship = { vx: 0, vy: 0, keys: new Set() };
  function shipStep() {
    const acc = 0.9 / Math.max(0.3, Math.sqrt(cam.k)), k = ship.keys;
    if (k.has("w") || k.has("arrowup")) ship.vy += acc; if (k.has("s") || k.has("arrowdown")) ship.vy -= acc;
    if (k.has("a") || k.has("arrowleft")) ship.vx += acc; if (k.has("d") || k.has("arrowright")) ship.vx -= acc;
    if (k.has("q")) cam.k = Math.max(0.05, cam.k * 0.985); if (k.has("e")) cam.k = Math.min(8, cam.k * 1.015);
    ship.vx *= 0.92; ship.vy *= 0.92; cam.tx += ship.vx; cam.ty += ship.vy; cam.userMoved = true;
    return Math.abs(ship.vx) + Math.abs(ship.vy) > 0.05 || k.size > 0;
  }
  function warpTo(sx, sy) {
    const b = bodyHit(sx, sy), [px, py] = b ? toScreen(b.x, b.y, bodyZ(b)) : [sx, sy], k = b ? Math.max(cam.k, 1.2) : cam.k, r = k / cam.k;
    animateTo({ tx: -(px - W / 2 - cam.tx) * r, ty: -(py - H / 2 - cam.ty) * r, k }, 900);
    if (b) logDiscovery(`Warped to ${bodyName(b)}`);
  }
  function setShip(on) {
    st.ship = on; ship.vx = ship.vy = 0; ship.keys.clear();
    $$(".vg-shipbtn").forEach(x => x.setAttribute("aria-pressed", on)); root.classList.toggle("is-ship", on);
    if (on) toast(MOBILE ? "Ship mode — tap a body or open space to warp there" : "Ship mode — WASD to fly, Q/E to zoom, click to warp"); dirty = true; kick();
  }
  holdKeys({ up: k => ship.keys.delete(k), all: () => ship.keys.clear() });
  // Time-lapse: the vault as it was, in every view, with one control (the toolbar's clock, or T). The notes come in the
  // order they were born: it plays from the first, the slider goes to any point, and Close returns to now. `replay` holds
  // the point in time; baseVisible() filters by it, which is the one thing every view reads, and st.timeAt says the date
  // for the views that also redraw their own history from it (weather, tree rings). Undated notes (maps, people) come last.
  function startTime() {
    if (SCENES[st.view] && SCENES[st.view].game) { toast("Time-lapse isn't available in this view", "warn"); return; }
    const pool = nodes.filter(n => baseVisible(n));
    const dated = pool.filter(n => n.born).sort((a, b) => a.born < b.born ? -1 : a.born > b.born ? 1 : b.bc - a.bc);
    if (dated.length < 5) { toast("Not enough creation dates for a time-lapse", "warn"); return; }
    const order = [...dated, ...pool.filter(n => !n.born)].map(n => n.id);
    if (st.focusDist) exitFocus();
    select(null); clearHighlight(); clearMulti();
    if (neural()) brainLayout(false);   // lay out the whole brain once; notes then light up in place
    else if (!isCosmos() && !mapView()) alpha = 0;   // hold the map still: notes appear where they live
    fit(neural() ? n => !special(n) : mapView() ? mapFitPred() : null, 400);
    replay = { order, shown: new Set(), k: 0, playing: false, t0: 0, k0: 0, dur: Math.max(6000, Math.min(20000, order.length * 25)), built: 0, laid: 0 };
    const r = $(".vg-timebar input"); r.max = order.length; $(".vg-timebar").hidden = false; $$(".vg-timebtn").forEach(x => x.setAttribute("aria-pressed", "true")); syncSelects();
    playTime(true); dirty = true; kick();
  }
  // Move to the point where the first k notes exist. From a play it pops the new ones in; a jump back rebuilds the set.
  function timeTo(k, now) {
    const R = replay; k = Math.max(0, Math.min(R.order.length, k));
    if (k < R.k) { R.shown = new Set(R.order.slice(0, k)); R.k = k; }
    for (; R.k < k; R.k++) { R.shown.add(R.order[R.k]); if (now) popAt.set(R.order[R.k], now); }
    const last = byId[R.order[R.k - 1]], first = byId[R.order[0]];
    st.timeAt = R.k >= R.order.length ? null : (last && last.born) || (R.k ? null : first.born);
  }
  function timeShow() {   // the bar and everything drawn from the state
    const R = replay, day = st.timeAt, r = $(".vg-timebar input"); r.value = R.k;
    $(".vg-time-label").textContent = `${day ? VGShared.noon(day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Now"} · ${R.k} / ${R.order.length} notes`;
    rebuild(false);
  }
  function playTime(on) {
    const R = replay; R.playing = on; $(".vg-time-play").textContent = on ? "❚❚" : "▶"; $(".vg-time-play").setAttribute("aria-label", on ? "Pause" : "Play");
    if (on) { if (R.k >= R.order.length) timeTo(0); R.k0 = R.k; R.t0 = performance.now() + (R.k ? 0 : 450); R.built = 0; timeShow(); kick(); }
    else { popAt.clear(); timeShow(); renderToday(); }
  }
  function stepTime(now) {
    const R = replay; if (!R.playing) return;
    const span = R.order.length - R.k0, p = Math.max(0, Math.min(1, (now - R.t0) / (R.dur * span / R.order.length || 1)));
    timeTo(R.k0 + Math.ceil(p * span), now);
    const gap = isCosmos() ? 250 : mapView() ? 120 : 70;   // re-filter the drawn set a few times a second, not every frame
    if (now - R.built > gap || p >= 1) { R.built = now; timeShow();
      if (mapView() && now - R.laid > 700) { R.laid = now; applyMapLayout(false); renderToday(); } }   // views that draw their own history (the strip too)
    if (p >= 1) playTime(false);
  }
  function stopTime() {
    if (!replay) return;
    replay = null; st.timeAt = null; popAt.clear();
    $(".vg-timebar").hidden = true; $$(".vg-timebtn").forEach(x => x.setAttribute("aria-pressed", "false")); syncSelects();
    rebuild(false); renderToday(); dirty = true; kick();
  }
  const toggleTime = () => { if (replay) stopTime(); else startTime(); };
  $(".vg-timebar input").oninput = e => { if (!replay) return; if (replay.playing) { replay.playing = false; $(".vg-time-play").textContent = "▶"; } popAt.clear(); timeTo(+e.target.value); timeShow(); };
  $(".vg-time-play").onclick = () => { if (replay) playTime(!replay.playing); };
  $(".vg-time-close").onclick = () => stopTime();
  $$(".vg-timebtn").forEach(b => b.onclick = () => toggleTime());
  $$(".vg-shipbtn").forEach(b => b.onclick = () => setShip(!st.ship));
  $$(".vg-pausebtn").forEach(b => b.onclick = () => setPaused(!st.paused));
  $(".vg-pausepill").onclick = () => setPaused(false);
  const WARPS = [0.25, 0.5, 1, 2, 4];
  $$(".vg-warpbtn").forEach(b => b.onclick = () => { st.warp = WARPS[(WARPS.indexOf(st.warp || 1) + 1) % WARPS.length]; $$(".vg-warpval").forEach(x => x.textContent = st.warp + "×"); });
