  // Views from the graphs in views/ (built into this file by build.js): a scene here is one library view
  // under its own key. The host they all use (libDraw, libToday, libApi) is src/graph/view/18-library.js.
  // A Guide scan's result as the library's scan input: the guide, where it looked, each note it read with its hit count, and
  // which notes were in scope (the plugin's own scope rule), or null before a scan.
  function scanForViews(R) {
    if (!R) return null;
    const inScope = n => !special(n) && !n.ghost && VGShared.scopeHas(R.scope, n.id, n.tags);
    return { guide: R.guide.seq, where: guideScoped(R.scope) ? guideScopeText(R.scope) : "", notes: R.notes.map(n => ({ path: n.path, hits: n.hits.length })), ids: nodes.filter(inScope).map(n => n.id) };
  }

  // Cas9: Find and replace (the Guide scan) as the molecule it is named after. A scan made while the view is open reaches it at once.
  ICON.cas9 = '<path d="M2 14c3-5 5 3 8-1M14 11c3-4 5 4 8-1"/><path d="M8 7c3-3 8-2 9 2s-1 9-5 9-7-3-6-7"/>';
  scene("cas9", {
    name: "Cas9", icon: "cas9", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => {
      libDraw("cas9", "cas9", () => { LIBV.scanned = guideNow.result; return { scan: scanForViews(guideNow.result) }; });
      if (guideNow.result !== LIBV.scanned) { LIBV.scanned = guideNow.result; LIBV.handle.update({ scan: scanForViews(guideNow.result) }); }
    },
    fit: n => { const R = guideNow.result; return !!R && !special(n) && R.notes.some(m => m.path === n.id && m.hits.length > 0); },
    today: libToday, api: { ...libApi(), scanForViews },
  });

  // Genome fold: the journals as one strand folded in space. The fold is worked out here, once per set of data, and the
  // library draws it: folded up in 3D, a grid of days laid flat.
  ICON.genome = '<path d="M7 3c0 6 10 6 10 9s-10 3-10 9M17 3c0 6-10 6-10 9s10 3 10 9M9.5 7.5h5M9.5 16.5h5"/>';
  scene("genome", {
    name: "Genome fold", icon: "genome", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [], fold: VGScience.foldForViews(VGScience.genomeFold((DATA.strand || { rows: [] }).rows)) }),
    draw: () => libDraw("genome", "genome", () => ({ fold: mapCache.genome.fold })),
    fit: n => { const s = DATA.strand; return !!s && s.rows.some(row => row.some(j => s.ids[j] === n.id)); },
    today: libToday, api: libApi(),
  });

  // Heat clock: when each topic comes up in the dailies, and how long its open tasks have waited (Radar, merged in: its saved
  // links and settings open this, VaultGraphViews.RETIRED). It opens flat; 3D lifts the cells.
  scene("clock", {
    name: "Heat clock", icon: "clock", menu: "see", space: true, flatFirst: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("clock", "clock", () => ({})),
    fit: n => !special(n) && n.tasks > 0,
    today: libToday, api: libApi(),
  });

  // City: the library's town, by day or as a neon city at night (st.cityNight and st.cityPlan, kept with the view; its own buttons ask for the
  // other look or the next town plan). The old Cyberpunk view is this one at night (VaultGraphViews.RETIRED).
  scene("city", {
    name: "City", icon: "city", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("city", "city", () => ({ night: st.cityNight, plan: st.cityPlan })),
    today: libToday, api: libApi(),
  });

  // Courtyard: the vault as a pixel yard, one building per system (the library's courtyard/). Its model is made here, once
  // per set of data, from the plugin's own rulebook and note actions (vaultGraphHost), so the stale rule, the problems and
  // their fixes are the same ones the graph and HQ use. The picture is flat: no 3D switch.
  ICON.courtyard = '<path d="M3 21V9l5-3v15M8 21V4h8v17M16 21V9l5 3v9M2 21h20M10.5 8h3M10.5 11h3M10.5 14h3M5 12h1M18 14h1"/>';
  const courtyardView = VaultGraphViews.FLAT_VIEWS.find(v => v.id === "courtyard");
  scene("courtyard", {
    name: courtyardView.name, short: "Courtyard", icon: "courtyard", menu: "see", lib: true, flat: true,
    layout: () => ({ pos: new Map(), bounds: [], model: VaultGraphViews.courtyardModel({ data: DATA, rules: VGRules.RULES, host: VaultGraphViews.vaultGraphHost({ VGRules, VGActions, data: DATA, review }) }) }),
    draw: () => libDraw("courtyard", "courtyard", () => ({ model: mapCache.courtyard.model, selected: st.selected || null })),
    today: libToday, api: libApi(),
  });

  // Atom, Station and Reactor: the library's models to turn in the hand. None has a copy in the plugin, so each is a view in the menu.
  scene("atom", {
    name: "Atom", icon: "atom", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("atom", "atom", () => ({})),
    today: libToday, api: libApi(),
  });
  scene("station", {
    name: "Station", icon: "ring", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("station", "station", () => ({})),
    today: libToday, api: libApi(),
  });
  scene("reactor", {
    name: "Reactor", icon: "pulse", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("reactor", "reactor", () => ({})),
    today: libToday, api: libApi(),
  });

  // Black hole: the notes as lights in the disc round a black hole, the newest nearest it.
  scene("blackhole", {
    name: "Black hole", icon: "circle-dot", menu: "see", space: true, lib: true, field: "Physics",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("blackhole", "blackhole", () => ({})),
    today: libToday, api: libApi(),
  });

  // Light cones: a view that lives only in the library, so it is in the menu under its own name.
  scene("cones", {
    name: "Before and after a note", short: "Before & after", icon: "ripple", menu: "see", space: true, lib: true, field: "Physics",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("cones", "cones", () => ({})),
    today: libToday, api: libApi(),
  });

  // Load paths: the vault as a truss; also only in the library.
  scene("loadpaths", {
    name: "Load paths", icon: "truss", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("loadpaths", "loadpaths", () => ({})),
    today: libToday, api: libApi(),
  });

  // Slime mould: the written links as tubes a mould thickens or thins; also only in the library.
  scene("slime", {
    name: "Slime mould", icon: "mould", menu: "see", space: true, lib: true,
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("slime", "slime", () => ({ declined: declinedList() })),
    today: libToday, api: { ...libApi(), declined: () => [...declinedLinks] },
  });

  // Normal modes: the vault as a drum skin that rings; also only in the library.
  scene("modes", {
    name: "Natural splits", icon: "waves", menu: "see", space: true, lib: true, field: "Physics",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("modes", "modes", () => ({})),
    today: libToday, api: libApi(),
  });

  // Cosmos 3D: the library's sky, beside the plugin's own Cosmos so the two can be compared. Both show one sky, cos.bodies:
  // the library is handed a copy with what only the plugin knows (what a black hole's filter matches, what a body is
  // called), and what it asks for is written back to cos.bodies. The old view's own orbit fields are never overwritten;
  // the library's orbit is kept beside them.
  const sky3dRemoved = new Map();   // bodies removed here, whole, so Undo puts back everything the old view knows
  const sky3dTarget = b => (b.type === "blackhole" ? true : b.type === "binary" ? Array.isArray(b.target) && b.target.length === 2 : !!b.target);   // a body not set up yet holds nothing
  function sky3dInputs() {
    const bodies = cos.bodies.filter(sky3dTarget).map(b => {
      const out = { id: b.id, type: b.type, target: structuredClone(b.target) };
      const own = b.name || (b.type === "blackhole" ? b.target && b.target !== "stale" : b.type === "star" && !byId[b.target]);
      if (own) out.name = bodyName(b);
      if (b.mass) out.mass = b.mass;
      if (b.orbit) out.orbit = structuredClone(b.orbit);
      if (b.type === "blackhole") { const test = bhTest(b.target); out.matches = nodes.filter(n => !special(n) && !n.ghost && !n.moc && test(n)).map(n => n.id); }
      return out;
    });
    // proposals: the same ones the old view's Populate lists (seedProposal), so both views offer the same bodies
    const ctx = actionCtx(), first = todayItems().find(i => VGActions.todayWhen(i, ctx)), fresh = visit.before ? VGRules.sinceVisit(DATA.nodes, visit.before) : { made: [], edited: [] };
    return { bodies, kept: [...(cos.kept || []), ...(cos.gone || [])], declined: declinedList(), proposals: seedProposal(),
      first: first ? { key: first.key, title: first.title, why: first.why, label: VGActions.todayLabel(first) } : null,
      since: visit.before ? { day: visit.before, ids: [...fresh.made, ...fresh.edited].map(n => n.id) } : null };
  }
  const sky3dMark = () => JSON.stringify([cos.bodies.map(b => [b.id, b.type, b.target, b.name, b.mass, b.orbit]), cos.kept, cos.gone]);
  // a body added in the library also gets a place in the old view: a circular orbit outside what is there
  function sky3dPlace(b) {
    const r = Math.max(250, ...cos.bodies.map(x => Math.hypot(x.x || 0, x.y || 0))) + 90, a = cos.bodies.length * 2.4;
    b.x = Math.cos(a) * r; b.y = Math.sin(a) * r; cos.bodies.push(b); circularHere(b, null);
  }
  const sky3dChanged = () => { LIBV.sky = sky3dMark(); persistSoon(); updateTodaySoon(); };
  Object.assign(LIB_ACTIONS, {
    // Cosmos's first job's button: the same action Today and HQ run, then the sky is told the next job
    "first-job": async d => { const item = d && todayItems().find(i => i.key === d.key); if (!item) return; await VGActions.runToday(item, actionCtx(), null); if (LIBV.handle) LIBV.handle.update({ first: sky3dInputs().first }); },
    "move-body": d => { const b = d && bodyById(d.id); if (!b) return; if (d.orbit) b.orbit = structuredClone(d.orbit); else delete b.orbit; sky3dChanged(); },
    "remove-body": d => { const b = d && bodyById(d.id); if (!b) return; sky3dRemoved.set(b.id, b); cos.bodies = cos.bodies.filter(x => x !== b); sky3dChanged(); },
    "add-body": d => {
      const body = d && d.body; if (!body || bodyById(body.id)) return;
      const was = sky3dRemoved.get(body.id);
      if (was) { sky3dRemoved.delete(body.id); cos.bodies.push(was); } else sky3dPlace({ id: body.id, type: body.type, target: structuredClone(body.target), name: "" });
      sky3dChanged();
    },
  });
  scene("cosmos3d", {
    name: "Cosmos 3D", icon: "galaxy", menu: "see", space: true, lib: "cosmos",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => {
      if (LIBV.key !== "cosmos3d" && !cos.bodies.length) { seedCosmos(); persistSoon(); }   // the same first sky as Cosmos
      libDraw("cosmos3d", "cosmos", () => { LIBV.sky = sky3dMark(); return sky3dInputs(); });
      if (sky3dMark() !== LIBV.sky) { LIBV.sky = sky3dMark(); LIBV.handle.update(sky3dInputs()); }   // a sky from another device or a saved view
    },
    today: libToday, api: { ...libApi(), inputs: sky3dInputs },
  });
