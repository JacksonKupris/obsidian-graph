// science.js - the real methods behind the science views and lenses, with nothing about Obsidian or the screen in them, so each
// can be checked against the textbook result (tests/test_science.js). A view or lens computes here and only draws what it gets.
//   Survival: Kaplan & Meier 1958, Greenwood 1926.
//   Neurons: Lapicque's leaky integrate-and-fire, with Brunel's balanced 80/20 network (2000).
//   Guide search: Cas9's targeting (Jinek et al. 2012) and its off-targets by mismatch count (Hsu et al. 2013).
const VGScienceMake = () => {
  // ---- random numbers that repeat: the same vault gives the same answer
  function rng(seed = 1) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---- a graph as arrays: edges are undirected pairs of names; repeats and self-links are dropped
  function graphOf(ids, pairs) {
    const at = new Map(ids.map((id, i) => [id, i])), adj = ids.map(() => []), seen = new Set(), edges = [];
    for (const [a, b] of pairs) { const i = at.get(a), j = at.get(b); if (i == null || j == null || i === j) continue; const key = i < j ? `${i}|${j}` : `${j}|${i}`; if (seen.has(key)) continue; seen.add(key); adj[i].push(j); adj[j].push(i); edges.push([i, j]); }
    return { ids, at, adj, edges, n: ids.length };
  }

  // ---- repulsion between every pair of points (Barnes & Hut 1986): a group far enough away pushes as one heavy point at its
  // centre, so a step costs about n log n instead of n squared. pts: { x, y, z, vx, vy, vz }; rad: how big each is (two that
  // overlap push apart firmly); push: strength over distance. Changes the velocities; returns how many pushes it worked out.
  const FAR = 0.9, LEAF = 12, DEEP = 24;
  function repel(pts, rad, push, three) {
    const n = pts.length;
    if (n < 2) return 0;
    // flat arrays: this runs every frame while a layout settles
    const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n), R = Float64Array.from(rad);
    for (let i = 0; i < n; i++) { const p = pts[i]; X[i] = p.x; Y[i] = p.y; Z[i] = three ? p.z : 0; }
    const order = new Int32Array(n), spare = new Int32Array(n), at = new Int32Array(9);
    for (let i = 0; i < n; i++) order[i] = i;
    // the cells, each a run of `order`: centre, weight, reach and where to go next (cells are stored parent first)
    const cx = [], cy = [], cz = [], count = [], size2 = [], reach = [], from = [], skip = [], leaf = [];
    function cell(lo, hi, depth) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, sx = 0, sy = 0, sz = 0, big = 0;
      for (let k = lo; k < hi; k++) {
        const i = order[k], x = X[i], y = Y[i], z = Z[i];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
        sx += x; sy += y; sz += z; if (R[i] > big) big = R[i];
      }
      const c = cx.length, m = hi - lo, size = Math.max(x1 - x0, y1 - y0, z1 - z0);
      cx.push(sx / m); cy.push(sy / m); cz.push(sz / m); count.push(m); size2.push(size * size); reach.push(big + 2 + size * 1.75); from.push(lo); skip.push(0); leaf.push(true);
      if (m > LEAF && depth < DEEP && size) {
        leaf[c] = false;
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, part = i => (X[i] > mx ? 1 : 0) | (Y[i] > my ? 2 : 0) | (Z[i] > mz ? 4 : 0);
        at.fill(0);
        for (let k = lo; k < hi; k++) at[part(order[k]) + 1]++;
        for (let q = 1; q < 9; q++) at[q] += at[q - 1];
        const ends = Array.from(at);
        for (let k = lo; k < hi; k++) { const i = order[k]; spare[lo + at[part(i)]++] = i; }
        order.set(spare.subarray(lo, hi), lo);
        for (let q = 0; q < 8; q++) if (ends[q + 1] > ends[q]) cell(lo + ends[q], lo + ends[q + 1], depth + 1);
      }
      skip[c] = cx.length;
      return c;
    }
    cell(0, n, 0);
    const cells = cx.length, far2 = FAR * FAR;
    let worked = 0;
    for (let k = 0; k < n; k++) {
      const i = order[k], x = X[i], y = Y[i], z = Z[i], r = R[i];
      let vx = 0, vy = 0, vz = 0;
      for (let c = 0; c < cells;) {
        let dx = x - cx[c], dy = y - cy[c], dz = z - cz[c], l2 = dx * dx + dy * dy + dz * dz;
        const near = r + reach[c];   // nothing in a group farther than this can overlap this point
        if (size2[c] < far2 * l2 && l2 > near * near) { const w = count[c] * push / l2; worked++; vx += dx * w; vy += dy * w; vz += dz * w; c = skip[c]; continue; }
        if (leaf[c]) {
          for (let q = from[c], end = q + count[c]; q < end; q++) {
            const j = order[q];
            if (j === i) continue;
            dx = x - X[j]; dy = y - Y[j]; dz = z - Z[j]; l2 = dx * dx + dy * dy + dz * dz; worked++;
            if (l2 < 1) { const a = i < j ? i : j, b = i < j ? j : i; dx = (((a * 31 + b) % 7) - 3 || 1) * (i === a ? 1 : -1); l2 = dx * dx; }
            let w = push / l2;
            const min = r + R[j] + 2;
            if (l2 < min * min) { const d = Math.sqrt(l2); w += (min - d) / d * 0.35; }
            vx += dx * w; vy += dy * w; vz += dz * w;
          }
        }
        c++;
      }
      const p = pts[i]; p.vx += vx; p.vy += vy; if (three) p.vz += vz;
    }
    return worked;
  }

  // ---- survival. rows: { t: days followed, event: true when it happened, false when still open (censored) }.
  function kaplanMeier(rows) {
    const list = rows.filter(r => r.t >= 0).slice().sort((a, b) => a.t - b.t), steps = [{ t: 0, s: 1, lo: 1, hi: 1, atRisk: list.length, events: 0, censored: 0 }]; let s = 1, v = 0, i = 0, atRisk = list.length;
    while (i < list.length) {
      const t = list[i].t; let d = 0, c = 0;
      while (i < list.length && list[i].t === t) { if (list[i].event) d++; else c++; i++; }
      if (d) { s *= 1 - d / atRisk; if (atRisk > d) v += d / (atRisk * (atRisk - d)); }
      // Kalbfleisch and Prentice's log-log interval: it stays inside 0 to 1
      let lo = s, hi = s; if (s > 0 && s < 1) { const se = Math.sqrt(v) / Math.abs(Math.log(s)); lo = Math.pow(s, Math.exp(1.96 * se)); hi = Math.pow(s, Math.exp(-1.96 * se)); }
      if (d || c) steps.push({ t, s, lo, hi, atRisk, events: d, censored: c });
      atRisk -= d + c;
    }
    return { steps, n: list.length, events: list.filter(r => r.event).length };
  }
  const survivalAt = (km, t) => { let s = 1; for (const x of km.steps) { if (x.t > t) break; s = x.s; } return s; };
  // of what's still open at t, the share done within w more days: S(t+w)/S(t)
  const conditional = (km, t, w) => { const a = survivalAt(km, t); return a > 0 ? 1 - survivalAt(km, t + w) / a : 0; };
  // The rows for a task's life, from journals [{ date, tasks: [{ mark, text }] }]. The same words in later journals are the same
  // task, first written on the earliest. Done with a date is an event; still open is censored at today. Done with no date, or
  // cancelled, has no known end, and is counted, not guessed at.
  function taskLives(journals, today) {
    const DONE = /✅\s*(\d{4}-\d{2}-\d{2})/, clean = t => String(t).replace(/✅\s*\d{4}-\d{2}-\d{2}/g, "").replace(/\[[^\]]*::[^\]]*\]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
    const days = (a, b) => Math.round((VGShared.utcNoon(b) - VGShared.utcNoon(a)) / VGShared.DAY_MS), by = new Map();
    for (const j of journals || []) for (const t of j.tasks || []) { const key = clean(t.text); if (!key) continue; const m = String(t.text).match(DONE), mark = String(t.mark || " ").toLowerCase(); let e = by.get(key); if (!e) by.set(key, e = { text: String(t.text), born: j.date, done: null, open: false, undated: false, cancelled: false, path: j.path, line: t.line });
      if (j.date < e.born) { e.born = j.date; e.path = j.path; e.line = t.line; } if (mark === "x") { if (m && (!e.done || m[1] < e.done)) e.done = m[1]; else if (!m) e.undated = true; } else if (mark === " ") e.open = true; else if (mark === "-") e.cancelled = true; }
    const rows = [], skipped = { undated: 0, cancelled: 0 };
    for (const e of by.values()) {
      if (e.done && e.done >= e.born) rows.push({ ...e, t: days(e.born, e.done), event: true });
      else if (e.open) rows.push({ ...e, t: days(e.born, today), event: false });
      else if (e.cancelled) skipped.cancelled++; else if (e.undated) skipped.undated++;
    }
    return { rows, skipped };
  }

  // how concentrated a share is: Herfindahl's index and its effective number (1/HHI), the usual measure of a market or a bus factor
  function concentration(values) { const t = values.reduce((x, y) => x + y, 0); if (!t) return { hhi: 0, effective: 0, top: 0 }; let h = 0, top = 0; for (const v of values) { const p = v / t; h += p * p; top = Math.max(top, p); } return { hhi: h, effective: 1 / h, top }; }

  // ---- neurons: leaky integrate-and-fire. tau dV/dt = -(V - rest) + R*I, with a spike at threshold, a reset and a refractory
  // period. Real units: millivolts and milliseconds. Between spikes V relaxes exactly, not by small Euler steps. 80% of cells
  // excite and 20% inhibit (Dale's principle), inhibition stronger, which keeps the network firing irregularly at low rates
  // (Brunel 2000) instead of locking into a seizure. A spike reaches its targets after the time the axon takes to carry it.
  const LIF = { rest: -70, threshold: -55, reset: -75, tau: 20, refractory: 2, epsp: 1.4, ipsp: -5.6 };
  function lifNetwork(g, o = {}) {
    const P = { ...LIF, ...(o.params || {}) }, n = g.n, rand = rng(o.seed || 5), V = new Float64Array(n).fill(P.rest), until = new Float64Array(n), drive = new Float64Array(n), inhib = new Uint8Array(n), count = new Float64Array(n), delayOf = o.delay || (() => 3), queue = [];
    for (let i = 0; i < n; i++) { V[i] = P.rest + rand() * (P.threshold - P.rest) * 0.9; if (o.inhibitory !== 0 && rand() < (o.inhibitory == null ? 0.2 : o.inhibitory)) inhib[i] = 1; }
    let t = 0, spikes = 0;
    return { P, V, inhib, count, time: () => t, total: () => spikes,
      setDrive(i, mv) { drive[i] = mv; },
      // dt in simulated ms. Returns the spikes of this step: [{ i, j, t, arrive, inhib }], one per outgoing connection
      step(dt, poisson) {
        const out = [], end = t + dt, decay = Math.exp(-dt / P.tau);
        if (queue.length) { let k = 0; for (const q of queue) { if (q.arrive <= end) { if (until[q.j] <= q.arrive) V[q.j] += q.inhib ? P.ipsp : P.epsp; } else queue[k++] = q; } queue.length = k; }
        for (let i = 0; i < n; i++) {
          const inf = P.rest + drive[i]; if (until[i] > end) continue;
          V[i] = inf + (V[i] - inf) * decay;
          if (poisson && poisson(i) > rand()) V[i] += P.epsp;   // background input from outside the network, one synapse at a time
          if (V[i] >= P.threshold) { V[i] = P.reset; until[i] = end + P.refractory; count[i]++; spikes++; const f = { i, t: end, inhib: !!inhib[i], to: [] }; for (const j of g.adj[i]) { const arrive = end + delayOf(i, j); queue.push({ j, arrive, inhib: !!inhib[i] }); f.to.push({ j, arrive }); } out.push(f); }
        }
        t = end; return out;
      } };
  }

  // ---- anatomy. A brain in its own frame: x right, y down (the canvas's), z towards the front, on a unit scale where the long
  // axis is 1. Adult proportions: about 167 mm long, 140 wide, 93 high above the base. Directions are unit vectors from the centre.
  const BRAIN = { x: 0.84, y: 0.62, z: 1 };
  const smooth = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
  // cortex: lobes by landmarks. The central sulcus separates frontal from parietal; the Sylvian fissure lifts off the temporal lobe;
  // the parieto-occipital line marks the occipital. The shares below are approximate and have no single source:
  // Tramo et al. 1995 (20 adults, cingulate and insula left out) measured about 28, 20, 26 and 26% in the same order.
  const LOBE_SHARE = { frontal: 0.41, temporal: 0.22, parietal: 0.19, occipital: 0.18 };
  function lobeOf(x, y, z) {
    if (z < -0.62 - y * 0.15) return "occipital";
    if (y > 0.06 + (z < 0 ? -z * 0.1 : z * 0.2) && Math.abs(x) > 0.34 && z < 0.72) return "temporal";
    return z > 0.1 + y * 0.45 ? "frontal" : "parietal";   // the central sulcus leans back towards the top
  }
  // folding: gyri and sulci, from a sum of bent ridges; about a third of cortex's area is on the crowns and the rest is hidden
  // in the folds, which a shell can only suggest. 1 on a crown, 0 at the bottom of a sulcus.
  function gyri(x, y, z) {
    // the zero of each |sin| is a winding line: sulci, with shorter side-branches off them, the way a real cortex folds
    const warp = 3.1 * Math.sin(2.1 * x + 1.3 * y) + 2.3 * Math.sin(1.7 * z - 2.2 * y + 0.7), a = Math.abs(Math.sin(13 * z + warp + 1.1 * Math.sin(4.3 * y))), b = Math.abs(Math.sin(9.7 * y + 0.6 * warp + 3.1 * x)), c = Math.abs(Math.sin(7.1 * x + 0.8 * warp - 6.2 * z));
    return Math.pow(Math.min(a, 0.3 + 0.7 * b, 0.45 + 0.55 * c), 0.6);
  }
  // how far along a unit direction the surface of the cerebrum lies. Returns { r, fold, lobe }.
  function cortexAt(dx, dy, dz) {
    const L = Math.hypot(dx, dy, dz) || 1, x = dx / L, y = dy / L, z = dz / L;
    let r = 1 / Math.hypot(x / BRAIN.x, y / BRAIN.y, z / BRAIN.z);
    // the frontal pole narrows; the base is flatter than the top
    r *= 1 - 0.1 * smooth(0.45, 1, z) * Math.abs(x) * 2 - 0.1 * smooth(0.1, 0.8, y);
    // temporal poles hang below the Sylvian fissure
    const temporal = Math.exp(-((Math.abs(x) - 0.62) ** 2 / 0.05 + (y - 0.42) ** 2 / 0.05 + (z - 0.18) ** 2 / 0.18)); r *= 1 + 0.16 * temporal;
    // the longitudinal fissure, between the hemispheres, deepest on top; and the Sylvian fissure
    const lf = Math.exp(-(x * x) / 0.0028) * smooth(0.45, -0.25, y); r *= 1 - 0.34 * lf;
    const syl = Math.exp(-((y - 0.1 - 0.12 * z) ** 2) / 0.0035) * smooth(0.25, 0.5, Math.abs(x)) * smooth(0.65, 0.3, z) * smooth(-0.55, -0.2, z); r *= 1 - 0.09 * syl;
    const fold = gyri(x, y, z); r *= 1 + 0.05 * (fold - 0.55);
    return { r, fold: fold * (1 - 0.8 * lf) * (1 - 0.6 * syl), lobe: lobeOf(x, y, z) };
  }
  // the cerebellum and brainstem as their own solids, behind and under: fine folia run across it
  const CEREBELLUM = { cx: 0, cy: 0.5, cz: -0.62, rx: 0.5, ry: 0.27, rz: 0.3 };
  const STEM = { cx: 0, cy: 0.66, cz: -0.24, r: 0.085 };
  // spread the topics over the lobes in the lobes' approximate shares of cortex, biggest first into whichever lobe is most under its share.
  // Where a topic lands says nothing about what it's about: real anatomy has no place for "Odoo". Sizes are what's true here.
  function assignLobes(sizes) {
    const names = Object.keys(LOBE_SHARE), have = Object.fromEntries(names.map(k => [k, 0])), total = sizes.reduce((s, x) => s + x.size, 0) || 1, out = {};
    [...sizes].sort((a, b) => b.size - a.size || (a.id > b.id ? 1 : -1)).forEach(c => { const lobe = names.slice().sort((a, b) => (have[a] / total - LOBE_SHARE[a]) - (have[b] / total - LOBE_SHARE[b]))[0]; have[lobe] += c.size; out[c.id] = lobe; });
    return out;
  }
  // a topic's spot: sample the sphere with a repeating golden spiral, keep directions in the lobe, then take them far apart
  function lobeSpots(lobe, count) {
    const all = []; for (let i = 0; i < 1600; i++) { const y = 1 - (i + 0.5) / 1600 * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963, x = Math.cos(th) * rr, z = Math.sin(th) * rr; if (Math.abs(x) > 0.16 && lobeOf(x, y, z) === lobe && y < 0.72) all.push([x, y, z]); }
    if (!all.length) return Array.from({ length: count }, () => [0.5, 0, 0]);
    const out = [all[0]]; while (out.length < count) { let best = all[0], far = -1; for (const p of all) { let m = Infinity; for (const q of out) m = Math.min(m, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2); if (m > far) { far = m; best = p; } } out.push(best); }
    return out;
  }
  // Where every note of the vault sits in the brain: the Neural view, and the library's sample of it. Topics go to lobes in the
  // lobes' approximate shares of cortex, on both hemispheres; the most connecting notes sit in the thalamus, so links between lobes arc
  // through it; maps hover outside their lobe; notes with no topic are the cerebellum.
  //   o: { nodes, active, ranked, topics [{ id }], size (the long half-axis), special(n), hash(id), byInfluence, shuffle(lobe spot) | null }
  //   returns { at: Map id -> [x, y, z], lobes: { topic: 0 frontal, 1 parietal, 2 temporal, 3 occipital }, centre: { topic: unit
  //   direction }, halo(n): for people and notes to write, who keep a place they already have }
  function brainPlaces(o) {
    const { nodes, active, ranked, topics, size, special, hash, byInfluence, shuffle } = o, at = new Map(), lobes = {}, centre = {}, LOBE_NUM = { frontal: 0, parietal: 1, temporal: 2, occipital: 3 };
    const shell = (d, scale = 1) => { const L = Math.hypot(d[0], d[1], d[2]) || 1, r = cortexAt(d[0], d[1], d[2]).r * size * scale; return [d[0] / L * r, d[1] / L * r, d[2] / L * r]; };
    const bridgeNotes = nodes.filter(n => n.bridge && !special(n)).map(n => n.id);
    const core = new Set([...bridgeNotes, ...ranked].slice(0, Math.max(18, bridgeNotes.length)));
    const cl = topics;
    // topics go to lobes in the lobes' approximate shares of cortex, spread apart within each, on both hemispheres
    const noteCount = {}; active.forEach(n => { if (!special(n) && n.cluster >= 0) noteCount[n.cluster] = (noteCount[n.cluster] || 0) + 1; });
    const inLobe = assignLobes(cl.map(c => ({ id: c.id, size: noteCount[c.id] || 1 }))), perLobe = {};
    cl.forEach(c => { const lobe = inLobe[c.id]; (perLobe[lobe] = perLobe[lobe] || []).push(c.id); lobes[c.id] = LOBE_NUM[lobe]; });
    Object.entries(perLobe).forEach(([lobe, ids]) => { const spots = lobeSpots(lobe, ids.length); ids.forEach((id, i) => { centre[id] = spots[i]; }); });
    // lobes go by size, so a new order alone changes nothing: randomized, the topics swap the places themselves
    if (shuffle) { const ids = Object.keys(centre), slots = ids.map(id => [centre[id], lobes[id]]).sort((x, y) => shuffle(x[0]) - shuffle(y[0])); ids.forEach((id, i) => { centre[id] = slots[i][0]; lobes[id] = slots[i][1]; }); }
    const members = {};
    active.forEach(n => { if (!core.has(n.id) && !special(n) && n.cluster >= 0 && centre[n.cluster]) (members[n.cluster] = members[n.cluster] || []).push(n); });
    Object.entries(members).forEach(([c, ms]) => {
      ms.sort(byInfluence);
      const cdir = centre[c], up = Math.abs(cdir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      const u = [cdir[1] * up[2] - cdir[2] * up[1], cdir[2] * up[0] - cdir[0] * up[2], cdir[0] * up[1] - cdir[1] * up[0]];
      const ul = Math.hypot(...u); u.forEach((v, i) => u[i] = v / ul);
      const v = [cdir[1] * u[2] - cdir[2] * u[1], cdir[2] * u[0] - cdir[0] * u[2], cdir[0] * u[1] - cdir[1] * u[0]];
      const spread = 0.04 + 0.26 * Math.sqrt(ms.length / 110);
      ms.forEach((n, j) => {   // golden-angle spiral on the tangent plane around the lobe centre
        const rad = spread * Math.sqrt((j + 0.5) / ms.length), ang = j * 2.399963;
        const d = [0, 1, 2].map(k => cdir[k] + u[k] * Math.cos(ang) * rad + v[k] * Math.sin(ang) * rad);
        // a cell in the cortical sheet, on the near side of the fissure: the two hemispheres don't share grey matter
        if (Math.sign(d[0]) !== Math.sign(cdir[0]) || Math.abs(d[0]) < 0.1) d[0] = Math.sign(cdir[0] || 1) * Math.max(0.1, Math.abs(d[0]));
        const depth = 0.965 + 0.05 * ((hash(n.id) % 100) / 100);
        at.set(n.id, shell(d, depth));
      });
    });
    let ci = 0;
    active.forEach(n => {
      if (core.has(n.id)) {   // inner core: a small sphere of bridge notes
        // the notes everything passes through: the thalamus, the brain's relay, a pair of ovals either side of the midline
        const k = ci++, y = 1 - (k + 0.5) / core.size * 2, rr = Math.sqrt(1 - y * y), th = k * 2.399963, side = k % 2 ? 1 : -1;
        at.set(n.id, [side * size * 0.1 + Math.cos(th) * rr * size * 0.085, size * 0.04 + y * size * 0.08, -size * 0.06 + Math.sin(th) * rr * size * 0.14]);
      } else if (n.moc && centre[n.cluster]) {   // a map hovers just outside the lobe it maps
        at.set(n.id, shell(centre[n.cluster], 1.24));
      } else if (!special(n) && (n.cluster < 0 || !centre[n.cluster])) {   // notes with no topic: the cerebellum, under and behind
        const h = hash(n.id), C = CEREBELLUM, a = (h % 6283) / 1000, b = ((h >>> 12) % 3141) / 1000 - 1.57;
        at.set(n.id, [(C.cx + Math.cos(a) * Math.cos(b) * C.rx) * size, (C.cy + Math.sin(b) * C.ry) * size, (C.cz + Math.sin(a) * Math.cos(b) * C.rz) * size]);
      }
    });
    // people and notes to write: a halo outside the skull, since neither is a cell of this brain
    const halo = n => { const h = hash(n.id), a = (h % 6283) / 1000, b = ((h >>> 12) % 3141) / 1000 - 1.57; return shell([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], n.person ? 1.42 : n.ghost ? 1.3 : 1.22); };
    return { at, lobes, centre, halo };
  }
  // The brain's surface: the folded cerebrum, the cerebellum and the stem, each a grid of points with how deep the fold is (f) and
  // which part it belongs to (l: 0-3 the lobes, 4 cerebellum, 5 stem). LAT: rows on the cerebrum; size: its long half-axis.
  //   returns [{ p: xyz..., f, l, lat, lon }], each grid (lat + 1) x (lon + 1) with the last column meeting the first
  function brainSurface(LAT, size) {
    const solids = [], LON = LAT * 2;
    const solid = (lat, lon, at) => { const p = new Float32Array((lat + 1) * (lon + 1) * 3), f = new Float32Array((lat + 1) * (lon + 1)), l = new Float32Array((lat + 1) * (lon + 1)); for (let a = 0; a <= lat; a++) for (let b = 0; b <= lon; b++) { const th = Math.PI * a / lat, ph = 2 * Math.PI * b / lon, q = at(Math.sin(th) * Math.cos(ph), Math.cos(th) * -1, Math.sin(th) * Math.sin(ph)), i = a * (lon + 1) + b; p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; f[i] = q[3]; l[i] = q[4]; } solids.push({ p, f, l, lat, lon }); };
    const LOBES = { frontal: 0, parietal: 1, temporal: 2, occipital: 3 };
    solid(LAT, LON, (x, y, z) => { const c = cortexAt(x, y, z); return [x * c.r * size, y * c.r * size, z * c.r * size, c.fold, LOBES[c.lobe]]; });
    const C = CEREBELLUM; solid(LAT >> 1, LON >> 1, (x, y, z) => { const folia = Math.abs(Math.sin((y * C.ry + z * C.rz * 0.6) * 62)), bump = 1 + 0.018 * folia, m = 1 - 0.1 * Math.exp(-(x * x) / 0.006); return [(C.cx + x * C.rx * bump) * size, (C.cy + y * C.ry * bump * m) * size, (C.cz + z * C.rz * bump * m) * size, 0.15 + 0.85 * folia, 4]; });
    const B = STEM; solid(24, 32, (x, y, z) => [(B.cx + x * B.r * 0.85) * size, (B.cy + y * B.r * 2.1) * size, (B.cz + z * B.r * 0.9) * size, 0.7, 5]);
    return solids;
  }
  // ---- ecology: trophic levels, by MacKay, Johnson & Sansom (2020). Levine's classic sum assumes food chains run mostly one way: on a
  // network full of loops, as notes are, it can't settle on anything sensible (a real vault came out at level 302). This asks instead:
  // give every note a height so that each link climbs by as close to 1 as it can. That's a least-squares problem, with one answer per
  // connected part, whatever the loops. On a simple chain it's the same as Levine's. out[i]: what note i links to; i feeds on them.
  // incoherence F0 is what's left over: 0 when every link climbs exactly 1, a true hierarchy; 1 when links show no direction at all.
  function trophic(out) {
    const n = out.length, into = Array.from({ length: n }, () => []); out.forEach((a, i) => a.forEach(j => into[j].push(i)));
    const u = Array.from({ length: n }, (_, i) => out[i].length + into[i].length), v = Array.from({ length: n }, (_, i) => out[i].length - into[i].length);   // i eats j: energy goes j to i, so i's "in" is what it links to
    // solve (diag(u) - A - A^T) h = v by conjugate gradients, one connected part at a time: the matrix is a graph Laplacian
    const part = new Int32Array(n).fill(-1), parts = []; for (let s = 0; s < n; s++) { if (part[s] >= 0) continue; const c = [s]; part[s] = parts.length; for (let k = 0; k < c.length; k++) { for (const j of out[c[k]]) if (part[j] < 0) { part[j] = parts.length; c.push(j); } for (const j of into[c[k]]) if (part[j] < 0) { part[j] = parts.length; c.push(j); } } parts.push(c); }
    const h = new Float64Array(n), mul = (x, y, c) => { for (const i of c) { let t = u[i] * x[i]; for (const j of out[i]) t -= x[j]; for (const j of into[i]) t -= x[j]; y[i] = t; } };
    for (const c of parts) { if (c.length < 2) continue; const r = new Float64Array(n), d = new Float64Array(n), q = new Float64Array(n); let rs = 0; for (const i of c) { r[i] = v[i]; d[i] = r[i]; rs += r[i] * r[i]; }
      for (let it = 0; it < c.length * 4 && rs > 1e-20; it++) { mul(d, q, c); let dq = 0; for (const i of c) dq += d[i] * q[i]; if (!dq) break; const al = rs / dq; let next = 0; for (const i of c) { h[i] += al * d[i]; r[i] -= al * q[i]; next += r[i] * r[i]; } const be = next / rs; rs = next; for (const i of c) d[i] = r[i] + be * d[i]; }
      let low = Infinity; for (const i of c) low = Math.min(low, h[i]); for (const i of c) h[i] -= low; }
    const level = Array.from(h, x => x + 1);
    let waste = 0, links = 0; out.forEach((a, i) => a.forEach(j => { waste += (level[i] - level[j] - 1) ** 2; links++; }));
    // omnivory (Christensen & Pauly 1992): the spread of the levels it feeds on. 0 feeds on one level; more means it eats across them
    const omnivory = out.map((a, i) => { if (a.length < 2) return 0; const m = a.reduce((s, j) => s + level[j], 0) / a.length; return a.reduce((s, j) => s + (level[j] - m) ** 2, 0) / a.length; });
    const consumers = level.filter((x, i) => out[i].length), mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    return { level, omnivory, incoherence: links ? waste / links : 0, basal: out.filter(a => !a.length).length, top: into.filter((a, i) => !a.length && out[i].length).length, links, connectance: n ? links / (n * n) : 0, meanLevel: mean(consumers), maxLevel: n ? Math.max(...level) : 0, omnivores: omnivory.filter(x => x > 0.01).length };
  }
  // ---- weather: surface wind. Aloft, wind runs along the isobars, balanced between pressure and the Earth's turn (geostrophic). Near
  // the ground friction turns it about 25 degrees in towards low pressure. In the northern hemisphere that takes it counter-clockwise
  // round a low and clockwise round a high (Buys Ballot's law). gx, gy: the pressure gradient on screen, where y runs down.
  const WIND_INFLOW = 25 * Math.PI / 180;
  const surfaceWind = (gx, gy, inflow = WIND_INFLOW) => { const c = Math.cos(inflow), s = Math.sin(inflow); return [c * gy - s * gx, -c * gx - s * gy]; };

  // ---- topic weather: how far each topic is from its usual number of mentions, drawn as air pressure. series: mentions a week, weeks: how
  // many weeks the notes cover. A topic mentioned more than usual over the last three weeks is a low (busy), less than usual a high (quiet);
  // a is the doublings away from usual, held to two either way. A storm is a sudden burst: last week at least 4 mentions and 2.5 times usual.
  function topicWeather(series, weeks) {
    const mean = list => list.reduce((x, y) => x + y, 0) / Math.max(1, list.length), recent = mean(series.slice(-3)), base = mean(series.slice(0, Math.max(1, weeks - 3)));
    const ratio = (recent + 0.5) / (base + 0.5), last = series[series.length - 1] || 0;
    return { a: Math.max(-2, Math.min(2, Math.log2(ratio))), ratio, recent, base, storm: last >= 4 && last >= 2.5 * (base + 0.5) };
  }
  function contourSegs(E, gw, gh, lv, x0, y0, cell) {   // lines of equal height through a grid, by marching squares: [x1, y1, x2, y2, ...] in world units
    const seg = [];
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
      const a = E[j * gw + i], b = E[j * gw + i + 1], c = E[(j + 1) * gw + i + 1], d = E[(j + 1) * gw + i];
      const idx = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const T = [i + (lv - a) / (b - a), j], Rr = [i + 1, j + (lv - b) / (c - b)], B = [i + (lv - d) / (c - d), j + 1], Lf = [i, j + (lv - a) / (d - a)];
      const pairs = { 1: [Lf, B], 2: [B, Rr], 3: [Lf, Rr], 4: [T, Rr], 5: [Lf, T, B, Rr], 6: [T, B], 7: [Lf, T], 8: [Lf, T], 9: [T, B], 10: [T, Rr, Lf, B], 11: [T, Rr], 12: [Lf, Rr], 13: [B, Rr], 14: [Lf, B] }[idx];
      for (const p of pairs) seg.push(x0 + p[0] * cell, y0 + p[1] * cell);
    }
    return seg;
  }
  // The pressure over a map: each topic { x, y, n, a } pushes it down (busy) or up (quiet) round itself, wider the more notes it has.
  // box: [x0, y0, x1, y1]. iso: the lines joining equal pressure, every ISOBAR, each { lv, seg: [x1, y1, x2, y2, ...] }.
  const ISOBAR = 0.12;
  function pressureMap(topics, [x0, y0, x1, y1]) {
    const CELL = Math.max(10, Math.sqrt((x1 - x0) * (y1 - y0) / 26000)), gw = Math.ceil((x1 - x0) / CELL) + 1, gh = Math.ceil((y1 - y0) / CELL) + 1, E = new Float32Array(gw * gh);
    const wide = topics.map(t => 2 * (90 + 14 * Math.sqrt(t.n)) ** 2);
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = x0 + i * CELL, y = y0 + j * CELL; let v = 0;
      topics.forEach((t, k) => { v -= t.a * Math.exp(-((x - t.x) ** 2 + (y - t.y) ** 2) / wide[k]); }); E[j * gw + i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const iso = []; for (let k = Math.ceil(lo / ISOBAR); k * ISOBAR < hi; k++) if (k) iso.push({ lv: k * ISOBAR, seg: contourSegs(E, gw, gh, k * ISOBAR, x0, y0, CELL) });
    return { E, gw, gh, CELL, x0, y0, w: gw * CELL, h: gh * CELL, lo, hi, iso };
  }
  // Fronts: topics that keep coming up in the same journals (pairs: [topic, topic, links, journals]), the seven that do most. Warm when
  // both are heating up, cold when only one is, still when neither is.
  function weatherFronts(topics, pairs) {
    const by = new Map(topics.map(t => [t.c, t])), hot = t => t.a > 0.2;
    return (pairs || []).filter(([a, b, , m]) => m >= 2 && by.has(a) && by.has(b)).sort((p, q) => q[3] - p[3]).slice(0, 7)
      .map(([a, b, , m]) => { const A = by.get(a), B = by.get(b); return { a: A, b: B, m, kind: hot(A) && hot(B) ? "warm" : hot(A) !== hot(B) ? "cold" : "still" }; });
  }
  // the Weather as the graphs library takes it (its WEATHER_SHAPE). map: pressureMap's result, notes: [{ id, x, y }], name: topic -> its name.
  // The wind is worked out here, on a grid of about 40 squares, so the library only has to draw it.
  function weatherForViews(map, topics, fronts, notes, name) {
    const r3 = v => Math.round(v * 1e3) / 1e3, r1 = v => Math.round(v * 10) / 10, { E, gw, gh, CELL } = map, step = Math.max(1, Math.round(Math.max(gw, gh) / 40)), w = Math.floor((gw - 1) / step) + 1, h = Math.floor((gh - 1) / step) + 1, uv = [];
    const at = (i, j) => E[Math.max(0, Math.min(gh - 1, j)) * gw + Math.max(0, Math.min(gw - 1, i))];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const I = i * step, J = j * step, [u, v] = surfaceWind(at(I + 1, J) - at(I - 1, J), at(I, J + 1) - at(I, J - 1)); uv.push(r3(u * 9), r3(v * 9)); }
    return { topics: topics.map(t => ({ c: t.c, name: name(t.c), x: r1(t.x), y: r1(t.y), a: r3(t.a), ratio: r3(t.ratio), storm: t.storm })), fronts: fronts.map(f => ({ a: f.a.c, b: f.b.c, m: f.m, kind: f.kind })),
      field: { at: Array.from(E, r3), w: gw, h: gh, cell: CELL, x0: map.x0, y0: map.y0 }, iso: map.iso.map(c => ({ lv: r3(c.lv), seg: c.seg.map(r1) })), wind: { w, h, cell: CELL * step, uv }, notes: notes.map(n => ({ id: n.id, c: n.c, x: r1(n.x), y: r1(n.y) })) };
  }

  // ---- queues: Little's law (1961), L = lambda W. Over any stretch of time, the average number of things in a system equals the rate they
  // arrive times the average time each spends there, whatever the arrivals and whatever the order. rows: { born, done } with dates, done
  // null while open. The window is the last `days` days; time inside the window is what counts, so it balances exactly by construction.
  function flow(rows, today, days = 90) {
    const ms = VGShared.DAY_MS, end = VGShared.utcNoon(today), start = end - days * ms, dayOf = d => Math.round((VGShared.utcNoon(d) - start) / ms), wip = new Array(days + 1).fill(0), arrived = new Array(days + 1).fill(0), left = new Array(days + 1).fill(0); let inWindow = 0, total = 0, entered = 0;
    for (const r of rows) { const a = dayOf(r.born), b = r.done ? dayOf(r.done) : Infinity; if (b <= 0 || a > days || b < a) continue; const from = Math.max(0, a), to = Math.min(days, b); for (let d = from; d < to; d++) { wip[d]++; total++; } if (to === days && b > days) wip[days]++; if (a >= 0) arrived[a]++; if (b <= days && b > 0) left[b]++; inWindow++; if (a >= 0 || a < 0) entered++; }
    const cum = a => { let s = 0; return a.map(x => (s += x)); }, L = total / days, doneCount = left.reduce((x, y) => x + y, 0), arrivedCount = arrived.reduce((x, y) => x + y, 0), lambda = entered / days, W = entered ? total / entered : 0;
    return { wip, cumIn: cum(arrived), cumOut: cum(left), L, lambda, W, throughput: doneCount / days, arrivals: arrivedCount / days, openNow: wip[days], days, net: arrivedCount - doneCount };
  }
  // how much rests on each note when reliance fades with distance: a note directly on it counts 1, two links away a half, three a quarter.
  // Through enough hops nearly everything reaches everything, so a plain count tells notes apart hardly at all. Also the direct count.
  function reliance(g, fade = 0.5) { const dist = new Int32Array(g.n); return g.adj.map((a, s) => { dist.fill(-1); dist[s] = 0; const q = [s]; let score = 0; for (let h = 0; h < q.length; h++) for (const j of g.adj[q[h]]) if (dist[j] < 0) { dist[j] = dist[q[h]] + 1; score += Math.pow(fade, dist[j] - 1); q.push(j); } return { score, direct: a.length, reach: q.length - 1 }; }); }
  // the debt ranking: a stale note's cost is what rests on it times the years it's been left. notes: { age (days), stale }, in g's order.
  function debtRanks(g, notes) { const rely = reliance(g); return notes.map((n, i) => ({ i, ...rely[i], age: n.age || 0, stale: n.stale })).filter(r => r.stale && r.score > 0).map(r => ({ ...r, cost: r.score * (r.age / 365) })).sort((a, b) => b.cost - a.cost); }
  // the same network with direction kept, for what travels one way: pairs are [from, to]
  function directedGraph(ids, pairs) { const at = new Map(ids.map((id, i) => [id, i])), adj = ids.map(() => []), seen = new Set(), edges = []; for (const [a, b] of pairs) { const i = at.get(a), j = at.get(b); if (i == null || j == null || i === j) continue; const key = i * ids.length + j; if (seen.has(key)) continue; seen.add(key); adj[i].push(j); edges.push([i, j]); } return { ids, at, adj, edges, n: ids.length, directed: true }; }
  // what identifies a network, so a refresh that changes no link keeps every result worked out from it
  function graphKey(g) { return g.key || (g.key = `${g.directed ? "d" : "u"}|${g.ids.join("\n")}|${g.edges.map(e => `${e[0]},${e[1]}`).join(";")}`); }
  // ---- diversity: Hill numbers (Hill 1973), an ecologist's "effective number of species". q 1 = exp(Shannon), q 2 = inverse Simpson. Five topics
  // shared equally are 5 at every order; one taking nearly everything is near 1, however many others appear.
  function hill(counts) { const c = counts.filter(x => x > 0), t = c.reduce((a, b) => a + b, 0); if (!t) return { q0: 0, q1: 0, q2: 0 }; return { q0: c.length, q1: Math.exp(-c.reduce((a, x) => a + x / t * Math.log(x / t), 0)), q2: 1 / c.reduce((a, x) => a + (x / t) ** 2, 0) }; }
  // ---- unseen species: Chao1 (Chao 1984). From how many kinds were seen once (f1) and twice (f2), a lower bound on the kinds never seen: f1^2 / (2 f2).
  function chao1(counts) { const f1 = counts.filter(c => c === 1).length, f2 = counts.filter(c => c === 2).length, S = counts.filter(c => c > 0).length, unseen = f2 > 0 ? f1 * f1 / (2 * f2) : f1 * (f1 - 1) / 2; return { S, f1, f2, unseen, total: S + unseen }; }
  // ---- location quotient (regional economics, Isard 1960): a part's share of one total against its share of another. 1 = in step; 2 = twice its share.
  const locationQuotient = (a, A, b, B) => (b && B && A ? (a / A) / (b / B) : null);
  // Each area's open tasks against what it finished in the last days, biggest quotient first. areaOf(text) says which area a task is in.
  function areaBalance(rows, today, days, areaOf) {
    const since = VGShared.shiftDay(today, -days), parts = {};
    for (const r of rows) { const a = areaOf(r.text); if (!a) continue; const p = parts[a] = parts[a] || { open: 0, done: 0 }; if (!r.event) p.open++; else if (r.done >= since) p.done++; }
    const list = Object.entries(parts), O = list.reduce((s, [, p]) => s + p.open, 0), D = list.reduce((s, [, p]) => s + p.done, 0);
    return { open: O, done: D, rows: list.map(([area, p]) => ({ area, ...p, lq: locationQuotient(p.open, O, p.done, D) })).sort((x, y) => (y.lq == null ? 1e9 : y.lq) - (x.lq == null ? 1e9 : x.lq)) };
  }
  // Aging work in progress (Vacanti, Actionable Agile, 2015): the time by which a share of tasks finish, read from the survival curve so tasks
  // still open count, and which open tasks are already older than that.
  function serviceLevel(rows, share = 0.85) { const km = kaplanMeier(rows), hit = km.steps.find(x => x.s <= 1 - share); const days = hit ? hit.t : null; return { days, share, late: days == null ? [] : rows.filter(r => !r.event && r.t > days).sort((a, b) => b.t - a.t) }; }
  // ---- two-way links: pairs of notes that link to each other, and what the web's incoherence would be without the links in drops ([from, to] indexes)
  function twoWayPairs(g) { const has = new Set(g.edges.map(([a, b]) => a * g.n + b)); return g.edges.filter(([a, b]) => a < b && has.has(b * g.n + a)); }
  function incoherenceWithout(g, drops) { const off = new Set(drops.map(([a, b]) => a * g.n + b)); return trophic(g.adj.map((a, i) => a.filter(j => !off.has(i * g.n + j)))).incoherence; }
  // ---- CRISPR-Cas9 as a search of a note's text. A guide finds its exact sequence. A site counts only where the required
  // neighbour (the PAM: guide.before / guide.after) sits right beside it. Sequences a few letters off are the off-targets:
  // reported apart (near), never as matches. A note is read line by line into what each line is (frontmatter, code, task,
  // body), never with one pattern over the whole file, and a guide skips code unless it asks for it.
  const GUIDE_WHERE = ["frontmatter", "task", "body", "code"], GUIDE_DEFAULT = ["frontmatter", "task", "body"];
  const WORD_CHAR = /[\p{L}\p{N}_]/u;
  // mismatches a guide of this length may tolerate: at most one letter in five (a 20-letter guide: 4), so a short guide has none
  const guideMismatches = (length, asked) => Math.max(0, Math.min(Math.floor(+asked || 0), Math.floor(length / 5)));
  // the columns of a line inside `inline code`: [start, end) for each span
  function codeSpans(t) {
    const out = []; let i = 0;
    while ((i = t.indexOf("`", i)) >= 0) {
      let n = 1; while (t[i + n] === "`") n++;
      let j = i + n, end = -1;
      while ((j = t.indexOf("`", j)) >= 0) { let m = 1; while (t[j + m] === "`") m++; if (m === n) { end = j; break; } j += m; }
      if (end < 0) { i += n; continue; }
      out.push([i, end + n]); i = end + n;
    }
    return out;
  }
  // each line of a note with what it is. Frontmatter is the block between a first-line --- and the next ---; without the
  // closing line there is none. A fence closes on the same mark, at least as long, alone on its line.
  function guideLines(text) {
    const lines = String(text == null ? "" : text).split(/\r?\n/), fmEnd = /^---\s*$/.test(lines[0]) ? lines.findIndex((t, i) => i > 0 && /^---\s*$/.test(t)) : -1;
    let fence = null;
    return lines.map((t, i) => {
      if (i <= fmEnd) return { line: i + 1, text: t, where: "frontmatter" };
      const m = /^\s*(`{3,}|~{3,})(.*)$/.exec(t);
      if (fence) { if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = null; return { line: i + 1, text: t, where: "code" }; }
      if (m) { fence = m[1]; return { line: i + 1, text: t, where: "code" }; }
      return { line: i + 1, text: t, where: /^\s*(?:[-*+]|\d+[.)])\s+\[.\]\s/.test(t) ? "task" : "body" };
    });
  }
  // guide: { seq, mismatches, where: [GUIDE_WHERE...], word (default true: a guide that starts or ends in a letter or digit
  // doesn't match inside a longer word), caseSensitive, before, after }. Returns { hits, near, skipped }: hits are exact,
  // near differ in 1..mismatches letters, each { line, col, found, mismatches, where, text }; skipped counts exact sites
  // left out by where they are (where) or by the neighbour rule (context). Sites on a line never overlap: exact first.
  function guideScan(text, guide) {
    const fold = s => (guide.caseSensitive ? s : s.toLowerCase()), seq = fold(String(guide.seq || "")), L = seq.length;
    const out = { hits: [], near: [], skipped: { where: 0, context: 0 } }; if (!L) return out;
    const k = guideMismatches(L, guide.mismatches), allow = new Set(guide.where && guide.where.length ? guide.where : GUIDE_DEFAULT);
    const edges = guide.word !== false, needL = edges && WORD_CHAR.test(seq[0]), needR = edges && WORD_CHAR.test(seq[L - 1]);
    const before = fold(guide.before || ""), after = fold(guide.after || "");
    for (const ln of guideLines(text)) {
      let t = fold(ln.text); if (t.length !== ln.text.length) t = ln.text;   // a letter whose lower case is longer: compare as written, so columns hold
      if (t.length < L) continue;
      const spans = ln.where === "code" ? [] : codeSpans(ln.text), found = [];
      for (let i = 0; i + L <= t.length; i++) {
        if (needL && ((i > 0 && WORD_CHAR.test(t[i - 1])) || !WORD_CHAR.test(t[i]))) continue;
        if (needR && ((i + L < t.length && WORD_CHAR.test(t[i + L])) || !WORD_CHAR.test(t[i + L - 1]))) continue;
        let d = 0; for (let j = 0; j < L && d <= k; j++) if (t.charCodeAt(i + j) !== seq.charCodeAt(j)) d++;
        if (d <= k) found.push({ col: i, d });
      }
      const taken = [];
      for (const f of found.sort((a, b) => a.d - b.d || a.col - b.col)) {
        if (taken.some(c => f.col < c + L && c < f.col + L)) continue; taken.push(f.col);
        const where = spans.some(([a, b]) => f.col >= a && f.col < b) ? "code" : ln.where;
        if (!allow.has(where)) { if (!f.d) out.skipped.where++; continue; }
        if ((before && !t.slice(0, f.col).endsWith(before)) || (after && !t.startsWith(after, f.col + L))) { if (!f.d) out.skipped.context++; continue; }
        (f.d ? out.near : out.hits).push({ line: ln.line, col: f.col, found: ln.text.slice(f.col, f.col + L), mismatches: f.d, where, text: ln.text });
      }
    }
    const order = (a, b) => a.line - b.line || a.col - b.col; out.hits.sort(order); out.near.sort(order);
    return out;
  }
  // a site with the text around it instead of its whole line: { line, col, found, mismatches, where, pre, post }
  function guideExcerpt(h, pad = 44) {
    const a = Math.max(0, h.col - pad), b = Math.min(h.text.length, h.col + h.found.length + pad);
    return { line: h.line, col: h.col, found: h.found, mismatches: h.mismatches, where: h.where, pre: (a > 0 ? "…" : "") + h.text.slice(a, h.col).replace(/^\s+/, ""), post: h.text.slice(h.col + h.found.length, b).replace(/\s+$/, "") + (b < h.text.length ? "…" : "") };
  }
  // one guide over many notes: add(path, text) for each, then done(). notes lists those with a site (the first `keep`
  // of each kind as excerpts, with the full counts); hits, near and skipped are totals; allowed is the mismatches used.
  function guideSurvey(guide, keep = 20) {
    const out = { notes: [], scanned: 0, hits: 0, near: 0, skipped: { where: 0, context: 0 }, allowed: guideMismatches(String(guide.seq || "").length, guide.mismatches) };
    return { add(path, text) { const r = guideScan(text, guide); out.scanned++; out.hits += r.hits.length; out.near += r.near.length; out.skipped.where += r.skipped.where; out.skipped.context += r.skipped.context;
        if (r.hits.length || r.near.length) out.notes.push({ path, hits: r.hits.slice(0, keep).map(h => guideExcerpt(h)), near: r.near.slice(0, keep).map(h => guideExcerpt(h)), hitsCount: r.hits.length, nearCount: r.near.length }); },
      done() { out.notes.sort((a, b) => b.hitsCount - a.hitsCount || b.nearCount - a.nearCount || (a.path < b.path ? -1 : 1)); return out; } };
  }
  // ---- the genome's fold (Hi-C). Journals in date order are the strand and a day is one bin of it. Two days are in contact
  // once for each note both name (Lieberman-Aiden et al. 2009). The map is balanced, so a day that names a lot isn't close to
  // everything (Imakaev et al. 2012); contacts become distances, with the gaps filled by the shortest path through the days
  // that do touch (ShRec3D, Lesne et al. 2014); classical scaling turns the distances into a shape (Torgerson 1952). Domains
  // come from the insulation score (Crane et al. 2015) and loops from a contact that stands above its surroundings (Rao et al. 2014).
  // rows[i]: the notes day i names. A note named on more than `common` of the days says nothing about which days are alike
  // and is left out, as repeats are. days: note -> the days that name it (every note, dropped or not).
  function contactMap(rows, common = 0.5) {
    const n = rows.length, days = new Map(), C = Array.from({ length: n }, () => new Float64Array(n)), dropped = [];
    rows.forEach((r, i) => { for (const id of new Set(r)) { let a = days.get(id); if (!a) days.set(id, a = []); a.push(i); } });
    for (const [id, a] of days) { if (n > 3 && a.length > common * n) { dropped.push(id); continue; }
      for (let x = 0; x < a.length; x++) for (let y = x + 1; y < a.length; y++) { C[a[x]][a[y]]++; C[a[y]][a[x]]++; } }
    return { C, days, dropped };
  }
  // iterative correction: scale each day by a bias b so every day with any contact has the same total (B[i][j] = C[i][j] b[i] b[j])
  function balance(C, steps = 50, tol = 1e-9) {
    const n = C.length, b = new Float64Array(n).fill(1), live = C.map(r => r.some(v => v > 0));
    for (let s = 0; s < steps; s++) {
      const sums = C.map((r, i) => { let t = 0; for (let j = 0; j < n; j++) t += r[j] * b[j]; return t * b[i]; });
      let mean = 0, m = 0, worst = 0; for (let i = 0; i < n; i++) if (live[i]) { mean += sums[i]; m++; } mean = m ? mean / m : 1;
      for (let i = 0; i < n; i++) if (live[i] && sums[i] > 0) { const r = sums[i] / mean; worst = Math.max(worst, Math.abs(r - 1)); b[i] /= Math.sqrt(r); }
      if (worst < tol) break;
    }
    return { B: C.map((r, i) => Float64Array.from(r, (v, j) => v * b[i] * b[j])), bias: b };
  }
  // contacts -> distances: 1 / contact^alpha where two days touch. Next-door days are tied by the strand itself, no further
  // apart than the middle contact distance (tied at the weakest, a day that names nothing shared is flung out and the rest of
  // the shape shrinks to a dot). Every other pair is the shortest path through those (Floyd-Warshall).
  function contactDistances(C, alpha = 1) {
    const n = C.length, D = Array.from({ length: n }, () => new Float64Array(n).fill(Infinity)), all = [];
    for (let i = 0; i < n; i++) { D[i][i] = 0; for (let j = 0; j < n; j++) if (i !== j && C[i][j] > 0) { const d = 1 / Math.pow(C[i][j], alpha); D[i][j] = d; if (j > i) all.push(d); } }
    const far = all.length ? all.sort((a, b) => a - b)[all.length >> 1] : 1;
    for (let i = 0; i + 1 < n; i++) if (D[i][i + 1] > far) D[i][i + 1] = D[i + 1][i] = far;
    for (let k = 0; k < n; k++) { const Dk = D[k]; for (let i = 0; i < n; i++) { const dik = D[i][k]; if (dik === Infinity) continue; const Di = D[i]; for (let j = 0; j < n; j++) { const v = dik + Dk[j]; if (v < Di[j]) Di[j] = v; } } }
    return D;
  }
  // every eigenvalue and vector of a small symmetric matrix, by Jacobi's rotations; largest first. vectors[a][i]: row i of vector a
  function symEigen(A0, sweeps = 60) {
    const n = A0.length, A = A0.map(r => Float64Array.from(r)), V = A.map((_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
    let size = 0; for (const r of A) for (const v of r) size += v * v;
    for (let s = 0; s < sweeps; s++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
      if (off <= 1e-26 * size) break;
      for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
        const apq = A[p][q]; if (apq === 0) continue;
        const th = (A[q][q] - A[p][p]) / (2 * apq), t = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), sn = t * c;
        for (let k = 0; k < n; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - sn * y; A[k][q] = sn * x + c * y; }
        for (let k = 0; k < n; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - sn * y; A[q][k] = sn * x + c * y; }
        for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - sn * y; V[k][q] = sn * x + c * y; }
      }
    }
    const order = A.map((_, i) => i).sort((a, b) => A[b][b] - A[a][a]);
    return { values: order.map(i => A[i][i]), vectors: order.map(i => Float64Array.from(V, r => r[i])) };
  }
  // the k largest eigenvalues of a large symmetric matrix and their vectors: a few more vectors than asked for are turned by the
  // matrix and kept square to each other until they settle (subspace iteration), then Jacobi sorts out the small matrix between them
  function topEigen(B, k = 3, extra = 5, steps = 150, seed = 3, tol = 1e-9) {
    const n = B.length, p = Math.min(n, k + extra), rand = rng(seed), dot = (a, b) => { let t = 0; for (let i = 0; i < n; i++) t += a[i] * b[i]; return t; };
    const mul = v => { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = dot(B[i], v); return w; };
    const square = Q => { for (let a = 0; a < p; a++) { const v = Q[a]; for (let pass = 0; pass < 2; pass++) for (let b = 0; b < a; b++) { const d = dot(v, Q[b]), u = Q[b]; for (let i = 0; i < n; i++) v[i] -= d * u[i]; }
      const len = Math.sqrt(dot(v, v)); for (let i = 0; i < n; i++) v[i] = len > 1e-12 ? v[i] / len : 0; } return Q; };
    let Q = square(Array.from({ length: p }, () => Float64Array.from({ length: n }, () => rand() - 0.5)));
    // each round's stretch of the k leading directions; once it holds still for a while, more rounds change nothing
    let used = 0, still = 0; const was = new Float64Array(k);
    while (used < steps && still < 5) {
      const W = Q.map(mul); let moved = 0, size = 0;
      for (let a = 0; a < Math.min(k, p); a++) { const now = dot(Q[a], W[a]); moved = Math.max(moved, Math.abs(now - was[a])); size = Math.max(size, Math.abs(now)); was[a] = now; }
      still = moved < tol * size ? still + 1 : 0; used++; Q = square(W);
    }
    const BQ = Q.map(mul), e = symEigen(Q.map(a => BQ.map(b => dot(a, b))));
    return { steps: used, values: e.values.slice(0, k), vectors: e.vectors.slice(0, k).map(c => { const v = new Float64Array(n); for (let a = 0; a < p; a++) for (let i = 0; i < n; i++) v[i] += c[a] * Q[a][i]; return v; }) };
  }
  // classical scaling: points whose straight-line distances are as near D as `dims` dimensions allow. X[i] = [x, y, z]
  function classicalMDS(D, dims = 3) {
    const n = D.length, row = new Float64Array(n); let all = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = D[i][j] * D[i][j]; row[i] += v / n; all += v / (n * n); }
    const e = topEigen(D.map((r, i) => Float64Array.from(r, (d, j) => -0.5 * (d * d - row[i] - row[j] + all))), dims);
    return { X: D.map((_, i) => e.values.map((l, a) => e.vectors[a][i] * Math.sqrt(Math.max(0, l)))), values: e.values };
  }
  // Kruskal's stress, formula 1 (1964): how far the shape's distances are from the ones asked for, against the shape's own (0 = exact)
  function stress(X, D) {
    let num = 0, den = 0;
    for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) { let d = 0; for (let a = 0; a < X[i].length; a++) d += (X[i][a] - X[j][a]) ** 2; d = Math.sqrt(d); num += (d - D[i][j]) ** 2; den += d * d; }
    return den ? Math.sqrt(num / den) : 0;
  }
  // Kruskal's own words for a stress (1964): up to 0.025 excellent, 0.05 good, 0.1 fair, above that poor
  const stressGrade = s => (s <= 0.025 ? "excellent" : s <= 0.05 ? "good" : s <= 0.1 ? "fair" : "poor");
  // insulation: for the join before each day, the mean contact that crosses it within w days, as log2 against the strand's
  // mean. A border is a join few contacts cross: the lowest point for w days each way, `depth` under the high ground on both sides.
  function insulation(C, w = 5, depth = 0.3) {
    const n = C.length, raw = new Float64Array(n); let mean = 0;
    for (let i = 1; i < n; i++) { let t = 0, m = 0; for (let a = Math.max(0, i - w); a < i; a++) for (let b = i; b < Math.min(n, i + w); b++) { t += C[a][b]; m++; } raw[i] = t / m; mean += raw[i] / (n - 1); }
    const floor = mean * 0.01 || 1e-9, score = Array.from(raw, (v, i) => (i ? Math.log2((v + floor) / (mean + floor)) : 0)), borders = [];
    for (let i = 1; i < n; i++) {
      let left = -Infinity, right = -Infinity, lowest = true;
      for (let a = Math.max(1, i - w); a < i; a++) { left = Math.max(left, score[a]); if (score[a] <= score[i]) lowest = false; }
      for (let b = i + 1; b < Math.min(n, i + w + 1); b++) { right = Math.max(right, score[b]); if (score[b] < score[i]) lowest = false; }
      if (lowest && left - score[i] >= depth && right - score[i] >= depth) borders.push(i);
    }
    const cuts = [0, ...borders, n];
    return { score, borders, domains: cuts.slice(0, -1).map((a, x) => [a, cuts[x + 1] - 1]).filter(([a, b]) => b >= a) };
  }
  // loops: two days at least minSep apart that meet more than the days around them do. The contact is at least `min`, nothing
  // next to it is higher, and it is `fold` times the mean of the ring round it (within `ring` days, without the pixel's own neighbours).
  function contactLoops(C, o = {}) {
    const { minSep = 7, ring = 3, fold = 3, min = 2, keep = 40 } = o, n = C.length, out = [];
    for (let i = 0; i < n; i++) for (let j = i + minSep; j < n; j++) {
      const v = C[i][j]; if (v < min) continue;
      let peak = true, t = 0, m = 0;
      for (let a = Math.max(0, i - ring); a <= Math.min(n - 1, i + ring) && peak; a++) for (let b = Math.max(0, j - ring); b <= Math.min(n - 1, j + ring); b++) {
        if (b <= a || (a === i && b === j)) continue; const u = C[a][b], next = Math.abs(a - i) <= 1 && Math.abs(b - j) <= 1;
        if (next) { if (u > v || (u === v && (a < i || (a === i && b < j)))) { peak = false; break; } } else { t += u; m++; } }
      if (!peak) continue;
      const around = m ? t / m : 0; if (v >= fold * around) out.push({ a: i, b: j, count: v, around });
    }
    return out.sort((x, y) => y.count - y.around - (x.count - x.around) || x.a - y.a || x.b - y.b).slice(0, keep);
  }
  // the whole method on a strand: rows[i] = the notes day i names. X[i] is day i's place, scaled so the strand's furthest day is 1
  // from its centre; stress says how true the shape is to the distances. Distance falls with the square root of contact unless
  // o.alpha says otherwise: journals share a note or two at a time, and at 1 / contact the few busy pairs set the whole shape.
  function genomeFold(rows, o = {}) {
    const n = rows.length, { C, days, dropped } = contactMap(rows, o.common);
    if (n < 4) return { n, X: rows.map((_, i) => [i, 0, 0]), stress: 0, C, days, dropped, borders: [], domains: n ? [[0, n - 1]] : [], loops: [], score: rows.map(() => 0), contacts: 0 };
    const B = balance(C).B, D = contactDistances(B, o.alpha ?? 0.5), m = classicalMDS(D, 3), ins = insulation(B, o.window, o.depth);
    let far = 0, contacts = 0; const mid = [0, 0, 0];
    for (const p of m.X) for (let a = 0; a < 3; a++) mid[a] += (p[a] || 0) / n;
    const X = m.X.map(p => [0, 1, 2].map(a => (p[a] || 0) - mid[a])); for (const p of X) far = Math.max(far, Math.hypot(...p));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (C[i][j] > 0) contacts++;
    return { n, X: X.map(p => p.map(v => v / (far || 1))), stress: stress(m.X, D), C, days, dropped, borders: ins.borders, domains: ins.domains, score: ins.score, loops: contactLoops(C, o.loops), contacts };
  }
  // ---- the repair. A cut is one line of a note with the guide's exact sites on it rewritten:
  // { line, where, sites, before, after }. repair.to is what each site becomes. Empty takes the site out, with one of the
  // two spaces it leaves and, in frontmatter, the comma of an [a, b] list; after is null when only a list mark is left
  // (the line goes, so a YAML list stays a list). Look-alikes are never cut.
  const BARE_ITEM = /^\s*(?:(?:[-*+]|\d+[.)])(?:\s+\[.\])?)?\s*(?:""|'')?\s*$/;
  // A rules-file guide as the guide the scan and the repair read (the Guide scan lens and the suggestions sidebar both use it).
  const guideOfPreset = p => ({ seq: p.seq, after: p.after || "", mismatches: p.mismatches || 0, word: p.word !== false, where: p.where && p.where.length ? [...p.where] : [...GUIDE_DEFAULT] });
  function guideCuts(text, guide, repair) {
    const to = String(repair && repair.to != null ? repair.to : ""), byLine = new Map(), out = [];
    for (const h of guideScan(text, { ...guide, mismatches: 0 }).hits) { if (!byLine.has(h.line)) byLine.set(h.line, []); byLine.get(h.line).push(h); }
    for (const [line, hits] of byLine) {
      const was = hits[0].text; let t = was;
      for (const h of hits.slice().sort((a, b) => b.col - a.col)) {
        let a = h.col, b = h.col + h.found.length;
        if (!to) {
          if (h.where === "frontmatter") { const next = /^\s*,\s*/.exec(t.slice(b)), prev = /,\s*$/.exec(t.slice(0, a)); if (next) b += next[0].length; else if (prev) a -= prev[0].length; }
          else if (t[b] === " " && (a === 0 || t[a - 1] === " ")) b++;
          else if (b === t.length && t[a - 1] === " ") a--;
        }
        t = t.slice(0, a) + to + t.slice(b);
      }
      if (t !== was) out.push({ line, where: hits[0].where, sites: hits.length, before: was, after: !to && BARE_ITEM.test(t) && !BARE_ITEM.test(was) ? null : t });
    }
    return out.sort((a, b) => a.line - b.line);
  }
  // Write cuts into a note's text as it reads now: { text, done, left }. A cut whose line no longer reads as it did when
  // shown is left (its line number is in left). Line ends are kept. What is written is exactly each cut's after.
  function guideApply(text, cuts) {
    const s = String(text == null ? "" : text), nl = s.includes("\r\n") ? "\r\n" : "\n", lines = s.split(/\r?\n/), left = [], seen = new Set(); let done = 0;
    for (const c of (cuts || []).slice().sort((a, b) => b.line - a.line)) {
      if (seen.has(c.line) || lines[c.line - 1] !== c.before) { left.push(c.line); continue; }
      seen.add(c.line); if (c.after == null) lines.splice(c.line - 1, 1); else lines[c.line - 1] = c.after; done++;
    }
    return { text: done ? lines.join(nl) : s, done, left: left.sort((a, b) => a - b) };
  }
  // the report note of one applied run: run is the log's entry, notes are [{ path, cuts, left }] with the cuts written
  function guideReport(run, notes) {
    const code = s => (s.includes("`") ? "`` " + s + " ``" : "`" + s + "`"), sc = run.scope || {};
    const head = [`# Find and Replace ${run.id}`, "", `- Guide: ${code(run.guide.seq)}${run.guide.after ? `, only when followed by ${code(run.guide.after)}` : ""}`, `- Repair: ${run.to ? `replaced with ${code(run.to)}` : "taken out"}`,
      `- Where: ${sc.folder ? `folder ${sc.folder}` : sc.tag ? `tag #${sc.tag}` : "the whole vault"}`, `- Written: ${run.cuts} ${run.cuts === 1 ? "line" : "lines"} in ${run.notes} ${run.notes === 1 ? "note" : "notes"}${run.left ? `; ${run.left} left because the line had changed` : ""}`, `- Originals: ${run.kept}`, ""];
    const body = notes.map(n => [`## [[${n.path.replace(/\.md$/, "")}]]`, ...n.cuts.filter(c => !n.left.includes(c.line)).flatMap(c => [`- Line ${c.line}`, `  - Before: ${code(c.before)}`, `  - After: ${c.after == null ? "line removed" : code(c.after)}`]), ...(n.left.length ? [`- Left as it was: line ${n.left.join(", ")}`] : []), ""]);
    return [...head, ...body.flat()].join("\n");
  }
  // The fold as the graphs library takes it (its FOLD_SHAPE): rounded points, the grade in words, the loops with only what they name.
  const r4 = v => Math.round(v * 1e4) / 1e4;
  const foldForViews = f => ({ n: f.n, X: f.X.map(p => [0, 1, 2].map(i => r4(p[i] || 0))), stress: r4(f.stress), grade: stressGrade(f.stress), domains: f.domains, loops: f.loops.map(l => ({ a: l.a, b: l.b, count: l.count })) });
  // the brain as the graphs library takes it (inputs.brain, checked by views/src/contract.js), in units of its front-to-back half length.
  //   notes [{ id }], at(n): its place, special(n), links [[from, to]], lobes and centre from brainPlaces, topics [{ id }], rate(n): how
  //   strongly the rest of the brain drives it. spikes: up to three seconds of the neuron network after half a second to settle, as a
  //   loop (down to one in a large vault, which has more pulses in each second and would keep the page waiting while they are worked out);
  //   a shot is [from, to, left at, arrives at, inhibitory], places in ids, times in simulated ms.
  const BRAIN_MM = 84;   // the half length of a brain, in millimetres
  const tractDelay = mm => mm / Math.min(12, 3 + mm * 0.18) + 0.5;   // ms along a tract that long: longer ones have thicker, faster axons
  const NEURO_BASE = 0.26, neuroRate = activity => NEURO_BASE + 0.2 * activity;   // background input: under what makes a cell fire alone, so the network sits at a few hertz, as cortex does
  function brainForViews(o) {
    const { notes, special, links, lobes, centre, topics, rate } = o, r3 = x => Math.round(x * 1000) / 1000;
    const at = notes.map(n => o.at(n).map(r3)), where = new Map(notes.map((n, i) => [n.id, i]));
    const captions = topics.filter(c => centre[c.id]).map(c => {
      const d = centre[c.id], len = Math.hypot(...d), r = cortexAt(...d).r * 1.16;
      return { cluster: c.id, lobe: lobes[c.id], at: d.map(x => r3((x / len) * r)) };
    });
    const surface = brainSurface(80, 1).map(s => ({ lat: s.lat, lon: s.lon, p: Array.from(s.p, r3), f: Array.from(s.f, r3), l: Array.from(s.l) }));
    const cells = notes.filter(n => !special(n)), g = graphOf(cells.map(n => n.id), links), rates = cells.map(rate), spot = g.ids.map(id => where.get(id));
    const delay = (i, j) => { const a = at[spot[i]], b = at[spot[j]]; return tractDelay(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * BRAIN_MM); };
    const net = lifNetwork(g, { delay, seed: 17 }), STEP = 0.25, SETTLE = 500, LOOP = Math.round(Math.max(1000, Math.min(3000, 3e6 / Math.max(1, cells.length)))), shots = [];
    while (net.time() < SETTLE + LOOP) for (const f of net.step(STEP, i => rates[i] * STEP)) {
      const t0 = f.t - SETTLE;
      if (t0 >= 0 && t0 < LOOP) for (const to of f.to) shots.push([spot[f.i], spot[to.j], r3(t0), r3(to.arrive - SETTLE), f.inhib ? 1 : 0]);
    }
    return { ids: notes.map(n => n.id), at, captions, surface, spikes: { ms: LOOP, shots } };
  }
  // the Food web as the graphs library takes it (inputs.web): each note's trophic level, which way each written link points
  // (edges are [from, to] indexes into ids: from links to to), and the web's overall figures. dg: directedGraph(ids, pairs).
  const webForViews = dg => { const t = trophic(dg.adj); return { ids: dg.ids, level: Array.from(t.level, r4), edges: dg.edges.map(([a, b]) => [a, b]), stats: { mean: r4(t.meanLevel), maxLevel: r4(t.maxLevel), incoherence: r4(t.incoherence), connectance: r4(t.connectance), links: t.links } }; };
  return { repel, brainSurface, brainPlaces, contactMap, balance, contactDistances, symEigen, topEigen, classicalMDS, stress, stressGrade, foldForViews, webForViews, brainForViews, BRAIN_MM, tractDelay, neuroRate, insulation, contactLoops, genomeFold, GUIDE_WHERE, GUIDE_DEFAULT, guideOfPreset, guideMismatches, guideLines, guideScan, guideExcerpt, guideSurvey, guideCuts, guideApply, guideReport, areaBalance, serviceLevel, hill, chao1, locationQuotient, twoWayPairs, incoherenceWithout, debtRanks, graphKey, flow, reliance, trophic, surfaceWind, WIND_INFLOW, topicWeather, contourSegs, ISOBAR, pressureMap, weatherFronts, weatherForViews, directedGraph, rng, graphOf, kaplanMeier, survivalAt, conditional, taskLives, concentration, LIF, lifNetwork, BRAIN, lobeOf, gyri, cortexAt, CEREBELLUM, STEM, LOBE_SHARE, assignLobes, lobeSpots };
};
const VGScience = VGScienceMake();
