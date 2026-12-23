#!/usr/bin/env node
// The courtyard model (views/src/courtyard/model.js): known answers on a small hand-made vault, property checks on random
// made-up vaults (1-20 systems, unknown kinds, no people, huge counts), a made-up system added to a copy of the rules file,
// and the vault under test (the sample, or --vault) through the real VGRules and VGActions.
//   node tests/test_courtyard_model.js [--vault [dir]]
const assert = require("assert"), fs = require("fs"), path = require("path"), env = require("./env"), build = require("../build");

// the plugin's rulebook and note actions with these rules: the same code the plugin runs
const load = rules => new Function(`${build.rulesSource(rules)}\n${fs.readFileSync(path.join(build.ROOT, "src", "core", "actions.js"), "utf8")}; return { VGRules, VGActions };`)();

// a seeded random source, so a failing case can be run again
const rng = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

(async () => {
  const M = await import("../views/src/courtyard/model.js"), { vaultGraphHost } = await import("../views/src/courtyard/host.js");
  const { courtyardModel } = M;

  // every rule the scene relies on, for any model
  function invariants(m, data, rules, label) {
    const at = s => `${label}: ${s}`;
    const systems = Object.keys(rules.systems || {}).filter(k => !k.startsWith("_"));
    for (const s of systems) assert.strictEqual(m.buildings.filter(b => b.system && b.name === s).length, 1, at(`system ${s} has exactly one building`));
    // every note is exactly one window, front door or notice-board paper
    const seen = new Map(), put = id => seen.set(id, (seen.get(id) || 0) + 1);
    // (a door may be a navigation map, which the data keeps out of its notes)
    const ids = new Set(data.nodes.map(n => n.id));
    m.buildings.forEach(b => { b.windows.forEach(w => put(w.id)); if (b.door && ids.has(b.door.id)) put(b.door.id); });
    m.buildings.forEach(b => { if (b.door && !ids.has(b.door.id)) assert.ok((data.mocs || []).some(x => x.id === b.door.id), at(`${b.name}'s door ${b.door.id} is a note or a map`)); });
    m.board.forEach(p => put(p.id));
    const notes = data.nodes.filter(n => !n.ghost && !n.person);
    for (const n of notes) assert.strictEqual(seen.get(n.id), 1, at(`${n.id} is in the courtyard once (found ${seen.get(n.id) || 0})`));
    assert.strictEqual(seen.size, notes.length, at("nothing but notes has a window"));
    for (const l of m.litter) assert.ok(l.fix || m.missing.includes(`litter:${l.key}`) || m.missing.includes(`fix:${l.key}`), at(`litter ${l.id} has a fix or is listed in missing`));
    for (const l of m.litter) if (!M.LITTER[l.key]) assert.ok(m.missing.includes(`litter:${l.key}`) && l.sprite === M.LITTER_DEFAULT, at(`unknown problem ${l.key} is generic litter and listed`));
    for (const b of m.buildings) {
      assert.ok(b.care >= 0 && b.care <= 1 && Number.isFinite(b.care), at(`${b.name} care ${b.care} is between 0 and 1`));
      assert.ok(b.careStep >= 0 && b.careStep < M.CARE_STEPS, at(`${b.name} care step ${b.careStep}`));
      assert.ok(b.floors >= 1 && b.floors <= M.MAX_FLOORS && b.floors <= b.width + M.TALLER, at(`${b.name} floors ${b.floors}, ${b.width} bays: not a tower`));
      assert.ok(b.width >= M.MIN_WIDTH && b.width <= M.MAX_WIDTH, at(`${b.name} width ${b.width}`));
      assert.ok(b.windows.every(w => w.floor >= 0 && w.floor < b.floors && w.bay >= 0 && w.bay < b.width), at(`${b.name} windows sit on its floors and bays`));
      // every bay of a floor that has windows is used: notes are shared out, not piled into a few bays
      for (let f = 0; f < b.floors; f++) { const on = b.windows.filter(w => w.floor === f); if (on.length >= b.width) assert.strictEqual(new Set(on.map(w => w.bay)).size, b.width, at(`${b.name} floor ${f} uses every bay`)); }
      assert.ok(/^#[0-9a-f]{6}$/.test(b.look.accent), at(`${b.name} accent ${b.look.accent}`));
      assert.ok(M.partsOf(b.look).length >= 2, at(`${b.name} has a ground floor and a roof at least`));
    }
    assert.ok(m.care >= 0 && m.care <= 1, at(`overall care ${m.care}`));
    // the layout: each yard holds at most YARD_MAX, every building is in one yard, and no two buildings or yards overlap
    const inYards = m.yards.flatMap(y => y.buildings);
    assert.strictEqual(inYards.length, m.buildings.length, at("every building stands in a yard"));
    assert.strictEqual(new Set(inYards).size, inYards.length, at("no building is in two yards"));
    for (const y of m.yards) assert.ok(y.buildings.length <= M.YARD_MAX, at(`yard ${y.id} has ${y.buildings.length} buildings`));
    // a yard's buildings fit across the picture (YARD_BAYS, less its archways), or are all as narrow as they go
    m.yards.forEach((y, i) => { const list = m.buildings.filter(b => b.yard === y.id), room = M.YARD_BAYS - M.ARCH_BAYS * ((i > 0) + (i < m.yards.length - 1));
      assert.ok(list.reduce((s, b) => s + b.width + 1, 0) <= room || list.every(b => b.width === M.MIN_WIDTH), at(`yard ${i} fits in ${room} bays: ${list.map(b => b.width).join("+")}`)); });
    // buildings keep at least M.GAP between them (each grown by just under half of it)
    const apart = r => ({ x: r.x - M.GAP * 0.49, y: r.y - M.GAP * 0.49, w: r.w + M.GAP * 0.98, h: r.h + M.GAP * 0.98 });
    const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (let i = 0; i < m.buildings.length; i++) for (let j = i + 1; j < m.buildings.length; j++)
      assert.ok(!hit(apart(m.buildings[i].rect), apart(m.buildings[j].rect)), at(`${m.buildings[i].name} and ${m.buildings[j].name} overlap or touch: ${JSON.stringify([m.buildings[i].rect, m.buildings[j].rect])}`));
    for (let i = 0; i < m.yards.length; i++) for (let j = i + 1; j < m.yards.length; j++) assert.ok(!hit(m.yards[i].rect, m.yards[j].rect), at(`yards ${i} and ${j} overlap`));
    for (const b of m.buildings) { const y = m.yards[b.yard].rect, r = b.rect; assert.ok(r.x >= y.x && r.y >= y.y && r.x + r.w <= y.x + y.w && r.y + r.h <= y.y + y.h, at(`${b.name} stands inside its yard`)); }
    for (const b of m.buildings) assert.ok(!hit(b.rect, m.yards[b.yard].floor), at(`${b.name} stands off the yard floor`));
    assert.ok(m.requests.length <= M.REQUESTS_MAX, at(`${m.requests.length} requests`));
    assert.strictEqual(new Set(m.requests.map(r => r.resident)).size, m.requests.length, at("one bubble a resident"));
    for (const f of m.features) assert.ok(f.joins >= 2 && f.buildings.length === f.joins, at(`feature ${f.name} joins ${f.joins}`));
  }

  // ---- known answers: a small hand-made vault ---------------------------------------------------------------------------
  const smallRules = { ...env.rules, folders: { ...env.rules.folders, inbox: "Inbox", people: "People" },
    systems: { Alpha: { tags: ["project/alpha"] }, Beta: { tags: ["project/beta"], courtyard: { parts: ["loading-bay", "crates", "no-such-part"] } }, Gamma: { tags: [] } },
    kinds: { min_notes: 2, kinds: { Printers: { tags: ["technology/printer"], words: ["printer"] }, Databases: { tags: [], words: ["mysql"] } } } };
  const note = (id, o = {}) => ({ id, name: path.basename(id, ".md"), cluster: -1, bc: 0, folder: path.dirname(id), mentions: 0, recent: 0, inlinks: 1, outlinks: 1, broken: 0, tasks: 0, words: 300, age: 1, refs: null, isolated: false, tags: [], ...o });
  const small = {
    nodes: [
      note("Systems/Alpha/Alpha.md", { moc: true, tags: ["meta/moc"] }),
      note("Systems/Alpha/Guides/Printer Setup.md", { tags: ["project/alpha", "technology/printer"], age: 3, cluster: 0 }),
      note("Systems/Alpha/Reference/Codes.md", { tags: ["project/alpha"], age: 20, cluster: 0 }),
      note("Systems/Alpha/Logs/Old Log 2024-01-01.md", { age: 400, inlinks: 0, outlinks: 0, isolated: true, cluster: 0 }),
      note("Systems/Beta/Hub Note.md", { tags: ["project/beta"], cluster: 1, outlinks: 2 }),
      note("Systems/Beta/Beta.md", { tags: ["project/beta"] }),   // Beta's map by the folder-name rule, not a topic map in the data
      note("Resources/Loose MySQL.md", { tags: ["project/beta"], age: 40, cluster: 1 }),
      note("Systems/Gamma/Thing.md", { tags: ["project/gamma"], broken: 2, age: 500 }),
      note("Systems/Gamma/Gamma.md", { moc: true }),
      note("Inbox/Capture.md", { inlinks: 0 }),
      note("Notes/Stray.md", { tags: ["x"] }),
      note("People/Ana.md", { person: true }), note("People/Ben.md", { person: true }), note("People/Cy.md", { person: true }), note("People/Dee.md", { person: true }),
    ],
    links: [
      { source: "Systems/Beta/Hub Note.md", target: "Systems/Alpha/Guides/Printer Setup.md", kind: "link" },
      { source: "Systems/Beta/Hub Note.md", target: "Systems/Gamma/Thing.md", kind: "link" },
      { source: "Systems/Alpha/Reference/Codes.md", target: "Systems/Alpha/Guides/Printer Setup.md", kind: "link" },
      { source: "Systems/Alpha/Alpha.md", target: "Systems/Alpha/Guides/Printer Setup.md", kind: "link" },
      { source: "Systems/Beta/Beta.md", target: "Systems/Beta/Hub Note.md", kind: "link" },
      { source: "People/Ana.md", target: "Systems/Alpha/Guides/Printer Setup.md", kind: "person" },
      { source: "People/Ana.md", target: "Systems/Beta/Hub Note.md", kind: "person" },
      { source: "People/Ana.md", target: "Systems/Alpha/Reference/Codes.md", kind: "person" },
    ],
    clusters: [], wanted: [], said_unlinked: [], quality: { stale_days: 365, stub_words: 0 },
    mocs: [{ id: "Systems/Alpha/Alpha.md", title: "Alpha", nav: false, clusters: [], members: ["Systems/Alpha/Reference/Codes.md"], missing: {} }, { id: "Systems/Gamma/Gamma.md", title: "Gamma", nav: true, clusters: [], members: [], missing: { 3: ["Systems/Gamma/Thing.md"] } }],
    gaps: [{ a: 0, b: 1, links: 1, usual: 3, comentions: 4, suggest: [] }, { a: 0, b: 0, links: 0, comentions: 9 }],
    near_dupes: [["Systems/Alpha/Reference/Codes.md", "Systems/Gamma/Thing.md", 0.9, "text"]],
  };
  const smallR = load(smallRules), smallHost = vaultGraphHost({ ...smallR, data: small, today: "2026-12-14" });
  const m = courtyardModel({ data: small, rules: smallRules, host: smallHost });
  invariants(m, small, smallRules, "small vault");
  const B = name => m.buildings.find(b => b.name === name);
  assert.deepStrictEqual(m.buildings.map(b => b.name), ["Alpha", "Beta", "Gamma", M.OTHER], "systems in rules order, then the notes no system holds");
  assert.deepStrictEqual(B("Alpha").door, { id: "Systems/Alpha/Alpha.md", name: "Alpha", lit: true }, "the map is the front door, lit when nothing is missing from it");
  assert.deepStrictEqual(B("Gamma").door, { id: "Systems/Gamma/Gamma.md", name: "Gamma", lit: false }, "a navigation map named like the building is its door, dark while a note is missing from it");
  assert.deepStrictEqual(B("Beta").door, { id: "Systems/Beta/Beta.md", name: "Beta", lit: false }, "the note named like the system's folder is its door, even when the analysis didn't make it a topic map; dark while it misses a note");
  assert.ok(!B("Beta").windows.some(w => w.id === "Systems/Beta/Beta.md"), "the door is not also a window");
  assert.strictEqual(B(M.OTHER).door, null, "no map, no door");
  // a navigation map is not a note in the data; named like the system's folder, it is still the door
  const navOnly = { ...small, nodes: small.nodes.filter(n => n.id !== "Systems/Gamma/Gamma.md") };
  assert.deepStrictEqual(courtyardModel({ data: navOnly, rules: smallRules, host: smallHost }).buildings.find(b => b.name === "Gamma").door, { id: "Systems/Gamma/Gamma.md", name: "Gamma", lit: false }, "a navigation map kept out of the notes is still the front door");
  assert.deepStrictEqual(B("Alpha").windows.map(w => [w.group, w.interior, w.state, w.kind]), [["Guides", "bookshelf", "week", "Printers"], ["Logs", "desk-lamp", "year", null], ["Reference", "filing-cabinet", "month", null]], "windows in folder order, interior by folder, state by age");
  assert.deepStrictEqual(B("Beta").windows.map(w => w.id).sort(), ["Resources/Loose MySQL.md", "Systems/Beta/Hub Note.md"], "a note outside the folder joins its system by tag");
  assert.strictEqual(B("Beta").look.from, "rules"); assert.strictEqual(B("Beta").look.ground, "loading-bay"); assert.deepStrictEqual(B("Beta").look.props, ["crates"]);
  assert.ok(m.missing.includes("part:no-such-part"), "a part the art kit doesn't have is listed in missing");
  assert.strictEqual(B("Gamma").look.from, "office", "no words to match: the plain office");
  assert.strictEqual(B("Alpha").look.roof, "flat-roof");
  // care: Alpha's three notes: linked both ways 2/3, filed 3/3, tagged 2/3, not stale 3/3 (the old log is a dated record),
  // on its map 2/3 (the map links Printer Setup, its topic list has Codes; the old log is on neither)
  assert.deepStrictEqual(B("Alpha").careParts, { linked: 2 / 3, filed: 1, tagged: 2 / 3, recent: 1, mapped: 2 / 3 });
  assert.ok(Math.abs(B("Alpha").care - (2 / 3 + 1 + 2 / 3 + 1 + 2 / 3) / 5) < 1e-9, `Alpha care ${B("Alpha").care}`);
  assert.strictEqual(B("Alpha").careStep, 4);
  assert.deepStrictEqual(B("Beta").careParts, { linked: 1, filed: 0.5, tagged: 1, recent: 1, mapped: 0.5 }, "Beta: one of its two notes is filed in its folder, one is on its map");
  assert.strictEqual(B("Gamma").careParts.mapped, 0, "Gamma's map lists nothing: off the map lowers care");
  assert.strictEqual(B(M.OTHER).careParts.mapped, 0, "no map: no note is on it");
  // onMap from the host decides a topic map's list when given (VGRules.onMap also counts a same-name copy)
  assert.strictEqual(courtyardModel({ data: small, rules: smallRules, host: { ...smallHost, onMap: () => false } }).buildings.find(b => b.name === "Alpha").careParts.mapped, 1 / 3, "the host's onMap is the one rule for a topic map's list");
  assert.strictEqual(B("Gamma").careParts.recent, 0, "Gamma's only note is 500 days old: stale by VGRules.isStale");
  // litter: the analysis's problems, then untagged, the Inbox and the duplicates
  const keys = m.litter.map(l => `${l.key}:${path.basename(l.note, ".md")}:${l.sprite}:${l.fix}`).sort();
  assert.deepStrictEqual(keys, ["broken:Thing:broken-bottle:missing", "deadend:Old Log 2024-01-01:torn-ticket:link", "duplicate:Codes:twin-bins:compare", "inbox:Capture:pinned-paper:file", "orphan:Old Log 2024-01-01:crumpled-paper:link", "stale:Thing:cobweb:current", "untagged:Old Log 2024-01-01:unlabelled-box:tag"].sort(), `litter: ${JSON.stringify(keys)}`);
  assert.strictEqual(m.litter.find(l => l.key === "inbox").building, null, "Inbox litter is on the notice board");
  assert.deepStrictEqual(m.board, [{ id: "Inbox/Capture.md", name: "Capture" }]);
  // the yard: Hub Note joins Beta, Alpha and Gamma; a path per pair of linked buildings; the gap is between Alpha and Beta's topics
  assert.deepStrictEqual(m.features.map(f => [f.name, f.joins, f.kind, f.centre]), [["Hub Note", 3, "tree", true], ["Printer Setup", 2, "bench", false], ["Thing", 2, "bench", false]]);
  assert.deepStrictEqual(m.paths.map(p => [p.a, p.b, p.links]), [["system:Alpha", "system:Beta", 1], ["system:Beta", "system:Gamma", 1]]);
  assert.deepStrictEqual(m.gaps.map(g => [g.a, g.b, g.rank, g.comentions]), [["system:Alpha", "system:Beta", 0, 4]], "a gap inside one building is not a gap between buildings");
  // residents: Ana spends 2/3 of her time at Alpha; the others have no notes yet
  const ana = m.residents.find(r => r.name === "Ana");
  assert.strictEqual(ana.home, "system:Alpha"); assert.ok(Math.abs(ana.haunts[0].share - 2 / 3) < 1e-9);
  assert.deepStrictEqual(courtyardModel({ data: small, rules: smallRules, host: smallHost }).residents.map(r => r.look), m.residents.map(r => r.look), "a look comes from the name: the same every time");
  assert.strictEqual(m.stat, `4 buildings · 4 lit windows · 7 litter · care ${Math.round(m.care * 100)}%`);
  // requests: in To review order, one bubble a resident, three at most
  const asked = courtyardModel({ data: small, rules: smallRules, host: { ...smallHost, toReview: ["a", "b", "c", "d", "e"].map(key => ({ key, kind: "approval", title: key })),
    people: [{ id: "People/Ana.md", items: [{ key: "c" }, { key: "a" }] }, { id: "People/Ben.md", items: [{ key: "a" }, { key: "b" }] }, { id: "People/Cy.md", items: [{ key: "e" }] }, { id: "People/Dee.md", items: [{ key: "d" }] }] } });
  assert.deepStrictEqual(asked.requests.map(r => [path.basename(r.resident, ".md"), r.key]), [["Ana", "a"], ["Ben", "b"], ["Dee", "d"]]);
  // the small tables
  assert.deepStrictEqual([0, 7, 8, 30, 31, 364, 365, 5000].map(M.ageState), ["week", "week", "month", "month", "older", "older", "year", "year"]);
  assert.deepStrictEqual([0, 0.19, 0.2, 0.5, 0.99, 1].map(M.careStep), [0, 0, 1, 2, 4, 4]);
  assert.strictEqual(M.accentOf("Kiosk"), M.accentOf("Kiosk"));
  console.log("ok - courtyard: known answers on a small vault");

  // ---- a made-up system in a copy of the rules file: a building with a look of its own, with no code change ------------------
  const grown = JSON.parse(JSON.stringify(smallRules));
  grown.systems["Drone Garden"] = { tags: ["project/drone-garden"] };
  const grownData = { ...small, nodes: small.nodes.concat(note("Systems/Drone Garden/Watering Schedule.md", { tags: ["project/drone-garden", "technology/garden"] }), note("Systems/Drone Garden/Guides/Charging Pads.md", { tags: ["project/drone-garden", "technology/garden"] })) };
  const g = courtyardModel({ data: grownData, rules: grown, host: vaultGraphHost({ ...load(grown), data: grownData }) });
  invariants(g, grownData, grown, "grown rules");
  const drone = g.buildings.find(b => b.name === "Drone Garden"), sig = b => JSON.stringify([M.partsOf(b.look), b.look.material, b.look.roofShape]);
  assert.ok(drone && drone.system && drone.windows.length === 2, "the new system has its building and windows");
  assert.strictEqual(drone.look.from, "words"); assert.strictEqual(drone.look.roof, "roof-garden", "its technology tags pick its parts");
  for (const b of g.buildings.filter(x => x !== drone)) {
    assert.notStrictEqual(b.look.accent, drone.look.accent, `${b.name} and the new system share an accent`);
    assert.notStrictEqual(sig(b), sig(drone), `${b.name} looks the same as the new system`);
  }
  // the one courtyard.parts table gives a look by building name; a system's own entry wins over it
  const tabled = JSON.parse(JSON.stringify(smallRules)); tabled.courtyard = { parts: { Gamma: ["antenna", "clock"], Beta: ["camera"], [M.OTHER]: ["roof-garden"] } };
  const tb = courtyardModel({ data: small, rules: tabled, host: smallHost }), T = name => tb.buildings.find(b => b.name === name).look;
  assert.deepStrictEqual([T("Gamma").from, T("Gamma").roof, T("Gamma").props], ["rules", "antenna", ["clock"]], "the table gives Gamma its look");
  assert.deepStrictEqual(T("Beta").props, ["crates"], "Beta's own entry in systems wins over the table");
  assert.strictEqual(T(M.OTHER).roof, "roof-garden", "a building that isn't a system takes its look from the table too");
  // a system with no notes at all still gets a (vacant) building
  const bare = JSON.parse(JSON.stringify(smallRules)); bare.systems.Empty = { tags: [] };
  const e = courtyardModel({ data: small, rules: bare, host: smallHost });
  invariants(e, small, bare, "empty system");
  assert.deepStrictEqual(((b) => [b.windows.length, b.care, b.floors])(e.buildings.find(b => b.name === "Empty")), [0, 0, 1]);
  console.log("ok - courtyard: a made-up system in the rules file gets its own building and look");

  // ---- property checks: random made-up vaults ----------------------------------------------------------------------------
  const unknownKey = "brand-new-check";
  function randomVault(seed, o = {}) {
    const r = rng(seed), int = (a, b) => a + Math.floor(r() * (b - a + 1)), one = l => l[Math.floor(r() * l.length)];
    const nSys = o.systems || int(1, 20), nNotes = o.notes || int(0, 400), people = o.people != null ? o.people : int(0, 6);
    const names = Array.from({ length: nSys }, (_, i) => `Sys ${i} ${one(["Kiosk", "Vault", "Server", "Garden", "Data", "Zeta", "Odd"])}`);
    const rules = { ...env.rules, folders: { ...env.rules.folders, inbox: "Inbox" }, systems: Object.fromEntries(names.map((n, i) => [n, { tags: r() < 0.7 ? [`project/s${i}`] : [] }])),
      kinds: { kinds: Object.fromEntries(Array.from({ length: int(0, 5) }, (_, i) => [`Kind${i}`, { tags: [`technology/k${i}`], words: [`word${i}`] }])) } };
    const groups = ["Guides", "Reference", "Logs", "Tasks", "Weird Folder", "Releases", ""];
    const nodes = [], tops = ["Resources", "Notes", "Inbox", "Loose", "Systems"];
    for (let i = 0; i < nNotes; i++) {
      const s = int(0, nSys - 1), where = r(), grp = one(groups);
      const id = where < 0.75 ? `Systems/${names[s]}/${grp ? grp + "/" : ""}N${i}.md` : where < 0.97 ? `${one(tops)}/N${i}.md` : `N${i}.md`;
      nodes.push(note(id, { name: `N${i} ${r() < 0.3 ? "word" + int(0, 7) : ""}`.trim(), tags: r() < 0.8 ? [r() < 0.5 ? `project/s${s}` : `technology/k${int(0, 9)}`] : [], age: Math.floor(r() * r() * 2000),
        inlinks: int(0, 3), outlinks: int(0, 3), broken: r() < 0.1 ? 1 : 0, cluster: int(-1, 12), recent: int(0, 3), moc: r() < 0.02 }));
    }
    for (let i = 0; i < people; i++) nodes.push(note(`People/P${i}.md`, { person: true }));
    const ids = nodes.map(n => n.id), plain = nodes.filter(n => !n.person).map(n => n.id);
    const links = [];
    for (let i = 0; i < Math.min(o.links || nNotes * 2, 20000) && plain.length > 1; i++) links.push({ source: one(plain), target: one(plain), kind: "link" });
    for (let i = 0; i < people * 4 && plain.length; i++) links.push({ source: `People/P${int(0, people - 1)}.md`, target: one(plain), kind: "person" });
    const mocs = nodes.filter(n => n.moc).map(n => ({ id: n.id, title: n.name, nav: false, clusters: [], missing: r() < 0.5 ? {} : { 0: [one(ids)] } }));
    const gaps = Array.from({ length: int(0, 8) }, () => ({ a: int(0, 12), b: int(0, 12), links: int(0, 5), comentions: int(0, 9), usual: 2 }));
    const near_dupes = plain.length > 1 ? Array.from({ length: int(0, 5) }, () => [one(plain), one(plain), 0.9, "text"]) : [];
    // a host whose problems include one the litter table has never heard of, with and without a fix
    const host = { isStale: n => n.age > 365, problems: n => [...(n.inlinks ? [] : [{ key: "orphan", fix: "link" }]), ...(n.broken ? [{ key: "broken", fix: "open" }] : []), ...(n.age % 17 === 0 ? [{ key: unknownKey, fix: n.age % 2 ? "open" : null }] : [])],
      toReview: Array.from({ length: 10 }, (_, i) => ({ key: "k" + i, kind: "task" })), people: Array.from({ length: people }, (_, i) => ({ id: `People/P${i}.md`, items: [{ key: "k" + int(0, 12) }, { key: "k" + int(0, 12) }] })) };
    return { rules, data: { nodes, links, mocs, gaps, near_dupes, clusters: [], wanted: [], quality: { stale_days: 365 } }, host };
  }
  const cases = [];
  for (let seed = 1; seed <= 60; seed++) cases.push([seed, {}]);
  cases.push([101, { systems: 1, notes: 0, people: 0 }], [102, { systems: 20, notes: 3 }], [103, { systems: 9, people: 0 }], [104, { systems: 20, notes: 6000, links: 15000 }], [105, { systems: 3, notes: 50 }], [106, { systems: 12, notes: 5000 }]);
  let unknownSeen = 0;
  for (const [seed, o] of cases) {
    const { rules, data, host } = randomVault(seed, o), t = Date.now();
    const rm = courtyardModel({ data, rules, host });
    invariants(rm, data, rules, `random vault ${seed}`);
    if (rm.litter.some(l => l.key === unknownKey)) { unknownSeen++; assert.ok(rm.missing.includes(`litter:${unknownKey}`), `seed ${seed}: an unknown problem is listed`); }
    if ((o.notes || 0) >= 5000) {
      assert.ok(Date.now() - t < 3000, `seed ${seed}: ${o.notes} notes took ${Date.now() - t} ms`);
      assert.strictEqual(Math.max(...rm.buildings.map(b => b.size)), M.MAX_SIZE, `seed ${seed}: the biggest building reaches the top size`);
      assert.ok(rm.features.length <= 24, `seed ${seed}: features are capped`);
    }
    // more notes never means a smaller building
    const bySize = rm.buildings.map(b => [b.windows.length, b.size]).sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < bySize.length; i++) assert.ok(bySize[i][1] >= bySize[i - 1][1], `seed ${seed}: size grows with notes ${JSON.stringify(bySize)}`);
    // (floors may not: a crowded yard narrows its widest buildings, and a narrowed building is lower, fitYard)
  }
  assert.ok(unknownSeen > 0, "the random vaults did produce an unknown problem (else the missing check proves nothing)");
  // the same rule fits a 50-note and a 5,000-note vault: the biggest building of each is near the top, never past it
  for (const n of [50, 5000]) { const { rules, data, host } = randomVault(7, { systems: 4, notes: n }); const top = Math.max(...courtyardModel({ data, rules, host }).buildings.map(b => b.size)); assert.ok(top >= 4 && top <= M.MAX_SIZE, `${n} notes: biggest building size ${top}`); }
  // a big building grows wide, not tall: past MAX_FLOORS each size step is a bay, and no building is a thin tower
  for (let size = 1; size <= M.MAX_SIZE; size++) for (const kinds of [0, 1, 3, 6]) { const sh = M.shapeFor(size, kinds);
    assert.ok(sh.floors <= M.MAX_FLOORS && sh.width >= sh.floors - M.TALLER && sh.width >= M.MIN_WIDTH && sh.width <= M.MAX_WIDTH, `size ${size}, ${kinds} kinds: ${JSON.stringify(sh)}`);
    if (size > M.MAX_FLOORS) assert.ok(sh.width > M.shapeFor(size - 1, kinds).width || sh.width === M.MAX_WIDTH, `size ${size} is wider than size ${size - 1}`); }
  console.log(`ok - courtyard: ${cases.length} random vaults keep every rule`);

  // ---- the vault under test, through the real rulebook and actions -------------------------------------------------------
  const data = { ...env.data(), hq: env.hqData() }, R = load(env.rules);
  const real = courtyardModel({ data, rules: env.rules, host: vaultGraphHost({ ...R, data }) });
  invariants(real, data, env.rules, env.VAULT ? "the vault" : "the sample vault");
  assert.ok(real.buildings.length >= 1 && real.buildings.some(b => b.windows.length), "the vault has buildings with windows");
  const count = {}; real.litter.forEach(l => { count[l.key] = (count[l.key] || 0) + 1; });
  console.log(`  ${env.VAULT || "sample"}: ${real.stat}`);
  console.log(`  windows ${real.buildings.reduce((s, b) => s + b.windows.length, 0)}, doors ${real.buildings.filter(b => b.door).length} (${real.buildings.filter(b => b.door && b.door.lit).length} lit), board ${real.board.length}, yards ${real.yards.map(y => y.buildings.length).join("+")}, features ${real.features.length} (+${real.featuresMore}), paths ${real.paths.length}, gaps ${real.gaps.length}, residents ${real.residents.length}, requests ${real.requests.length}, missing ${JSON.stringify(real.missing)}`);
  console.log(`  litter ${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`  care ${real.buildings.map(b => `${b.name} ${Math.round(b.care * 100)}% (${b.windows.length})`).join(", ")}`);
  console.log("ok - courtyard: the model on the vault under test keeps every rule");
})().catch(e => { console.error("FAIL", e && e.stack || e); process.exit(1); });
