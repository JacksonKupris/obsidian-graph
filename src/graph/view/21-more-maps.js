  // ---------------------------------------------------------------- more maps: weather, ships, rings, sky, realm, food web
  // Shared bits: each topic's centre on the familiar 2D map, marching-squares contours, and a raster helper.
  function topicCentres(geo, minSize) {
    const acc = {};
    nodes.forEach(n => { if (special(n) || n.ghost || n.cluster < 0) return; const p = geo.get(n.id); if (!p) return;
      const a = acc[n.cluster] = acc[n.cluster] || { x: 0, y: 0, n: 0 }; a.x += p[0]; a.y += p[1]; a.n++; });
    const out = {}; Object.entries(acc).forEach(([c, a]) => { if (a.n >= (minSize || 1)) out[c] = [a.x / a.n, a.y / a.n, a.n]; });
    return out;
  }
  function strokeSegs(seg) { ctx.beginPath(); for (let i = 0; i < seg.length; i += 4) { ctx.moveTo(seg[i], seg[i + 1]); ctx.lineTo(seg[i + 2], seg[i + 3]); } ctx.stroke(); }
  const worldTransform = (dpr, R) => { const o = scr(0, 0, R); ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * o.x, dpr * o.y); };
  // the box round some points, padded; no points (an empty vault) gives a small box round the origin, never Infinity
  const bounds = (pts, pad) => { if (!pts.length) return [-pad, -pad, pad, pad]; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }); return [x0 - pad, y0 - pad, x1 + pad, y1 + pad]; };
  const timelineData = () => DATA.timeline || { weeks: [], clusters: {}, notes: {} };
  const dots = (pred, col, r, R) => { for (const n of nodes) { if (!pred(n) || !mapShown(n)) continue; const p = scr(n.x, n.y, R); ctx.fillStyle = col(n); ctx.beginPath(); ctx.arc(p.x, p.y, r(n), 0, 2 * Math.PI); ctx.fill();
    P.set(n.id, { x: p.x, y: p.y, s: p.s, depth: -importance(n), r: Math.max(5, r(n) + 2), a: 1 }); } };
  const selRing = (R, col) => { if (!st.selected || !P.has(st.selected)) return; const p = P.get(st.selected); ctx.strokeStyle = col || UI.colour.selected; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 4, 0, 2 * Math.PI); ctx.stroke(); };
  // Note names in map views: below the note's shape, else beside it (right, then left), else above, else the same shortened; never
  // over another shape drawn this frame (bodies, from iso.hit: blocks, towers, figures) or another label (freeSpot).
  // A name with no free spot is left out. p.box (from iso.hit) is the shape's own box, the one the name goes around.
  const overBody = (x, y, w, h) => bodies.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]);
  const noteLabels = (ids, fill, halo, max) => { const f = `500 10px ${css("--vg-font") || "system-ui"}`;
    ids.slice(0, max).forEach(id => { const p = P.get(id); if (!p) return;
      const own = p.box, top = own ? own[1] : p.y - p.r, bot = own ? own[1] + own[3] : p.y + p.r, left = own ? own[0] : p.x - p.r, right = own ? own[0] + own[2] : p.x + p.r;
      for (const t of [clip(byId[id].name, 24), clip(byId[id].name, 12)]) { ctx.font = f; const w = ctx.measureText(t).width;
        const at = [[p.x - w / 2, bot + 1, "center", p.x, bot + 7], [right + 4, p.y - 6, "left", right + 4, p.y], [left - 4 - w, p.y - 6, "right", left - 4, p.y], [p.x - w / 2, top - 13, "center", p.x, top - 7]]
          .find(([x, y]) => !overBody(paneX(x, w), y, w, 12) && freeSpot(x, y, w, 12));
        if (at) { haloText(t, at[3], at[4], fill, halo, f, at[2]); return; }
      } }); };

  // Weather: which topics are heating up or going quiet. Pressure comes from your dailies: a topic mentioned more
  // than usual over the last three weeks is a low (busy, L), quieter than usual a high (calm, H). A storm is a
  // sudden burst (last week well above usual). Isobars join equal pressure; fronts mark topics that come up together.
  function weatherLayout(geo) {
    const T = timelineData(), cut = st.timeAt ? Math.max(4, T.weeks.filter(w => w <= st.timeAt).length) : T.weeks.length;   // time-lapse: weather as of that week
    const tops = Object.entries(topicCentres(geo, 3)).map(([c, [x, y, n]]) => ({ c: +c, x, y, n, ...VGScience.topicWeather((T.clusters[c] || []).slice(0, cut), cut) }));
    const map = VGScience.pressureMap(tops, bounds([...geo.values()], 220)), { E, gw, gh, lo, hi } = map;
    const off = document.createElement("canvas"); off.width = gw; off.height = gh;
    const oc = off.getContext("2d"), img = oc.createImageData(gw, gh);
    for (let k = 0; k < E.length; k++) { const v = Math.max(-1, Math.min(1, E[k] / Math.max(0.3, Math.max(-lo, hi))));
      const NIGHT = [11, 18, 32], c = v < 0 ? [226, 62, 72].map((x, i) => NIGHT[i] + (x - NIGHT[i]) * Math.pow(-v, 1.25) * 0.85) : [46, 118, 232].map((x, i) => NIGHT[i] + (x - NIGHT[i]) * Math.pow(v, 1.25) * 0.75);   // storms glow out of the dark
      img.data.set([c[0], c[1], c[2], 255], k * 4); }
    oc.putImageData(img, 0, 0);
    return { ...map, pos: geo, tops, weeks: cut, img: off, fronts: VGScience.weatherFronts(tops, DATA.pairs) };
  }
  // what the library's 3D takes: the same map, with the notes standing where they stand here. All of today's notes, also during a
  // time-lapse: the scene itself leaves out the ones not written yet
  const weatherShown = () => { const w = mapCache.weather; return VGScience.weatherForViews(w, w.tops, w.fronts, asToday(() => nodes.filter(n => !special(n) && !n.ghost && mapShown(n) && w.pos.has(n.id))).map(n => { const [x, y] = w.pos.get(n.id); return { id: n.id, c: n.cluster, x, y }; }), shortName); };
  function drawWeather(now) {
    const { dpr, R, litSet, font, k } = mapFrame(), Wd = mapCache.weather;
    ctx.fillStyle = "#0b1220"; ctx.fillRect(0, 0, W, H); if (!Wd) return;
    worldTransform(dpr, R); ctx.imageSmoothingEnabled = true; ctx.drawImage(Wd.img, Wd.x0, Wd.y0, Wd.w, Wd.h);
    Wd.iso.forEach(c => { ctx.strokeStyle = c.lv < 0 ? "rgba(254,178,178,.28)" : "rgba(147,197,253,.24)"; ctx.lineWidth = (Math.abs(c.lv) % 0.48 < 0.01 ? 1.6 : 0.8) / k; strokeSegs(c.seg); });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // surface wind: round the lows and highs along the isobars, leaning 25 degrees in towards low pressure (Buys Ballot's law)
    const wind = (x, y) => { const i = Math.round((x - Wd.x0) / Wd.CELL), j = Math.round((y - Wd.y0) / Wd.CELL);
      if (i < 1 || j < 1 || i >= Wd.gw - 1 || j >= Wd.gh - 1) return null;
      const gx = Wd.E[j * Wd.gw + i + 1] - Wd.E[j * Wd.gw + i - 1], gy = Wd.E[(j + 1) * Wd.gw + i] - Wd.E[(j - 1) * Wd.gw + i];
      const v = VGScience.surfaceWind(gx, gy); return [v[0] * 9, v[1] * 9]; };
    const wx = Wd.wx || (Wd.wx = { parts: [] }), wdt = tickOf(wx, now);
    while (wx.parts.length < (MOBILE ? 140 : 280)) wx.parts.push({ x: Wd.x0 + Math.random() * Wd.w, y: Wd.y0 + Math.random() * Wd.h, life: Math.random() * 4000 });
    ctx.strokeStyle = "rgba(186,230,253,.3)"; ctx.lineWidth = 1.2; ctx.beginPath();
    wx.parts.forEach(q => { const v = wind(q.x, q.y); q.life -= wdt;
      if (!v || q.life <= 0 || Math.hypot(v[0], v[1]) < 0.01) { q.x = Wd.x0 + Math.random() * Wd.w; q.y = Wd.y0 + Math.random() * Wd.h; q.life = 2500 + Math.random() * 3500; return; }
      const m = Math.hypot(v[0], v[1]), sp = 0.4 + 1.2 * Math.min(1, m * 4), ux = v[0] / m, uy = v[1] / m; q.x += ux * sp * wdt * 0.06; q.y += uy * sp * wdt * 0.06;
      const L = 6 + 14 * Math.min(1, m * 4), a = scr(q.x, q.y, R), b = scr(q.x - ux * L, q.y - uy * L, R); ctx.moveTo(b.x, b.y); ctx.lineTo(a.x, a.y); });   // a streak, longer in stronger wind
    ctx.stroke();
    // fronts: two topics that keep coming up together. Warm (red, half-moons) when both are heating up,
    // cold (blue, triangles) when one is heating and one cooling, stationary (alternating) otherwise
    Wd.fronts.forEach(f => {
      const a = scr(f.a.x, f.a.y, R), b = scr(f.b.x, f.b.y, R), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L, half = Math.min(90, L * 0.35) * 1, kind = f.kind;
      const p0 = [mx - nx * half, my - ny * half], p1 = [mx + nx * half, my + ny * half], col = kind === "warm" ? "#dc2626" : kind === "cold" ? "#2563eb" : "#7c3aed";
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(...p0); ctx.lineTo(...p1); ctx.stroke();
      for (let t = 0.1; t < 0.95; t += 0.2) { const x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t, sgn = dx * 0 + 1, kd = kind === "still" ? (Math.round(t * 5) % 2 ? "warm" : "cold") : kind;
        ctx.fillStyle = kd === "warm" ? "#dc2626" : "#2563eb"; ctx.beginPath();
        if (kd === "warm") ctx.arc(x, y, 5, Math.atan2(ny, nx) + Math.PI / 2, Math.atan2(ny, nx) + Math.PI * 1.5);
        else { ctx.moveTo(x - nx * 5, y - ny * 5); ctx.lineTo(x + nx * 5, y + ny * 5); ctx.lineTo(x + dx / L * 7 * sgn, y + dy / L * 7 * sgn); }
        ctx.closePath(); ctx.fill(); }
    });
    dots(n => !special(n) && !n.ghost, () => "rgba(226,232,240,.55)", () => Math.max(1.4, 1.8 * Math.sqrt(k)), R);
    // clouds drift round busy topics; a storm's clouds are darker and spin faster
    Wd.tops.forEach(t => { if (t.a < 0.35 && !t.storm) return;
      const p = scr(t.x, t.y, R), puffs = t.storm ? 6 : 3, spin = (reducedMotion() ? 0 : now) / (t.storm ? 2600 : 9000);
      for (let i = 0; i < puffs; i++) { const a = spin + i / puffs * 2 * Math.PI, rr = (t.storm ? 46 : 60) * Math.sqrt(k), x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr * 0.6, cr = (t.storm ? 30 : 26) * Math.sqrt(k);
        const g = ctx.createRadialGradient(x, y, 0, x, y, cr); g.addColorStop(0, t.storm ? "rgba(203,213,225,.42)" : "rgba(255,255,255,.2)"); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, cr, cr * 0.65, 0, 0, 2 * Math.PI); ctx.fill(); } });
    // pressure centres: L for busy, H for quiet; storms get rain and lightning
    Wd.tops.slice().sort((a, b) => Math.abs(b.a) - Math.abs(a.a)).forEach(t => {
      const p = scr(t.x, t.y, R), lit = !litSet || nodes.some(n => n.cluster === t.c && litSet.has(n.id));
      ctx.globalAlpha = lit ? 1 : 0.3;
      if (t.storm && !reducedMotion()) { ctx.strokeStyle = "rgba(125,211,252,.6)"; ctx.lineWidth = 1;
        for (let i = 0; i < 26; i++) { const h = hash(t.c + "r" + i), x = p.x + ((h % 160) - 80) * Math.sqrt(k), y0 = p.y - 60 + (((h >>> 8) % 120) + now / 6) % 120 * Math.sqrt(k);
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x - 3, y0 + 9); ctx.stroke(); }
        if ((now / 1200 + t.c) % 4 < 0.12) { ctx.fillStyle = "rgba(250,204,21,.9)"; ctx.font = `700 26px ${font}`; ctx.textAlign = "center"; ctx.fillText("⚡", p.x + 24, p.y - 24); } }
      if (Math.abs(t.a) >= 0.35) { const L = t.a > 0; ctx.font = `800 ${Math.round(18 + 8 * Math.abs(t.a))}px ${font}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.shadowColor = L ? "#ef4444" : "#3b82f6"; ctx.shadowBlur = 14; ctx.fillStyle = L ? "#fecaca" : "#bfdbfe"; ctx.fillText(L ? "L" : "H", p.x, p.y); ctx.shadowBlur = 0; }
      const name = clip(clusterName(t.c), 26), sub = t.storm ? `⛈ storm · ${t.ratio.toFixed(1)}× usual` : t.a >= 0.35 ? `heating up · ${t.ratio.toFixed(1)}× usual` : t.a <= -0.35 ? "quiet" : "steady";
      const f = `700 11px ${font}`; ctx.font = `500 9.5px ${font}`; const ws = ctx.measureText(sub).width; ctx.font = f; const w = Math.max(ctx.measureText(name).width, ws);   // the box covers both lines
      if (freeSpot(p.x - w / 2, p.y + 14, w, 26)) { haloText(name, p.x, p.y + 20, "#f1f5f9", "rgba(8,12,24,.88)", f, "center"); haloText(sub, p.x, p.y + 33, "#a3b5cc", "rgba(8,12,24,.88)", `500 9.5px ${font}`, "center"); }
      ctx.globalAlpha = 1;
    });
    selRing(R, "#f8fafc");
  }

  // Food web: which notes feed which. Notes others rely on but that link out little are producers (context, reference);
  // notes that mostly link out are consumers (logs, plans, task lists). Energy flows up the links. A relied-on note
  // that has gone stale is endangered: the notes above it feed on something that's out of date.
  function foodwebLayout(geo) {
    const ns = nodes.filter(n => !special(n) && !n.ghost && !n.isolated), pos = new Map(geo);
    // trophic levels from which way links really point (science.js): a note feeds on what it links to. Each note's height is its level.
    const dg = directedNotes(), order0 = dg && VGScience.trophic(dg.adj), byLevel = new Map(), stats = order0 ? { ...order0, mean: order0.meanLevel, n: dg.n } : null;
    if (dg) dg.ids.forEach((id, i) => byLevel.set(id, order0.level[i]));
    const lvl = dg ? null : VGRules.trophicLevels(ns);   // no direction to work from (the test page): the shared rule, a rank of out-share
    const levelOf = n => dg ? (byLevel.get(n.id) ?? 2) : lvl.get(n.id) + 1;
    const bands = dg ? Math.max(2, Math.ceil(order0.maxLevel)) : 5, step = 840 / (bands - 1), yOf = v => 420 - (v - 1) * step, levels = Array.from({ length: bands }, () => []);
    ns.forEach(n => levels[Math.max(0, Math.min(bands - 1, Math.round(levelOf(n)) - 1))].push(n));
    const order = topicOrder().map(c => c.id), ci = c => { const i = order.indexOf(c); return i < 0 ? 99 : i; };
    levels.forEach((ms, L) => { ms.sort((a, b) => ci(a.cluster) - ci(b.cluster) || importance(b) - importance(a));
      const rows = Math.max(1, Math.min(5, Math.ceil(ms.length * 24 / 1800))), cols = Math.max(1, Math.ceil(ms.length / rows)), width = Math.min(1800, Math.max(600, cols * 26));
      ms.forEach((n, i) => { const row = i % rows, j = Math.floor(i / rows); pos.set(n.id, [-width / 2 + (j + 0.5 + (row % 2) * 0.5) * width / cols, dg ? yOf(levelOf(n)) + (row - (rows - 1) / 2) * Math.min(7, step / 8) : 420 - L * 210 + row * 30 - (rows - 1) * 15]); }); });   // staggered, so topics read as bands of colour
    const reliedOn = new Map(); if (dg) dg.edges.forEach(([, to]) => reliedOn.set(dg.ids[to], (reliedOn.get(dg.ids[to]) || 0) + 1));   // links written into a note, when the direction is known
    const endangered = new Set(ns.filter(n => (dg ? reliedOn.get(n.id) || 0 : n.inlinks) >= 4 && staleFor(n, Q.stale_days)).map(n => n.id));
    return { pos, levels: levels.map(l => l.length), endangered, stats, step };
  }
  // Sparks climb the links from the notes relied on to the notes that use them, more often into busy notes. A spark
  // leaving a stale (endangered) note -- or one already tainted -- is grey, and taints what it reaches, so you can
  // watch out-of-date knowledge spread upward. Taint fades over a minute or so.
  const fw = { parts: [], taint: new Map(), edges: [], cum: [], tot: 0, map: null, last: 0 };
  function stepFoodweb(now, k, R) {
    const F = mapCache.foodweb;
    if (fw.map !== F || fw.links !== links.length) {
      fw.map = F; fw.links = links.length; fw.edges = []; fw.cum = []; fw.tot = 0;
      for (const l of links) { if (l.kind !== "link" || special(l.s) || special(l.t) || l.s.isolated || l.t.isolated) continue;
        const ys = F.pos.get(l.s.id)[1], yt = F.pos.get(l.t.id)[1], [lo, hi] = ys > yt ? [l.s, l.t] : [l.t, l.s];   // the layout's levels, not mid-morph spots
        if (Math.abs(ys - yt) < 60) continue;   // same level: nothing climbs
        fw.tot += 0.15 + activity(hi); fw.edges.push([lo, hi]); fw.cum.push(fw.tot); }
    }
    const dt = Math.min(100, now - (fw.last || now)); fw.last = now;
    if (!reducedMotion() && fw.edges.length) for (let i = 0; i < Math.min(6, dt / 16 * 2.2) && fw.parts.length < 260; i++) {
      const r = Math.random() * fw.tot; let a = 0, b = fw.cum.length - 1; while (a < b) { const m = (a + b) >> 1; if (fw.cum[m] < r) a = m + 1; else b = m; }
      const [lo, hi] = fw.edges[a]; if (!visible(lo) || !visible(hi)) continue;
      fw.parts.push({ a: lo, b: hi, t: 0, grey: F.endangered.has(lo.id) || (fw.taint.get(lo.id) || 0) > 0.3, sp: 0.0007 + Math.random() * 0.0006 });
    }
    fw.taint.forEach((v, id) => { const nv = v * Math.pow(0.9996, dt); if (nv < 0.03) fw.taint.delete(id); else fw.taint.set(id, nv); });
    ctx.globalCompositeOperation = "lighter";
    for (let i = fw.parts.length - 1; i >= 0; i--) {
      const q = fw.parts[i]; q.t += q.sp * dt;
      if (q.t >= 1) { if (q.grey) fw.taint.set(q.b.id, Math.min(1, (fw.taint.get(q.b.id) || 0) + 0.35)); fw.parts.splice(i, 1); continue; }
      const A = scr(q.a.x, q.a.y, R), B = scr(q.b.x, q.b.y, R), my = (A.y + B.y) / 2, u = 1 - q.t, t = q.t;   // the same curve the link is drawn with
      const x = u * u * u * A.x + 3 * u * u * t * A.x + 3 * u * t * t * B.x + t * t * t * B.x, y = u * u * u * A.y + 3 * u * u * t * my + 3 * u * t * t * my + t * t * t * B.y;
      ctx.fillStyle = q.grey ? "rgba(148,163,184,.8)" : "rgba(253,224,71,.85)"; ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, 1.7 * Math.sqrt(k)), 0, 2 * Math.PI); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    fw.taint.forEach((v, id) => { const q = P.get(id); if (!q) return; ctx.strokeStyle = `rgba(148,163,184,${0.2 + 0.55 * v})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, q.r + 1.5, 0, 2 * Math.PI); ctx.stroke(); });
  }
  function drawFoodweb(now) {
    const { R, litSet, font, k } = mapFrame(), F = mapCache.foodweb;
    backdrop("#14231b", "#22331c"); if (!F) return;
    const NAMES = F.stats ? F.levels.map((_, L) => (L === 0 ? "Level 1 · the base" : `Level ${L + 1}`)) : ["Producers · relied on, link out little", "Primary consumers", "Mixed", "Secondary consumers", "Apex · logs, plans, task lists"];
    if (F.stats) setSceneStat(`mean level ${F.stats.mean.toFixed(1)} · top ${F.stats.maxLevel.toFixed(1)} · incoherence ${F.stats.incoherence.toFixed(2)} · connectance ${(F.stats.connectance * 100).toFixed(1)}% · written links only`);
    NAMES.forEach((nm, L) => { const p = scr(0, 420 - L * F.step, R), half = F.step * 0.45; if (L % 2 === 0) { ctx.fillStyle = "rgba(255,255,255,.03)"; ctx.fillRect(0, p.y - half * k, W, 2 * half * k); }
      if (!F.levels[L]) return; const t = `${nm} (${F.levels[L]})`, f = `700 10.5px ${font}`, y = p.y - half * 0.8 * k;
      ctx.font = f; freeSpot(14, y - 8, ctx.measureText(t).width + 6, 16);   // reserved, so note labels steer around the level's name
      haloText(t, 14, y, "rgba(220,252,231,.75)", "#14231b", f); });
    ctx.lineWidth = 0.7;
    for (const l of visLinks) { if (l.kind !== "link" || special(l.s) || special(l.t) || l.s.isolated || l.t.isolated) continue;
      const [lo, hi] = l.s.y > l.t.y ? [l.s, l.t] : [l.t, l.s], a = scr(lo.x, lo.y, R), b = scr(hi.x, hi.y, R), on = !litSet || (litSet.has(l.s.id) && litSet.has(l.t.id));
      ctx.strokeStyle = on && litSet ? "rgba(253,224,71,.7)" : "rgba(187,247,208,.07)"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.bezierCurveTo(a.x, (a.y + b.y) / 2, b.x, (a.y + b.y) / 2, b.x, b.y); ctx.stroke(); }
    dots(n => !special(n) && !n.ghost && !n.isolated, n => F.endangered.has(n.id) ? "#f87171" : colorOf(n.cluster), n => Math.max(2.4, (2.8 + 13 * importance(n)) * Math.sqrt(k)), R);
    stepFoodweb(now, k, R);
    if (st.selected && P.has(st.selected) && !special(byId[st.selected])) {   // what depends on this note
      const q = P.get(st.selected), d = dependents(st.selected).size, t = d ? `${d} note${d > 1 ? "s" : ""} depend on this` : "nothing above depends on this";
      haloText(t, q.x, q.y - q.r - 12, "#fde68a", "#14231b", `700 11px ${font}`, "center");
    }
    F.endangered.forEach(id => { const p = P.get(id); if (!p) return; ctx.strokeStyle = `rgba(248,113,113,${0.5 + 0.4 * Math.sin(now / 400)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 3, 0, 2 * Math.PI); ctx.stroke(); });
    noteLabels([...F.endangered, ...nodes.filter(n => !special(n) && !n.isolated && P.has(n.id)).sort(byImportance).map(n => n.id)], "#ecfdf5", "#14231b", k > 1.3 ? 90 : 24);
    selRing(R);
  }

