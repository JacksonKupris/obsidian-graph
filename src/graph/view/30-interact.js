  // ---------------------------------------------------------------- frame loop
  let settledShown = false, lastNeural = 0, onScreen = true, lastMapAnim = 0, lastCosmos = 0, lastSettle = 0, drawMs = 0, statusAt = 0, statusWas = "";
  const liveEdits = [];   // notes edited while the graph is open (from live sync): {id, t}
  const tickOf = (o, now) => { const dt = Math.min(100, now - (o.last || now)); o.last = now; return reducedMotion() ? 0 : dt; };
  // How often a view that moves by itself is drawn, for every view (the library's own views: views/src/pace.js, the same numbers).
  //   being moved (busy)                      every screen refresh
  //   behind another program                  FPS_AWAY
  //   in use                                  FPS, on a phone FPS_PHONE; in a small pane at most FPS_COMPACT; under a report less (lensFps)
  //   no input for REST_MS                    FPS_REST: it is still looked at, but nobody is waiting on it
  // A scene with cheap frames says what it can afford on a phone (phoneFps, restFps), and a game has its own rate (fps) while it is played.
  // The rates divide 60 Hz: an even cadence, no judder. 0 = no limit.
  const FPS = 30, FPS_PHONE = 20, FPS_REST = 10, FPS_COMPACT = 15, FPS_AWAY = 3, REST_MS = MOBILE ? 20000 : 60000;
  let lastInput = performance.now();   // any sign of use, the mouse passing over too (lastInteract is a press, a wheel turn or a key)
  const inUse = () => { lastInput = performance.now(); };
  for (const type of ["pointerdown", "pointermove", "wheel", "keydown"]) root.addEventListener(type, inUse, { passive: true, capture: true });
  let gameScreenAt = "";   // the game's screen (its opening, play, its end) as last drawn
  const isPlayed = sc => !!(sc && sc.game && sc.state && sc.state.state === "play");
  function paceFps(now, busy, sc = {}) {
    if (busy) return 0;
    if (!document.hasFocus()) return FPS_AWAY;
    if (isPlayed(sc)) return lensFps(opts.compact ? Math.min(FPS_COMPACT, sc.fps || FPS) : sc.fps || FPS);
    const fps = now - lastInput > REST_MS ? (MOBILE && sc.restFps) || FPS_REST : MOBILE ? sc.phoneFps || FPS_PHONE : FPS;
    return lensFps(Math.min(fps, opts.compact ? FPS_COMPACT : FPS));
  }
  // Movement worked out a step at a time runs at STEP_HZ on every screen, whatever rate it is drawn at: how many steps are due now.
  const STEP_HZ = 60, STEPS_MOST = 10;
  let stepAt = 0;
  function stepsDue(now) {
    const due = Math.floor((now - stepAt) * STEP_HZ / 1000 + 0.01);
    if (due > STEPS_MOST || due < 0) { stepAt = now; return 1; }   // back from a pause: carry on from here
    stepAt += due * 1000 / STEP_HZ; return due;
  }
  // An embed scrolled out of view (or a hidden pane) costs nothing: the loop stops and restarts when it's back
  const io = typeof IntersectionObserver === "function" ? new IntersectionObserver(es => {
    onScreen = es[es.length - 1].isIntersecting; if (onScreen) { dirty = true; kick(); }
  }) : null;
  function frame(now) {
    raf = 0;
    if (destroyed || !onScreen) return;
    let more = false;
    // with another program in front, Cosmos's endless orbits are worked out and drawn 3 times a second, not at every frame
    const away = isCosmos() && !morph && !tween && !drag && !document.hasFocus();
    if (morph) {   // layout transition (2D/3D <-> neural)
      const u = Math.min(1, (now - morph.t0) / morph.ms), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      for (const n of nodes) {
        const a = morph.from.get(n.id), b = morph.to.get(n.id);
        n.x = a[0] + (b[0] - a[0]) * e; n.y = a[1] + (b[1] - a[1]) * e; n.z = a[2] + (b[2] - a[2]) * e;
      }
      if (u >= 1) { morph = null; if (!neural()) alpha = Math.max(alpha, 0.04); if (layoutDue) { layoutDue = false; if (mapView()) applyMapLayout(false); } }
      more = true; dirty = true;
    }
    if (replay && replay.playing) { stepTime(now); more = true; dirty = true; }
    if (isCosmos() && !morph) alpha = Math.max(alpha, 0.1);   // orbits keep moving
    const steps = away ? 1 : isCosmos() ? stepsDue(now) : Math.min(2, stepsDue(now));   // a slow frame must not be made slower by catching up   // settling takes the same time on every screen
    if (alpha > 0.005 && !neural() && !mapView() && !(isCosmos() && (st.paused || away))) {
      for (let i = 0; i < steps; i++) tick();
      more = true;
      // a settling layout is drawn at the pace of a view nobody is moving (the last step always), not at every screen refresh
      const fps = paceFps(now, morph || tween || drag || cam.spin);
      if (!isCosmos() && (!fps || alpha <= 0.005 || now - lastSettle >= 1000 / fps - 2)) { lastSettle = now; dirty = true; }   // Cosmos never settles: its pace is below
      if (alpha <= 0.005) { persistSoon(); renderStatus(); }   // settled: remember layout
      else if (settledShown && now - statusAt >= 250) { statusAt = now; renderStatus(); }
    }
    if (cam.spin && st.three) {   // orbit momentum after a flick
      turnBy(cam.spin.y, cam.spin.p);
      cam.spin.y *= 0.9; cam.spin.p *= 0.9; dirty = true; more = true;
      if (Math.abs(cam.spin.y) + Math.abs(cam.spin.p) < 0.0005) cam.spin = null;
    }
    if (tween) {
      const u = Math.min(1, (now - tween.t0) / tween.ms), e = 1 - Math.pow(1 - u, 3);
      for (const key of TWEEN_KEYS) cam[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * e;
      if (!(cam.k > 0.03)) cam.k = 0.03;   // a bad target (e.g. fitting an empty set) must never flip the view
      if (u >= 1) tween = null; else more = true;
      dirty = true;
    }
    if (isCosmos()) {
      const fps = paceFps(now, morph || tween || drag || cam.spin || (st.ship && !away));
      if (!fps || now - lastCosmos >= 1000 / fps - 2) { lastCosmos = now; dirty = true; if (away && !st.paused) tick(); }
      more = true; if (st.ship && !away) for (let i = 0; i < steps; i++) shipStep(); }
    // Animated maps (ships, wind, twinkling, swaying plants, pulses) and games. Under reduced motion a map holds still; a game runs.
    const sc = mapView() ? SCENES[st.view] || {} : null;
    if (sc && (!reducedMotion() || sc.game)) {
      const fps = paceFps(now, morph || tween || drag, sc), was = gameScreenAt; gameScreenAt = sc.game && sc.state ? sc.state.state : "";
      if (!fps || gameScreenAt !== was || now - lastMapAnim >= (gameStill(sc) ? STILL_MS : 1000 / fps - 2)) { lastMapAnim = now; dirty = true; }
      more = true;
    }
    if (neural() && !libShown()) {   // living view: pulses + slow drift while idle (the library's brain runs its own)
      const fps = paceFps(now, morph || tween || drag || cam.spin);
      const dt = Math.min(250, now - (lastNeural || now));
      if (!fps || dt >= 1000 / fps) {
        if (st.three && !isCosmos() && !opts.compact && !drag && !tween && !reducedMotion() && now - lastInteract > 3500) cam.yaw += 0.0016 * dt / 16.7;   // not in small panes: it drifts a few notes out of view
        lastNeural = now; dirty = true;
      }
      more = true;
      if ((st.selected || (st.three && glOn())) && dirty && (now | 0) % 6 === 0) renderHud();
    }
    if (dirty && W) { const t0 = performance.now(); draw(now); drawMs = drawMs * 0.9 + (performance.now() - t0) * 0.1; dirty = false; }
    if (refitOnSettle && alpha < 0.05 && W && !morph) { const p = refitOnSettle; refitOnSettle = null; if (!cam.userMoved) { fit(p, 400); more = true; } }
    if (!fitted && (alpha < 0.05 || neural() || mapView()) && W && !morph) { fitted = true; fit(neural() ? n => !special(n) : mapView() ? mapFitPred() : null, 600); more = true; }
    if (more) kick();
  }
  function kick() { if (!raf && !destroyed) raf = requestAnimationFrame(frame); }
  const sizeCanvas = () => {
    const dpr = screenDpr();
    W = wrap.clientWidth; H = wrap.clientHeight;
    cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
    cv.style.width = W + "px"; cv.style.height = H + "px";
    if (fitted && !cam.userMoved) fit(lastFit, 0);   // keep the framing until the user pans/zooms
    if (W && fitted) { draw(performance.now()); dirty = false; }   // a resize clears the canvas: drawn again before the browser paints, or one empty frame shows
    dirty = true; kick();
  };
  watch("ResizeObserver", sizeCanvas, wrap);
  // the window moved to a screen with other scaling: the same size in CSS, so ResizeObserver stays quiet, but a new density
  let dprQuery = null;
  const dprChanged = () => { if (destroyed) return; sizeCanvas(); watchDpr(); };
  const watchDpr = () => { if (dprQuery) dprQuery.removeEventListener("change", dprChanged); dprQuery = window.matchMedia ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`) : null; if (dprQuery) dprQuery.addEventListener("change", dprChanged); };
  watchDpr();
  if (io && !opts.alwaysOn) io.observe(wrap);   // alwaysOn: the plugin's off-screen self-test still has to draw
  if (opts.embed) cv.style.touchAction = "pan-y pinch-zoom";   // one finger scrolls the page around the embed
  const narrow = () => root.clientWidth < 760;
  // a lens sits beside the view on a wide pane (vault_graph_view.css, same width), so choosing a row shows it there; narrower, the lens covers the view and closes first
  const lensBeside = () => root.clientWidth >= 1100;
  // a lens over the picture leaves little to see, and one beside it has your attention: the picture needn't animate at full rate
  const lensFps = fps => (!fps || !lensKey ? fps : Math.min(fps, lensBeside() ? 12 : 3));
  // in a narrow pane the side panel is a drawer over the toolbar: anything that opens a panel or acts on the graph closes it
  // the sidebar slides over the graph on a narrow pane, and where an open note would leave the graph too little room (view.css: the same width)
  const drawerMode = () => narrow() || (root.classList.contains("has-inspector") && root.clientWidth < 1320);
  // closeDrawer(true) is for a detail opened from the panel: Back (goBack) then brings the panel back; tapping the graph does not
  let drawerBack = false;
  const closeDrawer = back => { const was = root.classList.contains("vg-side-open"); if (!back) drawerBack = false; else if (was && drawerMode()) drawerBack = true; if (drawerMode()) root.classList.remove("vg-side-open"); };

  // ---------------------------------------------------------------- pointer (mouse, pen, touch)
  // the notes a pointer can reach: what's drawn (map views also draw unlinked notes, through mapShown)
  const pickable = () => mapView() ? nodes.filter(mapShown) : active;
  const hit = (mx, my) => {
    // closest centre relative to size wins; depth only breaks near-ties (a tiny node in front
    // of a big one must not steal clicks aimed at the big one's centre). Touch gets a bigger target.
    const slop = MOBILE ? 12 : 4;
    let best = null, bestScore = Infinity;
    for (const n of pickable()) {
      const p = P.get(n.id); if (!p || p.r == null || p.a < 0.15) continue;
      const d = Math.hypot(p.x - mx, p.y - my);
      if (d > p.r + slop) continue;
      const score = d / (p.r + slop) + p.depth * 1e-5;
      if (score < bestScore) { best = n; bestScore = score; }
    }
    return best;
  };
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // Move a node with the pointer; its neighbourhood follows through the springs. In 3D the screen delta
  // is mapped back through the camera rotation, so the node moves in the plane facing you.
  function dragNode(n, dx, dy) {
    const p = P.get(n.id); if (!p) return;
    const X = dx / p.s, Y = dy / p.s;
    let wx = X, wy = Y, wz = 0;
    if (st.three) {   // inverse of project(): un-pitch, then un-yaw (screen-plane delta has Z = 0)
      const [cy, sy, cp, sp] = rot(), z1 = -Y * sp;
      wy = Y * cp; wx = X * cy - z1 * sy; wz = X * sy + z1 * cy;
    } else if (cam.turn) { wx = Y; wy = -X; }   // undo proj()'s quarter turn
    const base = n.pin || [n.x, n.y, n.z];
    n.pin = [base[0] + wx, base[1] + wy, base[2] + wz];
    alpha = Math.max(alpha, 0.25); kick();
  }
  // Turn and tilt by a drag. A drawn floor turns where it stands: about its own middle while that's in the pane,
  // else about the middle of the pane.
  function turnBy(yaw, pitch) {
    if (!isoTurns()) { cam.yaw += yaw; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + pitch)); return; }
    const bounds = (mapCache[st.view] || {}).bounds || [], mid = i => (Math.min(...bounds.map(b => b[i])) + Math.max(...bounds.map(b => b[i]))) / 2;
    const q = bounds.length ? proj(mid(0), mid(1), 0, rot()) : null, M = isoScene();
    let u = q ? [q.x - W / 2, q.y - H / 2] : null, at = u && [M[0] * u[0] + M[1] * u[1], M[2] * u[0] + M[3] * u[1]];
    if (!at || Math.abs(at[0]) > W / 2 || Math.abs(at[1]) > H / 2) { u = [0, 0]; at = [0, 0]; }
    cam.yaw += yaw; cam.pitch = isoPitch(cam.pitch + pitch);
    const now = isoFlat(...at); cam.tx += now[0] - u[0]; cam.ty += now[1] - u[1];
  }
  let drag = null, pinch = null, lastTap = null, pressTimer = 0;
  const pointers = new Map();
  // A scene that owns the canvas outright (a game: several fingers, a captured mouse) gets the raw events first. Before
  // setPointerCapture, which throws while the mouse is locked to the canvas.
  const scenePointer = (phase, e) => { const d = SCENES[st.view]; if (!d || !d.pointer) return false; if (gameStill(d)) { dirty = true; kick(); } return !!d.pointer(phase, e, ...local(e)); };
  cv.addEventListener("pointerdown", e => {
    if (scenePointer("down", e)) { root.focus({ preventScroll: true }); closeMenu(); closeDrawer(); lastInteract = performance.now(); return; }
    cv.setPointerCapture(e.pointerId); root.focus({ preventScroll: true }); closeMenu();
    lastInteract = performance.now();
    closeDrawer();   // tapping the graph closes the drawer
    const [x, y] = local(e);
    pointers.set(e.pointerId, { x, y });
    if (pointers.size === 2) {   // pinch / two-finger pan
      clearTimeout(pressTimer); drag = null;
      const [a, b] = [...pointers.values()];
      pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, k0: cam.k, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, tx0: cam.tx, ty0: cam.ty };
      tween = null; return;
    }
    if (isCosmos() && st.placing) { placeBody(st.placing, x, y); return; }
    // a scene that takes drags itself (painting in Falling sand): press(phase, x, y) returns true to keep the pointer
    if (SCENES[st.view] && SCENES[st.view].press && !hit(x, y) && SCENES[st.view].press("down", x, y)) { pressing = true; return; }
    const body = isCosmos() ? bodyHit(x, y) : null;
    const n = body ? null : hit(x, y);
    const lasso = st.lasso || e.altKey;
    drag = { x, y, x0: x, y0: y, moved: false, orbit: (st.three || isoTurns()) && !e.shiftKey, node: lasso ? null : n, body, lasso, vy: 0, vp: 0, touch: e.pointerType === "touch" };
    tween = null; cam.spin = null;
    if (e.pointerType === "touch" && n && !lasso) {   // long-press selects (and buzzes)
      pressTimer = setTimeout(() => { if (drag && !drag.moved) { drag.longPress = true; select(n.id); if (navigator.vibrate) navigator.vibrate(12); } }, 520);
    }
  });
  cv.addEventListener("pointermove", e => {
    if (scenePointer("move", e)) return;
    const [x, y] = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x, y });
    if (pressing && SCENES[st.view] && SCENES[st.view].press) { SCENES[st.view].press("move", x, y); dirty = true; kick(); return; }
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const k = Math.min(12, Math.max(0.03, pinch.k0 * d / pinch.d0)), r = k / pinch.k0;
      const [ax, ay] = isoFlat(pinch.mx - W / 2, pinch.my - H / 2), [px, py] = isoFlat(mx - pinch.mx, my - pinch.my);
      cam.k = k; cam.tx = ax - (ax - pinch.tx0) * r + px; cam.ty = ay - (ay - pinch.ty0) * r + py;
      cam.userMoved = true; dirty = true; kick(); return;
    }
    if (drag) {
      const dx = x - drag.x, dy = y - drag.y;
      if (!drag.moved && Math.abs(x - drag.x0) + Math.abs(y - drag.y0) > (drag.touch ? 8 : 3)) { drag.moved = true; clearTimeout(pressTimer); root.classList.add("is-dragging"); }
      if (drag.moved) {
        lastInteract = performance.now();
        if (drag.body) { [drag.fvx, drag.fvy] = dragBody(drag.body, x, y, dx, dy); persistSoon(); }
        else if (drag.lasso) { drawLassoBox(drag.x0, drag.y0, x, y); }
        else if (drag.node && !neural() && !mapView()) dragNode(drag.node, dx, dy);
        else if (drag.orbit) {
          drag.vy = dx * 0.006; drag.vp = dy * 0.006;
          turnBy(drag.vy, drag.vp);
        } else { const [px, py] = isoFlat(dx, dy); cam.tx += px; cam.ty += py; st.follow = null; }
        if (!drag.node) cam.userMoved = true;
        drag.x = x; drag.y = y; tip.classList.remove("is-on"); dirty = true; kick();
      }
      return;
    }
    if (e.pointerType === "touch") return;   // no hover on touch
    const n = hit(x, y), id = n ? n.id : null;
    if (id !== st.hover) {
      st.hover = id; dirty = true; kick();
      cv.style.cursor = n ? "pointer" : (st.three || isoTurns() ? "grab" : "default");
      if (n && opts.onHoverNote && !special(n)) opts.onHoverNote(n.id, e);
    }
    if (n) {
      const sub = n.moc ? `Topic map · lists ${plural(n.outlinks, "note")}${mocs.some(m => m.id === n.id) ? ` for ${esc(clusterName(n.cluster))}` : ""}` : n.ghost ? `Not written yet · linked from ${plural(n.from.length, "note")}` : n.person ? `Person · ${plural(n.outlinks, "linked note")}`
        : `${plural(nb[n.id].size, "link")} · ${esc(clusterName(n.cluster))}${n.recent ? ` · ${n.recent} recent` : ""}${n.tasks ? ` · ${plural(n.tasks, "open task")}` : ""}`;
      tip.innerHTML = `<div class="vg-tip-title"><span class="vg-dot" style="background:${fillOf(n)}"></span>${esc(n.name)}</div>` +
        `<div class="vg-muted">${esc(n.folder || "/")}</div><div class="vg-tip-meta">${sub}</div>`;
      tip.classList.add("is-on");
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = (x + 14 + tw > W ? Math.max(4, x - 14 - tw) : x + 14) + "px";
      tip.style.top = Math.min(H - th - 4, y + 12) + "px";
    } else if (spotAt(x, y)) {   // a drawn control (a line's name, a ring): the pointer says so, and its title says what it does
      const title = spotAt(x, y)[5]; cv.style.cursor = "pointer";
      tip.classList.toggle("is-on", !!title);
      if (title) { tip.innerHTML = `<div class="vg-tip-title">${esc(title)}</div>`; tip.style.left = Math.max(4, Math.min(W - tip.offsetWidth - 4, x + 14)) + "px"; tip.style.top = Math.min(H - tip.offsetHeight - 4, y + 12) + "px"; }
    } else if (lobeAt(x, y) != null) {
      const c = lobeAt(x, y), g = lobeStats[c] || { notes: 0, fresh: 0, stale: 0, tasks: 0 };
      const map = mocOf[c];
      tip.innerHTML = `<div class="vg-tip-title"><span class="vg-dot" style="background:${neonOf(c)}"></span>${esc(clusterName(c))}</div>` +
        `<div class="vg-tip-meta">${plural(g.notes, "note")} · ${g.fresh} edited this week · ${plural(g.stale, "stale note")} (${Q.stale_days}+ days)` +
        `${g.tasks ? ` · ${plural(g.tasks, "open task")}` : ""}</div><div class="vg-muted">${map ? `Map: ${esc(map.title)}` : "No map for this topic yet"} · click to focus</div>`;
      tip.classList.add("is-on"); cv.style.cursor = "pointer";
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = (x + 14 + tw > W ? Math.max(4, x - 14 - tw) : x + 14) + "px";
      tip.style.top = Math.min(H - th - 4, y + 12) + "px";
    } else { tip.classList.remove("is-on"); cv.style.cursor = st.three ? "grab" : "default"; }
  });
  const lobeAt = (x, y) => { if (!neural()) return null; const s = lobeSpots.find(([lx, ly, w, h]) => x >= lx && x <= lx + w && y >= ly && y <= ly + h); return s ? s[4] : null; };
  const endPointer = e => {
    pointers.delete(e.pointerId);
    if (pinch) { if (pointers.size < 2) pinch = null; drag = null; return true; }
    return false;
  };
  cv.addEventListener("pointerleave", e => { tip.classList.remove("is-on"); if (st.hover) { st.hover = null; dirty = true; kick(); } });
  cv.addEventListener("pointercancel", e => { if (scenePointer("cancel", e)) return; endPointer(e); drag = null; clearTimeout(pressTimer); root.classList.remove("is-dragging"); });
  cv.addEventListener("pointerup", e => {
    if (scenePointer("up", e)) return;
    clearTimeout(pressTimer);
    if (pressing) { pressing = false; if (SCENES[st.view] && SCENES[st.view].press) SCENES[st.view].press("up", ...local(e)); endPointer(e); drag = null; return; }
    if (endPointer(e)) return;
    const d = drag; drag = null; root.classList.remove("is-dragging");
    if (d && d.lasso) { finishLasso(d, ...local(e)); return; }
    if (d && d.body) { if (!d.moved) selectBody(d.body.id); else releaseBody(d.body, d.fvx || 0, d.fvy || 0); return; }
    if (d && d.node && d.node.pin) { d.node.pin = null; alpha = Math.max(alpha, 0.15); kick(); }   // let go: it springs back into place
    if (d && d.moved && d.orbit && !d.node && Math.abs(d.vy) + Math.abs(d.vp) > 0.004) { cam.spin = { y: d.vy, p: d.vp }; kick(); }
    if (!d || d.moved || d.longPress) return;
    const [x, y] = local(e), badge = st.layers.attention ? ringBadgeAt(x, y) : null;
    if (badge) { pickMany(badge.ids); return; }   // a count badge: the notes behind it, as a selection
    const n = hit(x, y);
    if (d.touch) {   // double-tap focuses (dblclick doesn't fire reliably for touch)
      const now = performance.now();
      if (n && lastTap && lastTap.id === n.id && now - lastTap.t < 320) { lastTap = null; enterFocus(n.id); return; }
      lastTap = n ? { id: n.id, t: now } : null;
    }
    if (!n) { const sp = spotAt(x, y); if (sp) { sp[4](x, y); dirty = true; kick(); return; } }
    if (!n && isCosmos()) {
      const moon = moonSpots.find(([mx, my]) => Math.hypot(mx - x, my - y) < 6);
      if (moon) { select(moon[2]); const tb = $(".vg-inspector .vg-tasksbox"); if (tb) renderTasks(moon[2], tb); return; }
      const con = constSpots.find(([cx, cy, w, h]) => x >= cx && x <= cx + w && y >= cy && y <= cy + h);
      if (con) { applySaved(con[4]); return; }
      const w = wormholeHit(x, y); if (w) { select(w.s.id); return; }
      if (st.ship) { warpTo(x, y); return; }
    }
    if (!n && lobeAt(x, y) != null) { focusClusters([lobeAt(x, y)]); return; }
    if (!n) { clearHighlight(); clearMulti(); select(null); if (st.body) { st.body = null; $(".vg-inspector").hidden = true; root.classList.remove("has-inspector"); } return; }
    if ((e.ctrlKey || e.metaKey) && opts.openNote && !special(n)) { opts.openNote(n.id, true); return; }
    if (e.shiftKey && st.selected && st.selected !== n.id) { findPath(st.selected, n.id); return; }
    if (opts.compact && opts.openNote && !special(n)) { opts.openNote(n.id, false); return; }   // side pane: click opens
    select(n.id);
  });
  cv.addEventListener("dblclick", e => {
    if (SCENES[st.view] && SCENES[st.view].pointer) return;
    const [x, y] = local(e), n = hit(x, y);
    if (n && !special(n) && st.focus !== n.id) enterFocus(n.id);
    else if (!n) fit(st.focusDist ? m => st.focusDist.has(m.id) : lastFit, 400);   // empty space: recenter
  });   // touch already focused on double-tap
  cv.addEventListener("wheel", e => {
    if (SCENES[st.view] && SCENES[st.view].wheel && !opts.embed) { e.preventDefault(); SCENES[st.view].wheel(e); return; }
    if (opts.embed && !e.ctrlKey && !e.metaKey) return;   // let the note scroll
    e.preventDefault(); tween = null; lastInteract = performance.now();
    if (glOn()) {   // in the 3D scenes the wheel flies: things come towards you and past you, and what's nearer moves more
      const room = UI.size.focal - cam.d; cam.d = Math.max(glHome - 1800, Math.min(UI.size.focal + 1400, cam.d - e.deltaY * 0.0016 * Math.max(90, Math.abs(room)))); cam.userMoved = true; dirty = true; kick(); return; }
    const [mx, my] = local(e), k = Math.min(12, Math.max(0.03, cam.k * Math.exp(-e.deltaY * 0.0015))), r = k / cam.k;
    const [ax, ay] = isoFlat(mx - W / 2, my - H / 2); cam.tx = ax - (ax - cam.tx) * r; cam.ty = ay - (ay - cam.ty) * r;
    cam.k = k; cam.userMoved = true; dirty = true; kick();
  }, { passive: false });

  // ---------------------------------------------------------------- lasso + multi-select
  const lassoEl = $(".vg-lasso");
  function drawLassoBox(x0, y0, x1, y1) {
    lassoEl.hidden = false;
    Object.assign(lassoEl.style, { left: Math.min(x0, x1) + "px", top: Math.min(y0, y1) + "px", width: Math.abs(x1 - x0) + "px", height: Math.abs(y1 - y0) + "px" });
  }
  function finishLasso(d, x, y) {
    lassoEl.hidden = true;
    const [x0, x1] = [Math.min(d.x0, x), Math.max(d.x0, x)], [y0, y1] = [Math.min(d.y0, y), Math.max(d.y0, y)];
    const ids = pickable().filter(n => { const p = P.get(n.id); return p && p.a > 0.2 && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && !n.ghost; }).map(n => n.id);
    setLassoMode(false);
    if (!ids.length) return;
    pickMany(ids);
  }
  function setLassoMode(on) { st.lasso = on; $(".vg-lassobtn").setAttribute("aria-pressed", on); syncSelects(); root.classList.toggle("is-lasso", on); if (on) toast("Drag a box around the notes to select"); }
  $(".vg-lassobtn").onclick = () => setLassoMode(!st.lasso);
  // several notes as one selection: a lasso, a ring's number, a reason in the key
  function pickMany(ids) { st.multi = new Set(ids); select(null); showMulti(); dirty = true; kick(); }
  function clearMulti() { if (!st.multi) return; st.multi = null; const box = $(".vg-inspector"); box.hidden = true; root.classList.remove("has-inspector"); dirty = true; kick(); }
  function showMulti() {
    $(".vg-inspector").dataset.id = "";   // not a single note: the next note shown starts at the top
    const ids = [...st.multi], box = $(".vg-inspector"), groups = {};
    ids.forEach(id => (groups[byId[id].cluster] = groups[byId[id].cluster] || []).push(id));
    box.hidden = false; root.classList.add("has-inspector");
    // the reasons behind any rings in the selection, counted by reason: a ring number opens notes, and this says why they were flagged
    const tally = new Map(); if (st.layers.attention) ids.forEach(id => reasonsOf(id).forEach(k => tally.set(k, (tally.get(k) || 0) + 1)));
    const why = tally.size ? `<p class="vg-ins-why">Needs attention: ${[...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="vg-lg-attn-name" style="--ring:${VGActions.reasonLook(k).color}">${esc(VGActions.reasonLook(k).label)} · ${n}</span>`).join(" ")}</p>` : "";
    // why each one is here, and the one with the most reasons to start on
    const reasons = id => st.layers.attention ? reasonsOf(id).map(k => VGActions.reasonLook(k).label) : [];
    const worst = [...ids].sort((a, b) => reasons(b).length - reasons(a).length)[0];
    box.innerHTML = `<div class="vg-sheet-handle" aria-hidden="true"></div>
      <div class="vg-ins-head"><span class="vg-chip" style="--c:${css("--vg-accent")}">Selection</span>
        <button class="vg-ibtn vg-ins-close" aria-label="Close" title="Close (Esc)">${icon("close")}</button></div>
      <h2 class="vg-ins-title">${plural(ids.length, "note")} selected</h2>
      ${why}
      <div class="vg-ins-actions vg-wrap">
        ${reasons(worst).length ? `<button class="vg-btn vg-btn-primary vg-multi-first">Start with ${esc(label(worst))}</button>` : ""}
        <button class="vg-btn" data-act="copy">${icon("copy", 14)} Copy links</button>
        ${opts.writeNote ? `<button class="vg-btn" data-act="map">${icon("file", 14)} Map note</button>` : ""}
      </div>
      <div class="vg-ins-sec">${Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([c, ms]) =>
        groupHtml(c, ms.sort((a, b) => reasons(b).length - reasons(a).length), true, m => esc(reasons(m).join(" · ")))).join("")}</div>`;
    box.querySelector(".vg-ins-close").onclick = clearMulti;
    const first = box.querySelector(".vg-multi-first"); if (first) first.onclick = () => reveal(worst);
    box.querySelector('[data-act="copy"]').onclick = () => copy(ids.map(id => mdLink(id)).join("\n"), `Copied ${plural(ids.length, "link")}`);
    const map = box.querySelector('[data-act="map"]'); if (map) map.onclick = () => writeMap(ids, "Selection");
    wire(box); wireSheet(box);
  }

  // ---------------------------------------------------------------- keyboard
  // Keys held to move (the Dungeon's walk, the Cosmos ship) are let go wherever the key comes up: the keyup can land
  // outside the graph (the inspector or another window has focus), which left the walker walking. Losing the window,
  // hiding the tab or changing view lets go of all of them. Each owner says how: holdKeys({ up(key), all() }).
  const held = [], win = root.ownerDocument.defaultView || window;
  function holdKeys(o) { held.push(o); }
  function releaseKeys() { held.forEach(o => o.all()); }
  const keyUp = e => { const k = e.key.toLowerCase(); held.forEach(o => o.up(k)); };
  const onHidden = () => { if (root.ownerDocument.hidden) releaseKeys(); };
  win.addEventListener("keyup", keyUp, true); win.addEventListener("blur", releaseKeys);
  root.ownerDocument.addEventListener("visibilitychange", onHidden);   // all three removed in destroy()
  holdKeys({ up: k => { const d = SCENES[st.view]; if (d && d.key) d.key(k, false); },
    all: () => Object.values(SCENES).forEach(d => d.release && d.release()) });
  function setWhyOpen(on) { root.classList.toggle("why-open", on); const a = $(".vg-lg-attn-head"); if (a) a.setAttribute("aria-expanded", String(on)); }
  function setLegendOpen(on) { root.classList.toggle("legend-open", on); $(".vg-legend-key").setAttribute("aria-expanded", String(on)); if (!on) setWhyOpen(false); dirty = true; kick(); }
  const toggleLegend = () => setLegendOpen(!root.classList.contains("legend-open"));
  $(".vg-legend-key").onclick = toggleLegend;
  const toggleWhy = () => { const on = !root.classList.contains("why-open"); if (on) setLegendOpen(true); setWhyOpen(on); };
  // the needs-attention entry lists the ring names above the key (a phone's open key lists them already)
  $(".vg-legend").addEventListener("click", e => {
    const why = e.target.closest("[data-why]"); if (why) { setLegendOpen(false); pickMany(nodes.filter(n => reasonsOf(n.id).includes(why.dataset.why)).map(n => n.id)); return; }   // a reason: the notes ringed for it, as a selection
    if (e.target.closest(".vg-lg-attn-names")) return;
    if (e.target.closest(".vg-lg-attn-set")) { toggleWhy(); $(".vg-lg-attn-head").focus({ preventScroll: true }); } });   // focus stays on the entry so Escape reaches the key handler
  $(".vg-legend").addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.closest(".vg-lg-attn-head")) { e.preventDefault(); toggleWhy(); } });
  // One step back: closes the topmost layer. Escape runs it, and so does a phone's back gesture (handle.back). Returns 1 when
  // it closed something, 2 when it only left a text field (the key goes on to the host), 0 when there was nothing to close.
  function goBack(typingIn) {
    // the topmost layer goes first: an open report sits over the scene, so it closes before the scene (a game in play) does
    const dialog = $$(".vg-confirm").pop();   // a dialog is the top layer wherever focus is; its own key handler only hears Escape while focus is inside it
    if (dialog) { (dialog.querySelector('[data-c="no"]') || dialog.querySelector('[data-c="ok"]')).click(); return 1; }
    if ($(".vg-lens").hidden && SCENES[st.view] && SCENES[st.view].escape && SCENES[st.view].escape()) return 1;
    if (tour) endTour();
    else if (root.classList.contains("why-open")) setWhyOpen(false);
    else if (!$(".vg-viewcard").hidden) setViewCard(false);
    else if (!$(".vg-palette").hidden) { closePalette(); }
    else if (!$(".vg-picker").hidden) { closeMenu(); $(".vg-displaysel").focus(); }
    else if (!$(".vg-lens").hidden) closeLens();
    else if (typingIn) { typingIn.blur(); return 2; }
    else if (replay) stopTime();
    else if (st.lasso) setLassoMode(false);
    else if (st.placing) { stopPlacing(); dirty = true; }
    else if (st.body) { st.body = null; $(".vg-inspector").hidden = true; root.classList.remove("has-inspector"); dirty = true; }
    else if (st.path) clearPath();
    else if (st.focus && !st.quietFocus) exitFocus();
    else if (st.multi) clearMulti();
    else if (st.selected) { if (!stepBackNote()) closeNote(); }
    else if (st.highlight) dismissHighlight();
    else if (!$(".vg-inspector").hidden && $(".vg-inspector .vg-ins-close")) $(".vg-inspector .vg-ins-close").click();   // any other panel in the inspector (Cosmos's Populate proposal)
    else if (root.classList.contains("legend-open")) setLegendOpen(false);
    else if (st.ship) setShip(false);
    else if (tabBack) setTab(tabBack);
    else if (root.classList.contains("vg-side-open")) root.classList.remove("vg-side-open");
    else return 0;
    if (drawerBack) { drawerBack = false; if (drawerMode()) root.classList.add("vg-side-open"); }
    return 1;
  }
  // closing a panel, dialog or the tour removes the element that had focus, so focus falls to the page and every shortcut stops; it goes back to the graph
  root.addEventListener("focusout", e => { if (e.relatedTarget) return; setTimeout(() => { if (!destroyed && root.isConnected && (!document.activeElement || document.activeElement === document.body) && root.getClientRects().length > 0) { try { cv.focus({ preventScroll: true }); } catch (x) { /* not focusable here */ } } }, 0); });
  root.addEventListener("keydown", e => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); return; }
    if (e.key === "Escape") { if (goBack(typing ? e.target : null) === 1) e.stopPropagation(); return; }
    if (typing) return;
    lastInteract = performance.now();
    const k = KEYS.find(x => x.run && (x.match ? x.match(e) : !e.ctrlKey && !e.metaKey && !e.altKey && x.keys[0].toLowerCase() === e.key.toLowerCase()) && (!x.when || x.when()));
    if (k) { if (k.prevent) e.preventDefault(); k.run(e); }
  });
  // Every keyboard shortcut, once: the handler above runs them and the shortcuts sheet (?) lists them, so the two can't
  // disagree. keys[0] is the key matched unless match() says otherwise; an entry without run() is only listed.
  const KEYS = [
    { keys: ["W A S D", "Space", "1-6"], label: "Move, shoot, change gun (Dungeon)", prevent: true, match: e => !e.ctrlKey && !e.metaKey && !!(SCENES[st.view] && SCENES[st.view].keys && SCENES[st.view].keys.test(e.key.toLowerCase())),
      run: e => { SCENES[st.view].key(e.key.toLowerCase(), true); dirty = true; kick(); } },
    { keys: ["W A S D", "Q E"], label: "Fly the ship (Cosmos, ship on)", prevent: true, match: e => st.ship && isCosmos() && /^(w|a|s|d|q|e|arrowup|arrowdown|arrowleft|arrowright)$/.test(e.key.toLowerCase()),
      run: e => { ship.keys.add(e.key.toLowerCase()); kick(); } },
    { keys: ["/", "Ctrl K"], label: "Search notes, topics and inside notes", prevent: true, run: () => openPalette() },
    { keys: ["Esc"], label: "Close what's open, or step back one level" },
    { keys: ["Enter"], label: "Open the selected note (Ctrl+Enter: in a new tab)", match: e => e.key === "Enter", when: () => st.selected && opts.openNote && !special(byId[st.selected]), run: e => opts.openNote(st.selected, e.ctrlKey || e.metaKey) },
    { keys: ["F"], label: "Focus on the selected note and its neighbours", when: () => st.selected, run: () => enterFocus(st.selected) },
    { keys: ["Arrows"], label: "Move to the linked note in that direction (nothing selected: move the picture)", prevent: true, match: e => e.key.startsWith("Arrow") && !(st.ship && isCosmos()), run: e => walk(e.key) },
    { keys: ["Tab", "Shift Tab"], label: "Next or previous linked note", prevent: true, match: e => e.key === "Tab" && (e.target === cv || e.target === root || e.target === document.body), when: () => st.selected, run: e => cycleNeighbour(e.shiftKey ? -1 : 1) },
    { keys: ["+", "−"], label: "Zoom in or out", match: e => "+=-_".includes(e.key) && e.key.length === 1, run: e => zoomBy("+=".includes(e.key) ? 1.25 : 0.8) },
    { keys: ["0"], label: "Fit everything on screen", run: () => fitView() },
    { keys: ["M"], label: "Choose a view", prevent: true, run: () => { const v = $(".vg-viewsel"); v.focus(); if (v.showPicker) try { v.showPicker(); } catch (e) {} } },
    { keys: ["3"], label: "Switch 2D and 3D", run: () => setDim(dimOf() === "3d" ? "2d" : "3d") },
    { keys: ["N"], label: "Neural view", run: () => setView(neural() ? "3d" : "neural") },
    { keys: ["C"], label: "Cosmos view", run: () => setView(isCosmos() ? "2d" : "cosmos") },
    { keys: ["T"], label: "Time-lapse: the vault as it grew", run: () => toggleTime() },
    { keys: ["Space"], label: "Pause or play (Cosmos)", prevent: true, match: e => e.key === " ", when: () => isCosmos(), run: () => setPaused(!st.paused) },
    { keys: ["?"], label: "This list", match: e => e.key === "?", run: () => showKeys() },
  ];
  function showKeys() {
    const kbd = k => k.split(" ").map(x => `<kbd>${esc(x)}</kbd>`).join(" ");
    const shown = [...KEYS.filter(x => !x.match || !/ship/.test(x.label)), ...KEYS.filter(x => x.match && /ship/.test(x.label))];   // the ship's keys match first, read last
    confirmBox("Keyboard shortcuts", `<table class="vg-keys">${shown.map(x => `<tr><td>${x.keys.map(kbd).join(" or ")}</td><td>${esc(x.label)}</td></tr>`).join("")}</table>`, "Done", null, { only: true });
  }
  // Walk the graph from the keyboard: an arrow moves to the linked note lying most in that direction on
  // screen; with nothing selected, arrows pan.
  const ARROW = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function walk(key) {
    const [dx, dy] = ARROW[key];
    if (!st.selected && libOn()) { LIBV.handle.nudge(dx, dy); return; }
    if (!st.selected) { const [px, py] = isoFlat(dx * 80, dy * 80); cam.tx -= px; cam.ty -= py; cam.userMoved = true; dirty = true; kick(); return; }
    project();
    const a = noteSpot(st.selected); if (!a) return;
    let best = null, bestScore = Infinity;
    neighboursOf(st.selected).forEach(id => {
      const b = noteSpot(id); if (!b) return;
      const vx = b.x - a.x, vy = b.y - a.y, d = Math.hypot(vx, vy) || 1, cos = (vx * dx + vy * dy) / d;
      if (cos < 0.35) return;   // within ~70 degrees of the arrow
      const score = d * (2 - cos);
      if (score < bestScore) { best = id; bestScore = score; }
    });
    if (best) goTo(best); else toast("No linked note that way");
  }
  const neighboursOf = id => [...nb[id], ...(peopleOf[id] || [])].filter(m => byId[m] && active.includes(byId[m]))
    .sort((x, y) => byId[y].bc - byId[x].bc);
  let cycleFrom = null, cycleIdx = -1;
  function cycleNeighbour(dir) {
    if (cycleFrom === null || (st.selected !== cycleFrom && !nb[cycleFrom].has(st.selected))) { cycleFrom = st.selected; cycleIdx = -1; }
    const list = neighboursOf(cycleFrom); if (!list.length) return;
    cycleIdx = (cycleIdx + dir + list.length) % list.length;
    goTo(list[cycleIdx], true);
  }
  function goTo(id, keepCycle) {
    if (!keepCycle) cycleFrom = null;
    select(id);
    if (libOn()) return;   // it goes to the note itself
    const p = P.get(id);
    if (!p || p.x < 40 || p.y < 60 || p.x > W - 40 || p.y > H - 40) centreOn(id, cam.k);   // keep it on screen
  }

  // ---------------------------------------------------------------- focus mode
  function enterFocus(id, depth, quiet) {
    if (!st.focus && !neural()) keepLayout();
    st.focus = id; st.focusDepth = depth || st.focusDepth; st.quietFocus = !!quiet;
    const dist = new Map([[id, 0]]), queue = [id];
    while (queue.length) {
      const v = queue.shift(), d = dist.get(v);
      if (d >= st.focusDepth) continue;
      nb[v].forEach(m => { if (!dist.has(m) && baseVisible(byId[m])) { dist.set(m, d + 1); queue.push(m); } });
    }
    st.focusDist = dist;
    const n = byId[id];
    if (!neural()) { cam.cx = n.x; cam.cy = n.y; cam.cz = n.z; }
    fitted = true; rebuild(true); if (!quiet) select(id); else { st.selected = id; dirty = true; }
    setTimeout(() => fit(m => dist.has(m.id), quiet ? 300 : 500), quiet ? 250 : 400);
    // the reheated layout keeps moving after that first fit and could carry the notes out of a small pane
    refitOnSettle = m => st.focusDist && st.focusDist.has(m.id);
    if (quiet) return;
    const bar = $(".vg-focusbar:not(.vg-pathbar)");
    bar.hidden = false;
    bar.innerHTML = `${icon("target", 14)}<span class="vg-fb-text">Focus · <b>${esc(n.name)}</b> <span class="vg-muted">${plural(dist.size - 1, "note")}</span></span>
      <label class="vg-fb-depth"><span class="vg-muted">Depth</span><input type="range" min="1" max="4" value="${st.focusDepth}" class="vg-range vg-fdepth" aria-label="Focus depth"><b>${st.focusDepth}</b></label>
      <button class="vg-btn vg-btn-sm vg-fexit">Exit <kbd>Esc</kbd></button>`;
    bar.querySelector(".vg-fdepth").oninput = e => enterFocus(id, +e.target.value);
    bar.querySelector(".vg-fexit").onclick = exitFocus;
    root.focus({ preventScroll: true });
  }
  function exitFocus() {
    st.focus = null; st.focusDist = null; st.quietFocus = false; $(".vg-focusbar:not(.vg-pathbar)").hidden = true;
    if (!neural()) {
      cam.cx = cam.cy = cam.cz = 0;
      if (layoutClean() && applyLayout()) { rebuild(false); alpha = 0.05; } else rebuild(true);   // back to the familiar map
    } else rebuild(false);
    setTimeout(() => fit(null, 500), 400);
  }



  // ---------------------------------------------------------------- first-run tour
  // one short sentence per step, each about the control it points at
  const TOUR = [
    { sel: ".vg-nextbtn", title: "Next step", text: "Opens Vault HQ at the next thing on your list." },
    { sel: ".vg-viewsel", title: "Views", text: "Every way of looking at the vault, grouped by what they show: the whole vault, tasks, notes to fix, topics. Some draw a picture, some open a report beside it." },
    { sel: ".vg-searchbtn", title: "Search", text: "Find any note, topic or saved view. Press / or Ctrl K." },
    { sel: ".vg-toolhist", title: "Previous, Undo and Redo", text: "Go back to the note of your last decision, reverse the last change, or do it again. The same history as in Vault HQ." },
    { sel: ".vg-toggle", title: "Insights", text: ((DATA.changes || {}).since || visit.before ? "What changed since you last looked, your" : "Your") + " topics and the gaps between them. Tap a count to see those notes." },
    { sel: ".vg-cv", ring: false, title: "Tap a note", text: "Its panel lists what could be fixed, each with a button that does it." },
  ];
  let tour = null, tourSeen = false;
  function startTour() { tour = runTour(root, TOUR, { find: s => $(s), clear: () => [$(".vg-today")], cls: { btn: "vg-btn", primary: "vg-btn-primary", ghost: "vg-btn-ghost" }, onEnd: () => { tour = null; } }); tourSeen = true; persistSoon(); tour.draw(); }   // seen once shown: leaving with the card open must not bring it back
  function endTour() { if (tour) tour.end(); }

  // ---------------------------------------------------------------- confirm dialog + discovery log
  // Every action that writes to the vault asks here first (an in-app dialog: works the same on phones).
  // Tab stays inside an open dialog: from the last control it goes to the first, and back
  function trapTab(box, e) {
    if (e.key !== "Tab") return;
    const f = [...box.querySelectorAll("button, input, select, textarea, [tabindex]")].filter(x => !x.disabled && x.tabIndex >= 0);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey ? document.activeElement === first || !box.contains(document.activeElement) : document.activeElement === last || !box.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  }
  function confirmBox(title, body, okLabel, input, o = {}) {   // o.only: one button (a sheet to read, nothing to cancel)
    return new Promise(resolve => {
      const box = document.createElement("div"); box.className = "vg-confirm";
      box.innerHTML = `<div class="vg-confirm-box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><b class="vg-confirm-title">${esc(title)}</b>
        <div class="vg-confirm-body">${body}</div>${input ? `<textarea class="vg-input vg-confirm-input" rows="3" placeholder="${esc(input)}"></textarea>` : ""}
        <div class="vg-confirm-acts">${o.only ? "" : `<button class="vg-btn vg-btn-ghost" data-c="no">Cancel</button>`}<button class="vg-btn vg-btn-primary" data-c="ok">${esc(okLabel || "Do it")}</button></div></div>`;
      root.appendChild(box);
      const done = v => { box.remove(); root.focus({ preventScroll: true }); resolve(v); };
      if (!o.only) box.querySelector('[data-c="no"]').onclick = () => done(false);
      box.querySelector('[data-c="ok"]').onclick = () => { const ta = box.querySelector("textarea"); if (ta && !ta.value.trim()) { ta.focus(); return; } done(ta ? ta.value.trim() : true); };
      box.onclick = e => { if (e.target === box) done(false); };
      box.onkeydown = e => { trapTab(box, e); if (e.key === "Escape") { e.stopPropagation(); done(false); } };
      (box.querySelector("textarea") || box.querySelector('[data-c="ok"]')).focus({ preventScroll: true });   // a long body opens at its top
    });
  }
  // formBox(title, rows, okLabel) -> the values by key, or null if cancelled. rows: [[field, ...], ...], each row side by
  // side; a field: { k, label, type: "text" | "select" | "color", options, value, required, hint }. Same dialog as confirmBox.
  function formBox(title, rows, okLabel) {
    return new Promise(resolve => {
      const ctl = f => f.type === "select" ? `<select class="vg-input" data-k="${f.k}">${f.options.map(o => { const [v, t] = [].concat(o); return `<option value="${esc(v)}"${v === f.value ? " selected" : ""}>${esc(t || v)}</option>`; }).join("")}</select>`
        : `<input class="vg-input" data-k="${f.k}" type="${f.type === "color" ? "color" : "text"}" value="${esc(f.value || "")}"${f.hint ? ` placeholder="${esc(f.hint)}"` : ""}${f.required ? " required" : ""}>`;
      const box = document.createElement("div"); box.className = "vg-confirm";
      box.innerHTML = `<div class="vg-confirm-box vg-form" role="dialog" aria-modal="true" aria-label="${esc(title)}"><b class="vg-confirm-title">${esc(title)}</b>
        ${rows.map(r => `<div class="vg-form-row">${r.map(f => `<label class="vg-form-f${f.type === "color" ? " is-colour" : ""}"><span>${esc(f.label)}</span>${ctl(f)}</label>`).join("")}</div>`).join("")}
        <div class="vg-form-err" hidden></div>
        <div class="vg-confirm-acts"><button class="vg-btn vg-btn-ghost" data-c="no">Cancel</button><button class="vg-btn vg-btn-primary" data-c="ok">${esc(okLabel || "Save")}</button></div></div>`;
      root.appendChild(box);
      const done = v => { box.remove(); root.focus({ preventScroll: true }); resolve(v); };
      box.querySelector('[data-c="no"]').onclick = () => done(null);
      box.querySelector('[data-c="ok"]').onclick = () => {
        const empty = [...box.querySelectorAll("[required]")].find(x => !x.value.trim()); if (empty) { empty.focus(); return; }
        done(Object.fromEntries([...box.querySelectorAll("[data-k]")].map(x => [x.dataset.k, x.value.trim()]))); };
      box.onclick = e => { if (e.target === box) done(null); };
      box.onkeydown = e => { trapTab(box, e); if (e.key === "Escape") { e.stopPropagation(); done(null); } if (e.key === "Enter" && e.target.tagName === "INPUT") box.querySelector('[data-c="ok"]').click(); };
      box.querySelector("input, select").focus();
    });
  }
  // New scene: a form over the scene words (VGRules.SCENE_PARTS / SCENE_WHEN), written as a scene note in the scenes
  // folder; the note opens with its block, which has the Open button
  async function newScene() {
    const P = VGRules.SCENE_PARTS, rules = Object.keys(VGRules.SCENE_WHEN).filter(w => w !== "else");
    const ruleRow = (i, when, as, motion, colour) => [
      { k: `w${i}`, label: i ? "And notes that are" : "Notes that are", type: "select", options: [["", "(none)"], ...rules], value: when },
      { k: `a${i}`, label: "look like", type: "select", options: P.as, value: as },
      { k: `m${i}`, label: "and move", type: "select", options: P.motion, value: motion },
      { k: `c${i}`, label: "colour", type: "color", value: colour }];
    const v = await formBox("New view", [
      [{ k: "name", label: "Name", required: true, hint: "Night market" }, { k: "blurb", label: "What it shows", hint: "Topics as stalls; busy ones glow" }],
      [{ k: "place", label: "Topics placed in a", type: "select", options: P.place, value: "grid" },
       { k: "angle", label: "Seen", type: "select", options: P.angle, value: "iso" },
       { k: "wall", label: "Walls show", type: "select", options: P.wall, value: "none" }],
      ruleRow(0, "stale", "walker", "drift", "#94a3b8"),
      ruleRow(1, "unlinked", "walker", "roam", "#f87171"),
      [{ k: "else", label: "Everything else looks like", type: "select", options: P.as, value: "block" }],
      [{ k: "verb", label: "Now and then", type: "select", options: [["", "(nothing happens)"], ...P.verb], value: "" },
       { k: "target", label: "aimed at the nearest", type: "select", options: rules, value: "stale" },
       { k: "every", label: "as often as the topic's", type: "select", options: P.every, value: "activity" }],
    ], "Create");
    if (!v) return;
    const o = { name: v.name, blurb: v.blurb, group: "topic", place: v.place, angle: v.angle, wall: v.wall,
      entity: [0, 1].filter(i => v[`w${i}`]).map(i => ({ when: v[`w${i}`], as: v[`a${i}`], motion: v[`m${i}`], colour: v[`c${i}`] })).concat([{ when: "else", as: v.else }]),
      events: v.verb ? [{ verb: v.verb, target: v.verb === "spar" ? null : v.target, every: v.every }] : [] };
    const { errors } = VGRules.sceneSpec({ ...o, entity: o.entity.map(r => r.when === "else" ? { else: r.as } : r), events: o.events.map(e => ({ every: e.every, do: e.verb + (e.target ? " nearest " + e.target : "") })) });
    if (errors.length) { toast(errors[0], "warn"); return; }
    const title = safeName(v.name) + " (scene)";
    const md = `---\ncreated: ${today()}\ntags:\n  - meta/knowledge-graph\n---\n# ${title}\n\n${v.blurb ? v.blurb + "\n\n" : ""}\`\`\`vault-graph-scene\n${VGRules.sceneYaml(o)}\n\`\`\`\n`;
    try { await opts.writeNote(`${FOLDERS.scenes}/${title}.md`, md, { mode: "create", open: true }); toast(`Created ${title}`, "ok"); }
    catch (e) { toast(e.message, "warn"); }
  }
  // an action changed something (here or in the sidebar): tick Today's three and save
  function actionDone() { updateToday(); persistSoon(); }

  // ---------------------------------------------------------------- legend + status + HUD + toasts
  // a glyph's colour is picked for the scene it names, not for the page behind the legend: each one is moved only as far as it takes to read there
  function inkLegend() {
    const lg = $(".vg-legend"); let bg = null;
    for (let e = lg; e && !bg; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor, m = c.match(/[0-9.]+/g); if (m && m.length >= 3 && (m[3] === undefined || +m[3] > 0.6)) bg = c; }
    bg = bg || css("--vg-bg") || "#ffffff";
    lg.querySelectorAll("b, span, i").forEach(e => { if (e.style.color && e.textContent.trim()) e.style.color = VGShared.inkOn(getComputedStyle(e).color, bg); });
    // a filled dot is a shape, not text: it needs 3:1
    lg.querySelectorAll("i[style*=background]").forEach(e => { e.style.background = VGShared.inkOn(getComputedStyle(e).backgroundColor, bg, 3); });
  }
  function renderLegend() {
    if (mapView()) {
      const item = (sw, t) => `<span class="vg-lg-item">${sw}${t}</span>`;
      $(".vg-legend").innerHTML = deepOf() ? "" : (SCENES[st.view].legend ? SCENES[st.view].legend(item) : "") + (SCENES[st.view].lib || isGame() ? "" : attentionLegend());
      inkLegend();
      return;
    }
    const sizeWord = { bc: "biggest = most connecting, joins other notes", recent: "biggest = named most in daily notes" }[st.sizeBy];
    const colour = neural() && st.vision === "thermal" ? `<span class="vg-lg-item"><span class="vg-lg-grad is-thermal"></span>activity · ${DATA.recent_days}d</span>`
      : st.colorBy === "cluster" ? `<span class="vg-lg-item"><span class="vg-lg-dots">${(neural() ? NEON : PALETTE).slice(0, 5).map(c => `<i style="background:${c}"></i>`).join("")}</span>colour = topic</span>`
      : `<span class="vg-lg-item"><span class="vg-lg-grad"></span>brighter = named more in daily notes, last 30 days</span>`;
    $(".vg-legend").innerHTML = `<span class="vg-lg-item"><span class="vg-lg-size"><i></i><i></i></span>${sizeWord}</span>${colour}` +
      `<span class="vg-lg-item"><i class="vg-lg-line"></i>line = link</span>` +
      (neural() ? `<span class="vg-lg-item" title="Pulses fire along links of notes edited or mentioned lately; lobes glow by the same activity">✦ pulse · activity in the last ${DATA.recent_days} days</span>` : "") +
      (st.gaps ? `<span class="vg-lg-item"><i class="vg-lg-line is-gap"></i>dashed = named together, not linked</span><span class="vg-lg-item"><i class="vg-lg-line is-sim"></i>dashed = similar wording, not linked</span>` : "") +
      (st.layers.mocs && mocs.length ? `<span class="vg-lg-item"><i class="vg-lg-hex"></i>hexagon = map</span>` : "") +
      (st.layers.people ? `<span class="vg-lg-item"><i class="vg-lg-diamond"></i>diamond = person</span>` : "") +
      (st.layers.wanted ? `<span class="vg-lg-item"><i class="vg-lg-ghost"></i>hollow = linked to, not written yet</span>` : "") + attentionLegend();
  }
  // the ring drawAttention puts on notes with a problem to fix, explained the same way in every view
  // one entry, so the legend stays on one line: a dot per reason present, the labels in its tooltip
  const attentionLegend = () => {
    if (!st.layers.attention || !attentionOf().size) return "";
    const tally = new Map(); for (const ks of attnWhy.values()) ks.forEach(k => tally.set(k, (tally.get(k) || 0) + 1));
    const looks = [...tally].sort((a, b) => b[1] - a[1]).map(([key, n]) => ({ key, n, ...VGActions.reasonLook(key) }));
    return `<span class="vg-lg-item vg-lg-attn-set"><span class="vg-lg-attn-head" role="button" tabindex="0" aria-expanded="${root.classList.contains("why-open")}" title="A number groups the flagged notes that sit close together on screen; zoom in or widen the pane to split it. A ring says why a note needs attention: ${looks.map(l => l.label).join(", ")}"><span class="vg-lg-dots">${looks.map(l => `<i class="vg-lg-attn" style="--ring:${l.color}"></i>`).join("")}</span>ring = needs attention · reasons</span><span class="vg-lg-attn-names">${looks.map(l => `<button type="button" class="vg-lg-attn-name" data-why="${esc(l.key)}" style="--ring:${l.color}" title="${esc(`Show the ${plural(l.n, "note")}`)}">${esc(l.label)} · ${l.n}</button>`).join("")}<span class="vg-lg-attn-note">A number groups the flagged notes that sit close together; zoom in or widen the pane to split it.</span></span></span>`;
  };
  // A scene's own counts (alchemy's reactions, the food web's levels) go in the status pill like every other view's,
  // instead of text painted on the canvas where the banner or legend can cover it
  let sceneStat = { view: null, text: "" };
  function setSceneStat(text) { if (sceneStat.view !== st.view || sceneStat.text !== text) { sceneStat = { view: st.view, text }; renderStatus(); } }
  // what's on screen, by kind: the sidebar's numbers count notes, and this says what else the total holds
  // how many notes are drawn, against all of them while some are hidden (unlinked, a hidden topic): the status line and the canvas label say it the same way
  function notesDrawn() { const n = VGRules.noteCounts(active).notes, all = VGRules.noteCounts(nodes).notes; return n < all ? `${n} of ${plural(all, "note")}` : plural(n, "note"); }
  // the unlinked notes the Show unlinked notes switch leaves out, said in the status line beside the count (the canvas label keeps the plain count)
  function hiddenUnlinked() { if (st.isolated) return ""; const k = VGRules.noteCounts(nodes.filter(x => x.isolated)).notes; return k ? ` (${k} unlinked hidden)` : ""; }
  function shownWords() {
    const c = VGRules.noteCounts(active), more = [c.maps ? plural(c.maps, "map") : "", c.people ? (c.people === 1 ? "1 person" : `${c.people} people`) : "", c.wanted ? `${c.wanted} to write` : ""].filter(Boolean);
    const drawn = notesDrawn() + (VGRules.noteCounts(active).notes < VGRules.noteCounts(nodes).notes ? hiddenUnlinked() : "");
    return more.length ? `${drawn} · ${more.join(" · ")}` : `${drawn} shown`;
  }
  function renderStatus() {
    const settling = alpha > 0.005 && !neural() && !isCosmos() && !mapView();
    settledShown = settling;
    const parts = [sceneStat.view === st.view && sceneStat.text ? sceneStat.text : shownWords()];
    if (st.highlightLabel) parts.push(st.highlightLabel);
    if (st.path) parts.push(`path · ${plural(st.path.ids.length - 1, "step")}`);
    if (st.multi) parts.push(`${st.multi.size} selected`);
    if (st.hiddenClusters.size) parts.push(`${plural(st.hiddenClusters.size, "topic")} hidden`);
    if (st.hidden.size) parts.push(`top ${st.hidden.size} hidden`);
    $(".vg-cv-name").textContent = `Graph of ${notesDrawn()} in ${plural(DATA.clusters.length, "topic")}.`;
    const html = `${settling ? '<span class="vg-spin" aria-hidden="true"></span>Laying out · ' : ""}${parts.map(esc).join(" · ")}${st.highlight ? ' <button class="vg-btn vg-status-clear" data-clear aria-label="Clear the highlighted notes">Clear</button>' : ""}`;
    if (html === statusWas) return;   // a screen reader announces this line, so it is written only when its words change
    $(".vg-status").innerHTML = statusWas = html;
    const clr = $(".vg-status [data-clear]"); if (clr) clr.onclick = () => dismissHighlight();
  }
  function renderHud() {
    if (!neural()) return;
    const n = st.selected && byId[st.selected];
    $(".vg-hud-title").innerHTML = `<b>VAULT // NEURAL MAP</b><span>${esc(DATA.vault || "").toUpperCase()} · ${esc(DATA.date)} · ${st.vision.toUpperCase()}</span>` +
      `<span>NOTES ${VGRules.noteCounts(active).notes} · LINKS ${visLinks.filter(l => l.kind === "link").length} · TOPICS ${DATA.clusters.length} · MAPS ${VGRules.noteCounts(active).maps}${(b => b ? " · BRIDGES " + b : "")(nodes.filter(n => n.bridge).length)}</span>` + (st.three && glOn() ? `<span>FLASHES ARE SIMULATED · BUSIER FOR RECENT NOTES</span>` : "");
    const p = n && P.get(n.id);
    $(".vg-hud-tele").innerHTML = n ? `<b>TARGET ▸ ${esc(n.name.toUpperCase())}</b>` +
      `<span>LOBE ${esc(clusterName(n.cluster).toUpperCase())}</span>` +
      `<span>RANK ${rankText(n.id).toUpperCase()} · LINKS ${nb[n.id].size} · MENTIONS ${n.mentions}</span>` +
      `<span>ACTIVITY ${"█".repeat(Math.min(10, Math.round(10 * (n.recent || 0) / maxRecent)))}${"░".repeat(10 - Math.min(10, Math.round(10 * (n.recent || 0) / maxRecent)))}</span>` +
      (p ? `<span>XYZ ${Math.round(n.x)} ${Math.round(n.y)} ${Math.round(n.z)}</span>` : "")
      : MOBILE ? `<span>NOTHING SELECTED · TAP A NOTE</span><span>DRAG TO ORBIT · PINCH TO ZOOM</span>` : `<span>NOTHING SELECTED · CLICK A NOTE</span><span>DRAG TO ORBIT · SCROLL TO ZOOM</span>`;
    $(".vg-hud-tele").classList.toggle("is-idle", !n);
  }
  // undo (optional): an Undo button on the toast, which then stays up longer
  // a message never covers a button: it sits above the lowest button row showing (a scene's controls, the Cosmos dock). A view just
  // opened draws its buttons after its message, so the place is worked out again while a message shows.
  let lifting = 0;
  function liftToasts() {
    const stack = $(".vg-toasts"); if (!stack || !stack.children.length) { clearInterval(lifting); lifting = 0; return; }
    const host = root.getBoundingClientRect(), rows = [...root.querySelectorAll(".vgv-controls, .vg-dock, .vg-legend")].map(r => r.getBoundingClientRect()).filter(r => r.height && r.top > host.top + host.height / 2);   // the key too, where it stands at the bottom
    stack.style.setProperty("--vg-toast-lift", (rows.length ? Math.max(...rows.map(r => host.bottom - r.top)) + 8 : 0) + "px");
  }
  function toast(msg, kind, undo) {
    if ((opts.compact || tour) && !kind) return;   // explanatory toasts are noise in a card or embed, and sit on the tour card; results and warnings still show
    const el = document.createElement("div");
    el.className = `vg-toast ${kind ? "is-" + kind : ""}`; el.textContent = msg;
    if (undo) {
      const b = document.createElement("button"); b.className = "vg-toast-undo"; b.textContent = "Undo";
      b.onclick = e => { e.stopPropagation(); el.remove(); undo(); };
      el.append(" ", b); el.classList.add("has-undo");
    }
    const stack = $(".vg-toasts"); [...stack.children].filter(t => t.textContent === el.textContent).forEach(t => t.remove());   // the same message twice is one
    while (stack.children.length >= 2) stack.firstChild.remove();   // at most two at once: a pile of them covers the graph
    stack.appendChild(el);
    liftToasts(); if (!lifting) lifting = setInterval(liftToasts, 200);
    // text is the background colour, which a see-through host (Hearth cards) makes invisible: pick black or white instead
    const tbg = getComputedStyle(el).color.match(/[\d.]+/g) || [], tfg = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
    if (tbg.length === 4 && +tbg[3] < 0.5) el.style.color = 0.299 * tfg[0] + 0.587 * tfg[1] + 0.114 * tfg[2] > 140 ? "#111" : "#fff";
    requestAnimationFrame(() => el.classList.add("is-in"));
    setTimeout(() => { el.classList.remove("is-in"); setTimeout(() => el.remove(), 250); }, undo ? UI.time.toastUndo : UI.time.toast);
  }
  function copy(text, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast(msg), () => toast("Couldn't copy", "warn"));
  }

