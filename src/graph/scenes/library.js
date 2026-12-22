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
    hint: "Find and replace drawn as the gene-editing molecule it is named after: every base pair on the DNA strand is a note, and the matches are cut sites",
    toast: "Cas9 — the white protein holds the orange guide RNA against the blue DNA. Every base pair is a note; gold ones are where the guide matches. Drag to turn it",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => {
      libDraw("cas9", "cas9", () => { LIBV.scanned = guideNow.result; return { scan: scanForViews(guideNow.result) }; });
      if (guideNow.result !== LIBV.scanned) { LIBV.scanned = guideNow.result; LIBV.handle.update({ scan: scanForViews(guideNow.result) }); }
    },
    fit: n => { const R = guideNow.result; return !!R && !special(n) && R.notes.some(m => m.path === n.id && m.hits.length > 0); },
    legend: item => [["#edede6", "Cas9 protein"], ["#f05726", "guide RNA"], ["#61a3f7", "DNA: a base pair is a note"], ["#ffc933", "the guide matches"], ["#c79ef5", "look-alike"]].map(([c, text]) => item(`<b style="color:${c}">●</b>`, text)).join(""),
    today: libToday, api: { ...libApi(), scanForViews },
  });

  // Genome fold: the journals as one strand folded in space. The fold is worked out here, once per set of data, and the
  // library draws it: folded up in 3D, a grid of days laid flat.
  ICON.genome = '<path d="M7 3c0 6 10 6 10 9s-10 3-10 9M17 3c0 6-10 6-10 9s10 3 10 9M9.5 7.5h5M9.5 16.5h5"/>';
  scene("genome", {
    name: "Genome fold", icon: "genome", menu: "see", space: true, lib: true, hint: "A year of journals as one strand, folded so days that name the same notes touch",
    toast: "Genome fold — each bead is a day of your journal, in order along the strand. A knot of one colour is a stretch of days; a gold loop joins two days far apart that name the same notes. Press a day to open its journal.",
    layout: () => ({ pos: new Map(), bounds: [], fold: VGScience.foldForViews(VGScience.genomeFold((DATA.strand || { rows: [] }).rows)) }),
    draw: () => libDraw("genome", "genome", () => ({ fold: mapCache.genome.fold })),
    fit: n => { const s = DATA.strand; return !!s && s.rows.some(row => row.some(j => s.ids[j] === n.id)); },
    legend: item => item(`<i class="vg-dot" style="background:${colorOf(0)}"></i>`, "a day; one colour a stretch") + item(`<i class="vg-lg-line" style="border-color:#facc15;opacity:1"></i>`, "loop: far-apart days, same notes") + item("●", "a note, at the days that name it"),
    today: libToday, api: libApi(),
  });

  // Heat clock: when each topic comes up in the dailies, and how long its open tasks have waited (Radar, merged in: its saved
  // links and settings open this, VaultGraphViews.RETIRED). It opens flat; 3D lifts the cells.
  scene("clock", {
    name: "Heat clock", icon: "clock", menu: "see", space: true, flatFirst: true, lib: true, hint: "When you work on what, and how long open tasks have waited",
    toast: "Heat clock — each ring is a topic. Week and Year show when it comes up in your daily notes; Waiting counts the notes whose oldest open task has waited that long, red past 90 days. Triage goes through them one by one.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("clock", "clock", () => ({})),
    fit: n => !special(n) && n.tasks > 0,
    legend: item => item("◔", "ring = topic") + item("<i class='vg-lg-win'></i>", "week and year: hotter = more mentions") + item("<b style='color:#f87171'>●</b>", "waiting 90+ days"),
    today: libToday, api: libApi(),
  });

  // City: the library's town, by day or as a neon city at night (st.cityNight and st.cityPlan, kept with the view; its own buttons ask for the
  // other look or the next town plan). The old Cyberpunk view is this one at night (VaultGraphViews.RETIRED).
  scene("city", {
    name: "City", icon: "city", menu: "see", space: true, lib: true, hint: "Notes as buildings, by day or night: tall = relied on, lit = recent",
    toast: "City — topics are districts and notes are buildings. Tall is relied on, lit windows are recent, a grey or dark building is stale, a crane is a note written this week and the hall with a flag is the topic's map.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("city", "city", () => ({ night: st.cityNight, plan: st.cityPlan })),
    legend: item => item(`<i class="vg-dot" style="background:${st.cityNight ? "#22d3ee" : "#ffd977"}"></i>`, "lit = recent") + item(`<i class="vg-dot" style="background:${st.cityNight ? "#6b7280" : "#8a8d96"}"></i>`, st.cityNight ? "dark = stale" : "grey = stale") + item(`<i class="vg-dot" style="background:${st.cityNight ? "#fb7185" : "#ef4444"}"></i>`, "open task"),
    today: libToday, api: libApi(),
  });

  // Courtyard: the vault as a pixel yard, one building per system (the library's courtyard/). Its model is made here, once
  // per set of data, from the plugin's own rulebook and note actions (vaultGraphHost), so the stale rule, the problems and
  // their fixes are the same ones the graph and HQ use. The picture is flat: no 3D switch.
  ICON.courtyard = '<path d="M3 21V9l5-3v15M8 21V4h8v17M16 21V9l5 3v9M2 21h20M10.5 8h3M10.5 11h3M10.5 14h3M5 12h1M18 14h1"/>';
  const courtyardView = VaultGraphViews.FLAT_VIEWS.find(v => v.id === "courtyard");
  scene("courtyard", {
    name: courtyardView.name, short: "Courtyard", icon: "courtyard", menu: "see", lib: true, flat: true, hint: courtyardView.hint,
    toast: "Your vault as a courtyard — a building for each system, a window for each note. Lit windows were edited this month; a number on a window counts the notes behind it. Litter is a note with a problem: press it, or a window, to open the note.",
    layout: () => ({ pos: new Map(), bounds: [], model: VaultGraphViews.courtyardModel({ data: DATA, rules: VGRules.RULES, host: VaultGraphViews.vaultGraphHost({ VGRules, VGActions, data: DATA, review }) }) }),
    draw: () => libDraw("courtyard", "courtyard", () => ({ model: mapCache.courtyard.model, selected: st.selected || null })),
    legend: item => item(`<i class="vg-dot" style="background:#ffd067;border-radius:1px"></i>`, "lit window = edited in the last 30 days") + item(`<i class="vg-dot" style="background:#3e3b56;border-radius:1px"></i>`, "dark = older") + item("▪", "litter = a note with a problem"),
    today: libToday, api: libApi(),
  });

  // Atom, Station and Reactor: the library's models to turn in the hand. None has a copy in the plugin, so each is a view in the menu.
  scene("atom", {
    name: "Atom", icon: "atom", menu: "see", space: true, lib: true, hint: "One note as an atom: its links the nucleus, the notes one, two and three links away its shells",
    toast: "Atom — the picked note is the nucleus: a red ball for each note that links to it, a blue ball for each note it links to. Each shell holds the notes that many links away. Pick an electron to make it the nucleus.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("atom", "atom", () => ({})),
    legend: item => item(`<i class="vg-dot" style="background:#ef4444"></i>`, "a note that links to it") + item(`<i class="vg-dot" style="background:#60a5fa"></i>`, "a note it links to") + item("●", "electron = a note, shell = links away"),
    today: libToday, api: libApi(),
  });
  scene("station", {
    name: "Station", icon: "ring", menu: "see", space: true, lib: true, hint: "One topic as a ring station: notes its map links are docked, the rest ride the second ring or drift outside",
    toast: "Station — one topic as a space station. The hub is the topic's map; notes it links are docked on the front ring, notes that link only with the topic ride the second ring, and notes that link with nothing here drift outside.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("station", "station", () => ({})),
    legend: item => item(`<i class="vg-dot" style="background:#fbbf24"></i>`, "edited lately") + item(`<i class="vg-dot" style="background:#8a8d96"></i>`, "stale") + item(`<i class="vg-lg-line" style="opacity:1"></i>`, "spoke or strut = a link"),
    today: libToday, api: libApi(),
  });
  scene("reactor", {
    name: "Reactor", icon: "pulse", menu: "see", space: true, lib: true, hint: "The last 30 days as a reactor: edited notes are fuel, stale notes others link to are control rods",
    toast: "Reactor — the last 30 days. Each fuel rod is a note edited lately, coloured by topic; each control rod is a stale note that others link to. Pick a loop to filter by topic.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("reactor", "reactor", () => ({})),
    legend: item => item(`<i class="vg-dot" style="background:#f59e0b"></i>`, "fuel = edited in the last 30 days") + item(`<i class="vg-dot" style="background:#8a8d96"></i>`, "control rod = stale, and others link to it"),
    today: libToday, api: libApi(),
  });

  // Light cones: a view that lives only in the library, so it is in the menu under its own name.
  scene("cones", {
    name: "Before and after a note", short: "Before & after", icon: "ripple", menu: "see", space: true, lib: true, field: "Physics", hint: "Notes stacked by the date they were written: below a note, the older notes it links to; above it, the later notes that could have used it",
    toast: "Before and after a note — time runs upward and every note sits at the day it was written. Pick a note: blue below it is what it rested on, amber above it is what it could have touched.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("cones", "cones", () => ({})),
    legend: item => item(`<i class="vg-lg-line" style="border-color:#60a5fa;opacity:1"></i>`, "its past: notes it rested on") + item(`<i class="vg-lg-line" style="border-color:#f59e0b;opacity:1"></i>`, "its future: notes it could have touched"),
    today: libToday, api: libApi(),
  });

  // Load paths: the vault as a truss; also only in the library.
  scene("loadpaths", {
    name: "Load paths", icon: "truss", menu: "see", space: true, lib: true, hint: "Which links carry the vault, and which note sags first",
    toast: "Load paths — notes are joints, links are bars, open tasks are weight and the most important notes are the ground. Thick bars carry the most: blue is pulled, red is pushed. Pick a bar or a note.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("loadpaths", "loadpaths", () => ({})),
    legend: item => item(`<i class="vg-lg-line" style="border-color:#60a5fa;opacity:1"></i>`, "pulled (tension)") + item(`<i class="vg-lg-line" style="border-color:#f87171;opacity:1"></i>`, "pushed (compression)"),
    today: libToday, api: libApi(),
  });

  // Slime mould: the written links as tubes a mould thickens or thins; also only in the library.
  scene("slime", {
    name: "Slime mould", icon: "mould", menu: "see", space: true, lib: true, hint: "Which written links carry the vault, and which fade away",
    toast: "Slime mould — tubes between notes grow thick where flow between the hubs is high and thin where it is not. Press Play to watch it grow from tubes of equal width; what stays thick is the backbone of the written links.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("slime", "slime", () => ({ declined: declinedList() })),
    legend: item => item(`<i class="vg-lg-line" style="border-color:#f59e0b;opacity:1"></i>`, "carries flow") + item(`<i class="vg-lg-line" style="opacity:.5"></i>`, "fades"),
    today: libToday, api: { ...libApi(), declined: () => [...declinedLinks] },
  });

  // Normal modes: the vault as a drum skin that rings; also only in the library.
  scene("modes", {
    name: "Natural splits", icon: "waves", menu: "see", space: true, lib: true, field: "Physics", hint: "Where the vault divides most cleanly into halves, found by treating links as springs and shaking the notes the way a drum skin moves",
    toast: "Natural splits — notes are masses on a sheet and links are springs, so the sheet rings in the shapes the links allow. Amber swings up, blue swings down, the dark line between is still. Mode 1 is the cleanest cut of the vault into two halves; step to faster modes with the arrows.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => libDraw("modes", "modes", () => ({})),
    legend: item => item(`<i class="vg-lg-line" style="border-color:#f59e0b;opacity:1"></i>`, "swings up") + item(`<i class="vg-lg-line" style="border-color:#38bdf8;opacity:1"></i>`, "swings down"),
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
    return { bodies, kept: [...(cos.kept || []), ...(cos.gone || [])], declined: declinedList(), proposals: seedProposal() };
  }
  const sky3dMark = () => JSON.stringify([cos.bodies.map(b => [b.id, b.type, b.target, b.name, b.mass, b.orbit]), cos.kept, cos.gone]);
  // a body added in the library also gets a place in the old view: a circular orbit outside what is there
  function sky3dPlace(b) {
    const r = Math.max(250, ...cos.bodies.map(x => Math.hypot(x.x || 0, x.y || 0))) + 90, a = cos.bodies.length * 2.4;
    b.x = Math.cos(a) * r; b.y = Math.sin(a) * r; cos.bodies.push(b); circularHere(b, null);
  }
  const sky3dChanged = () => { LIBV.sky = sky3dMark(); persistSoon(); updateTodaySoon(); };
  Object.assign(LIB_ACTIONS, {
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
    name: "Cosmos 3D", icon: "galaxy", menu: "see", space: true, lib: "cosmos", hint: "Your Cosmos sky in full 3D: the same bodies, to compare with Cosmos",
    toast: "Cosmos 3D — the bodies of your Cosmos sky. A star is a map and the notes it leads to circle it; a black hole takes the notes its filter finds. Drag a body to move it; add and remove change both views.",
    layout: () => ({ pos: new Map(), bounds: [] }),
    draw: () => {
      if (LIBV.key !== "cosmos3d" && !cos.bodies.length) { seedCosmos(); persistSoon(); }   // the same first sky as Cosmos
      libDraw("cosmos3d", "cosmos", () => { LIBV.sky = sky3dMark(); return sky3dInputs(); });
      if (sky3dMark() !== LIBV.sky) { LIBV.sky = sky3dMark(); LIBV.handle.update(sky3dInputs()); }   // a sky from another device or a saved view
    },
    legend: item => item("☀", "star = a map") + item("●", "black hole = what its filter finds") + item(`<i class="vg-dot" style="background:${colorOf(0)}"></i>`, "a note; colour = topic"),
    today: libToday, api: { ...libApi(), inputs: sky3dInputs },
  });
