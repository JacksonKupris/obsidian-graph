  // ---------------------------------------------------------------- the Graph's picture: the library's star field
  // The plugin keeps where each note is, what is picked and every action; the library only draws what it is handed, as light
  // (views/src/starfield.js). 2D and 3D alike, in a pane big enough to look at. Rings, names and marks stay on the 2D canvas
  // over it. No WebGL: everything is drawn on the 2D canvas.
  const NIGHT = { bg: "#01020a", fg: "#e8eefc", muted: "#8b96b3" };   // the sky is night in every theme, so what is written on it is too
  let starry = null, starsDead = false;
  const starsWanted = () => !opts.compact && !opts.embed && (st.view === "2d" || st.view === "3d");
  function starsOn() {
    if (!starsWanted() || starsDead) return false;
    if (!starry) {
      const host = document.createElement("div"); host.className = "vg-stars"; host.hidden = true; host.setAttribute("aria-hidden", "true"); wrap.insertBefore(host, cv);
      try { starry = { host, field: VaultGraphViews.starField(host) }; }
      catch (e) { console.warn("Vault Graph: no WebGL, drawing on the 2D canvas", e); host.remove(); starsDead = true; return false; }
      const redraw = () => { dirty = true; kick(); };
      for (const ev of ["webglcontextlost", "webglcontextrestored"]) starry.field.canvas.addEventListener(ev, e => { e.preventDefault(); redraw(); });
    }
    return !starry.field.lost();
  }
  const showStars = on => { if (starry) starry.host.hidden = !on; };
  const starsGone = () => { if (starry) { starry.field.dispose(); starry.host.remove(); starry = null; } };

  // hands the frame to the library: where each note is and how it looks, the links, and a glow behind each topic
  function drawStarGraph(order, litSet, fd) {
    const three = st.three, stars = [], links = [];
    if (!fd) {
      const sum = {};
      for (const n of order) if (n.cluster >= 0 && !special(n)) { const p = P.get(n.id), g = sum[n.cluster] || (sum[n.cluster] = { x: 0, y: 0, c: 0, list: [], lit: false }); g.x += p.x; g.y += p.y; g.c++; g.list.push(p); if (litSet && litSet.has(n.id)) g.lit = true; }
      for (const [c, g] of Object.entries(sum)) {
        if (g.c < 4) continue;
        const x = g.x / g.c, y = g.y / g.c, spread = Math.sqrt(g.list.reduce((s, p) => s + (p.x - x) ** 2 + (p.y - y) ** 2, 0) / g.c);
        stars.push({ x, y, r: Math.min(Math.max(W, H) * 0.3, spread + 24), color: glColor(colorOf(+c)), a: litSet && !g.lit ? 0.03 : 0.13, kind: 4 });
      }
    }
    // the more links there are, the fainter each one: together they keep about the same light
    const thread = Math.max(0.07, Math.min(0.4, 9 / Math.sqrt(visLinks.length || 1)));
    for (const l of visLinks) {
      if (VGRules.SUGGESTION_KINDS.has(l.kind)) continue;   // suggestions are dashed, on the canvas above
      const a = P.get(l.s.id), b = P.get(l.t.id); if (!a || !b) continue;
      const off = litSet && !(litSet.has(l.s.id) && litSet.has(l.t.id));
      let al = off ? 0.015 : litSet ? 0.75 : l.kind === "link" ? thread : thread * 0.45;
      if (three && !off) al *= Math.max(0.3, Math.min(1, (a.s + b.s) / 2 / cam.k));   // farther, fainter
      links.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, color: l.kind === "link" ? glColor(fillOf(l.s)) : glColor(NIGHT.muted), a: al });
    }
    for (const n of order) {
      const p = P.get(n.id), { r, a } = three ? glLook(n, p, litSet, fd) : flatLook(n, p, litSet, fd);
      p.r = r; p.a = a; if (a < 0.02) continue;
      stars.push({ x: p.x, y: p.y, r, color: glColor(fillOf(n)), a: three ? a * Math.min(1, Math.max(0.45, p.s / cam.k)) : a, kind: n.ghost ? 1 : n.person ? 2 : n.moc ? 3 : 0 });
    }
    // the far stars swing with the camera in 3D, and drift a little as the flat graph is moved
    starry.field.draw({ w: W, h: H, ratio: glScale(), yaw: three ? cam.yaw : -cam.tx * 0.00025, pitch: three ? cam.pitch : cam.ty * 0.00025, stars, links });
  }
