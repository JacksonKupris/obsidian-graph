  // Wikirace: today's route from one note to another, following links only. Fewest steps wins. A map (hub in the code) gets you there but costs
  // points, and a broken link is a trap: it goes nowhere and costs more. Everyone gets the same route today (VGRules.wikiraceRoute).
  // It only reads the vault: nothing here touches a note.
  ICON.wikirace = '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H14a3 3 0 0 1 3 3v0a3 3 0 0 1-3 3h-4a3 3 0 0 0-3 3v0a3 3 0 0 0 3 3h5.5"/>';
  const WR = { state: "title", route: null, day: "", at: null, path: [], hops: 0, hubs: 0, traps: 0, seconds: 0, startedAt: 0, trapped: "", scroll: 0, buttons: [], score: 0, newBest: false, near: null, wheelAt: 0 };
  const wrName = id => (byId[id] ? byId[id].name : nameOfGhost(id));
  const nameOfGhost = id => { const g = ghosts.find(x => x.id === id); return g ? g.name : String(id); };
  const wrHub = id => !!(byId[id] && (byId[id].moc || VGRules.isHub(id, byId[id].tags)));
  // the map of links as a player sees it: what's linked from here, hubs included, and any broken links in the note
  function wrNear() {
    if (WR.near) return WR.near;
    const near = new Map(), add = (a, b) => { if (!near.has(a)) near.set(a, new Set()); near.get(a).add(b); };
    links.filter(l => l.kind === "link").forEach(l => { const a = l.s.id, b = l.t.id; if (a !== b && !l.s.ghost && !l.t.ghost) { add(a, b); add(b, a); } });
    return (WR.near = near);
  }
  function wrRoute() {
    const avoid = new Set(nodes.filter(n => n.ghost || n.person || wrHub(n.id)).map(n => n.id));
    return VGRules.wikiraceRoute(links.filter(l => l.kind === "link").map(l => [l.s.id, l.t.id]), today(), { avoid });
  }
  function wrStart(route) {
    const r = route || wrRoute(); if (!r) return;
    Object.assign(WR, { route: r, day: r.day, at: r.from, path: [r.from], hops: 0, hubs: 0, traps: 0, seconds: 0, startedAt: performance.now(), trapped: "", scroll: 0, state: "play", score: 0, newBest: false });
  }
  // where you can go from here, broken links last so a list reads the same way each time
  function wrOptions() {
    const here = [...(wrNear().get(WR.at) || [])].map(id => ({ id, name: wrName(id), hub: wrHub(id), trap: false })).sort((a, b) => (a.name < b.name ? -1 : 1));
    const broken = ghosts.filter(g => (g.from || []).includes(WR.at)).map(g => ({ id: g.id, name: g.name, hub: false, trap: true })).sort((a, b) => (a.name < b.name ? -1 : 1));
    return [...here, ...broken];
  }
  function wrGo(option) {
    if (WR.state !== "play") return;
    if (option.trap) { WR.traps++; WR.trapped = `${option.name} doesn't exist: a broken link. −75`; return; }
    WR.trapped = ""; WR.hops++; if (option.hub) WR.hubs++;
    WR.at = option.id; WR.path.push(option.id); WR.scroll = 0;
    if (option.id === WR.route.to) wrWin();
  }
  function wrBack() { if (WR.state !== "play" || WR.path.length < 2) return; WR.path.pop(); WR.at = WR.path[WR.path.length - 1]; WR.hops++; WR.trapped = ""; WR.scroll = 0; }   // going back is a hop too
  function wrWin() {
    WR.seconds = (performance.now() - WR.startedAt) / 1000; WR.score = VGRules.wikiraceScore({ hops: WR.hops, par: WR.route.par, hubs: WR.hubs, traps: WR.traps, seconds: WR.seconds }); WR.state = "over";
    const was = cos.wikirace || {}, day = WR.day, yesterday = VGRules.localDay(new Date(VGShared.noon(day).getTime() - VGShared.DAY_MS));
    WR.newBest = WR.score > (was.day === day ? was.today || 0 : 0);
    const streak = was.day === day ? was.streak || 1 : was.day === yesterday ? (was.streak || 0) + 1 : 1;
    cos.wikirace = { day, today: Math.max(was.day === day ? was.today || 0 : 0, WR.score), best: Math.max(was.best || 0, WR.score), streak }; persistSoon();
  }
  // the route as dots on a line, one for each note on the shortest way
  function wrPicture(steps) {
    return (cx, cy, w, h) => { const span = Math.min(w * 0.8, 360), at = i => [cx - span / 2 + span * i / steps, cy + (i % steps ? (i % 2 ? -1 : 1) * h * 0.24 : 0)];
      ctx.strokeStyle = GAME.dim; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i <= steps; i++) ctx.lineTo(...at(i)); ctx.stroke();
      for (let i = 0; i <= steps; i++) { const end = i === 0 || i === steps; ctx.fillStyle = end ? GAME.warm : GAME.dim; ctx.beginPath(); ctx.arc(...at(i), end ? 12 : 7, 0, 7); ctx.fill(); } };
  }
  function wrDraw() {
    const { font } = mapFrame(); WR.buttons = [];
    if (WR.state !== "play") {
      const r = wrRoute(), was = cos.wikirace || {}, over = WR.state === "over", leave = ["Back to the graph", () => setView("2d")];
      gameScreen(WR.buttons, font, over
        ? { title: `${WR.score} points`, lines: [`${plural(WR.hops, "step")}. The shortest way without maps takes ${WR.route.par}.`, `Maps used ${WR.hubs} · Broken links ${WR.traps} · ${Math.floor(WR.seconds)} seconds`, `${was.streak || 1}-day streak${WR.newBest ? " · Today's best" : ""}`],
          choices: [...(r ? [["Race again", () => wrStart(), true]] : []), [...leave, !r], ...(opts.openNote ? [["Open the last note", () => opts.openNote(WR.route.to)]] : [])] }
        : !r ? { title: "Wikirace", lines: ["No route today. It takes two notes at least three links apart."], choices: [[...leave, true]] }
          : { title: "Wikirace", lines: [[wrName(r.from), { strong: true }], "to", [wrName(r.to), { strong: true }], `Get from the first note to the second by following links. The shortest way takes ${r.par} steps.`,
            "Maps (notes that list others) and broken links cost points.", was.day === today() ? `Today's best ${was.today}` : ""],
            choices: [["Start", () => wrStart(), true]], picture: wrPicture(r.par) });
      return;
    }
    ctx.fillStyle = GAME.back; ctx.fillRect(0, 0, W, H);
    const cx = W / 2, narrow = W < 520, col = Math.min(620, W - 32), left = cx - col / 2;
    // where you are, where you're going
    const top = 66; ctx.textAlign = "left";
    ctx.fillStyle = "#a79f97"; ctx.font = `12px ${font}`; ctx.fillText(`Step ${WR.hops} · shortest ${WR.route.par}`, left, top + 10);
    ctx.textAlign = "right"; ctx.fillStyle = "#f1b88a"; ctx.fillText(fitW(`To: ${wrName(WR.route.to)}`, ctx.font, col * 0.6), left + col, top + 10);
    ctx.textAlign = "left"; ctx.fillStyle = "#f4efe9"; ctx.font = `700 ${narrow ? 20 : 24}px ${font}`; ctx.fillText(fitW(wrName(WR.at), ctx.font, col), left, top + 40);
    ctx.font = `13px ${font}`; ctx.fillStyle = WR.trapped ? "#e0796f" : "#a79f97"; ctx.fillText(fitW(WR.trapped || "Links from here", ctx.font, col), left, top + 62);
    // the links, as rows big enough to tap; the wheel or a drag scrolls them
    const options = wrOptions(), rowH = 44, listTop = top + 74, footer = 60, visible = Math.max(1, Math.floor((H - listTop - footer) / rowH));
    WR.scroll = Math.max(0, Math.min(WR.scroll, Math.max(0, options.length - visible)));
    options.slice(WR.scroll, WR.scroll + visible).forEach((o, i) => { const y = listTop + i * rowH;
      ctx.fillStyle = "rgba(255,255,255,.05)"; ctx.beginPath(); ctx.roundRect(left, y, col, rowH - 4, 8); ctx.fill();
      ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.font = `14px ${font}`; ctx.fillStyle = "#efe9e2"; ctx.fillText(fitW(o.name, ctx.font, col - (o.hub ? 96 : 24)), left + 12, y + rowH / 2 - 1);
      if (o.hub) { ctx.textAlign = "right"; ctx.font = `12px ${font}`; ctx.fillStyle = "#e9a95e"; ctx.fillText("Map −50", left + col - 12, y + rowH / 2 - 1); } ctx.textBaseline = "alphabetic";
      WR.buttons.push([left, y, col, rowH - 4, () => wrGo(o)]); });
    if (!options.length) { ctx.textAlign = "left"; ctx.font = `14px ${font}`; ctx.fillStyle = "#c9c1b8"; ctx.fillText("No links from this note. Go back.", left, listTop + 20); }
    const by = H - footer + 8, more = options.length > visible;
    if (WR.path.length > 1) gameButton(WR.buttons, [left, by, 92, 44], "Back", wrBack, font);
    if (more) { ctx.textAlign = "center"; ctx.font = `12px ${font}`; ctx.fillStyle = "#a79f97"; ctx.fillText(`${WR.scroll + 1}–${Math.min(options.length, WR.scroll + visible)} of ${options.length}`, cx, by + 26);
      gameButton(WR.buttons, [left + col - 96, by, 44, 44], "↑", () => { WR.scroll = Math.max(0, WR.scroll - visible); }, font); gameButton(WR.buttons, [left + col - 44, by, 44, 44], "↓", () => { WR.scroll += visible; }, font); }
  }
  scene("wikirace", {
    name: "Wikirace", icon: "wikirace", fps: 30, game: true,
    menu: "play", hint: "Get from one note to another by following links only, with a new route every day",
    toast: "",
    legend: item => item("<b>1-9</b>", "follow a link") + item("<b>Backspace</b>", "step back") + item("<b style='color:#e0796f'>red</b>", "= a broken link, a note not written yet: −75"),
    layout() { const pos = new Map(), span = 800; WR.near = null; nodes.forEach(n => { const [u, v] = scatter("wr:" + n.id); pos.set(n.id, [u * span, v * span]); }); if (WR.state === "over") WR.state = "title"; return { pos, bounds: [[0, 0], [span, 0], [span, span], [0, span]] }; },
    fit: n => !n.ghost,
    keys: { test: k => (WR.state === "play" ? k === "backspace" || k === "pageup" || k === "pagedown" || /^[1-9]$/.test(k) : k === "enter" || k === " ") },
    key(k, down) { if (!down) return;
      if (WR.state !== "play") { if ((k === "enter" || k === " ") && wrRoute()) wrStart(); return; }
      if (k === "backspace") wrBack(); else if (k === "pagedown") WR.scroll += 5; else if (k === "pageup") WR.scroll = Math.max(0, WR.scroll - 5);
      else if (/^[1-9]$/.test(k)) { const o = wrOptions().slice(WR.scroll)[+k - 1]; if (o) wrGo(o); } },
    pointer(phase, e, x, y) {
      if (phase !== "down") return WR.state === "play";
      const b = pressed(WR.buttons, x, y); if (b) b[4]();
      return true;
    },
    wheel(e) { if (WR.state === "play") WR.scroll = Math.max(0, WR.scroll + (e && e.deltaY < 0 ? -1 : 1)); },
    escape() { if (WR.state === "play") { WR.state = "title"; return true; } return false; },
    state: WR,   // for tests/test_play.js
    api: { start: wrStart, route: wrRoute, options: wrOptions, go: wrGo, back: wrBack, near: wrNear, hub: wrHub },
    draw: wrDraw,
  });
