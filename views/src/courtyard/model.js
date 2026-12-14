// The courtyard, as data: turns the vault's graph data and rules file into buildings, windows, a yard, litter and
// residents. No drawing here (that is the art kit and the scene); this is the one place that decides what the scene shows,
// so every later phase reads the same answers.
//
//   courtyardModel({ data, rules, host }) -> { buildings, yards, features, paths, gaps, litter, board, residents, chats, requests, week, weather, missing, care, stat }
//   data   the graph data (contract.js): nodes, links, mocs, gaps, near_dupes, quality
//   rules  the vault's rules file: "systems" (one building each), "kinds" (what a note is about), "folders"
//   host   the analysis the host already does, so no rule is copied here (host.js makes it from VGRules and VGActions):
//            isStale(note)   true when the note counts as stale (VGRules.isStale)
//            onMap(map, id)  optional: true when a topic map (data.mocs entry) lists the note (VGRules.onMap); else its members
//            problems(note)  [{ key, fix }] the problems the inspector shows for a note, with the action that fixes it
//            toReview        optional: HQ's ranked list (VGRules.todayList), best first
//            people          optional: VGRules.hqPeople(data, toReview): each person and the items that name them
//            week            optional: { overdue, blocked } how the week is going (host.js counts them from toReview); sets the weather
//
// Nothing here names a system, kind or person. Systems come from the rules file; with none, each map's folder is one.
// A building's look comes from the rules file's part list for it (systems[name].courtyard.parts, else the one table
// courtyard.parts[name], which also serves a building that isn't a system), else from matching its words
// (name, tags, the technology tags and kinds of its notes) against the part tags below, else the plain office.

// ---- the tables: what each thing can look like. A new part, interior or litter is one line here. --------------------
// Each part fills one slot of a building and carries the words that call for it.
export const PARTS = [
  { id: "glass-front", slot: "ground", tags: ["kiosk", "screen", "touchscreen", "retail", "customer", "hardware", "device"] },
  { id: "loading-bay", slot: "ground", tags: ["inventory", "warehouse", "stock", "erp", "odoo", "shipping", "sticker"] },
  { id: "gate-keypad", slot: "ground", tags: ["security", "access", "firewall", "vpn", "auth", "password"] },
  { id: "mailbox-wall", slot: "ground", tags: ["communications", "email", "mail", "sms", "message", "notification"] },
  { id: "garden-door", slot: "ground", tags: ["personal", "garden", "fitness", "home", "games"] },
  { id: "canopy", slot: "front", tags: ["kiosk", "retail", "shop", "customer"] },
  { id: "radio-mast", slot: "roof", tags: ["dispatch", "radio", "console", "route"] },
  { id: "rooftop-units", slot: "roof", tags: ["infrastructure", "aws", "cloud", "hosting", "ec2", "server"] },
  { id: "satellite-dish", slot: "roof", tags: ["network", "cloudflare", "dns", "networking", "internet"] },
  { id: "antenna", slot: "roof", tags: ["communications", "phone", "sms", "broadcast"] },
  { id: "roof-garden", slot: "roof", tags: ["personal", "garden", "fitness", "ideas"] },
  { id: "server-lights", slot: "props", tags: ["server", "database", "databases", "mysql", "sql", "backend", "api"] },
  { id: "chart-posters", slot: "props", tags: ["reporting", "analytics", "kpi", "dashboard", "cvr", "metrics"] },
  { id: "camera", slot: "props", tags: ["security", "monitoring", "audit", "camera"] },
  { id: "crates", slot: "props", tags: ["inventory", "odoo", "sticker", "stock", "printers", "printer"] },
  { id: "wall-map", slot: "props", tags: ["dispatch", "map", "route", "console"] },
  { id: "clock", slot: "props", tags: ["reporting", "schedule", "time", "work", "timeline"] },
  { id: "cables", slot: "props", tags: ["infrastructure", "network", "cabling", "hardware"] },
  { id: "flower-pots", slot: "props", tags: ["personal", "garden", "ideas"] },
  { id: "bookstand", slot: "props", tags: ["development", "resources", "tools", "guides", "docs"] },
  { id: "screens", slot: "props", tags: ["screen", "screens", "display", "touchscreen", "signage"] },
  { id: "forklift", slot: "props", tags: ["warehouse", "forklift", "pallet", "shipping", "receiving"] },
];
// What a building with no matching words gets, slot by slot
export const OFFICE = { ground: "lobby", front: null, roof: "flat-roof", props: ["potted-plant"] };
export const PROPS_MAX = 2, ROOFS_MAX = 2;   // a building shows up to two props and two roof parts (a dish beside the units)
const SLOTS = ["ground", "front", "roof", "props"];
export const MATERIALS = ["brick", "plaster", "concrete", "timber"];
export const ROOF_SHAPES = ["flat", "gable", "sawtooth", "mansard"];

// A window's interior, by the folder its note is filed in (singular, lower case), then by its kind; a new folder or kind gets the default.
// rules.courtyard.interiors adds to or replaces these.
export const INTERIORS = { guide: "bookshelf", reference: "filing-cabinet", log: "desk-lamp", "user story": "meeting-table", task: "sticky-notes", release: "gift-box", context: "pinboard" };
export const INTERIOR_DEFAULT = "desk";

// How old a note's last edit is: the window's state. days is the most the state allows.
export const AGES = [{ state: "week", days: 7 }, { state: "month", days: 30 }, { state: "older", days: 364 }, { state: "year", days: Infinity }];

// Litter: one entry per problem the analysis reports. sprite is what it looks like; action is its fix when the host's problem
// doesn't name one (the host's own fix wins, so the inspector and the yard never disagree). A problem the table doesn't
// know becomes LITTER_DEFAULT and is listed in model.missing, so a new vault check never goes missing silently.
export const LITTER = {
  orphan: { sprite: "crumpled-paper" },
  deadend: { sprite: "torn-ticket" },
  broken: { sprite: "broken-bottle" },
  "unlinked-mentions": { sprite: "loose-flyer" },
  unmapped: { sprite: "lost-sign" },
  stale: { sprite: "cobweb" },
  duplicate: { sprite: "twin-bins", action: "compare" },
  untagged: { sprite: "unlabelled-box", action: "tag" },
  inbox: { sprite: "pinned-paper", action: "file" },
};
export const LITTER_DEFAULT = "litter";

// Yard features by how many buildings a note joins: 2 a bench, 3 a tree ... the last one for anything bigger.
export const FEATURES = ["bench", "tree", "fountain", "stall", "notice-board", "bandstand"];

// Weather is how the week is going: the first row whose test the week's counts pass, in order. overdue: open tasks past
// their day; blocked: items waiting on someone else for over two weeks (host.js counts both). The rules file's
// courtyard.weather can set the two numbers (rain_from, clouds_from). line() is the forecast under the scene.
export const WEATHER_FROM = { rain: 10, clouds: 1 };
export const WEATHER = [
  { state: "storm", when: (w) => w.blocked > 0, line: w => `Storm: ${plural(w.blocked, "item")} blocked for over two weeks${w.overdue ? `, ${plural(w.overdue, "task")} overdue` : ""}` },
  { state: "rain", when: (w, from) => w.overdue >= from.rain, line: w => `Rain: ${plural(w.overdue, "task")} overdue` },
  { state: "clouds", when: (w, from) => w.overdue >= from.clouds, line: w => `Clouds: ${plural(w.overdue, "task")} overdue` },
  { state: "clear", when: () => true, line: () => "Clear: nothing overdue" },
];
export function weatherOf(week, rules = {}) {
  const w = { overdue: Math.max(0, (week && week.overdue) | 0), blocked: Math.max(0, (week && week.blocked) | 0) };
  const set = ((rules.courtyard || {}).weather) || {}, from = { rain: Number(set.rain_from) || WEATHER_FROM.rain, clouds: Number(set.clouds_from) || WEATHER_FROM.clouds };
  const row = WEATHER.find(r => r.when(w, from));
  return { state: row.state, line: row.line(w), ...w };
}
export const CHAT_DAYS = 7;       // two residents named in the same note edited this many days ago or less stop and chat

// A resident's look, picked from their name
export const LOOKS = { hair: ["short", "long", "curly", "bun", "cap", "bald"], coat: ["jacket", "hoodie", "coat", "vest", "overalls", "sweater"], colour: ["#c0504d", "#4f81bd", "#9bbb59", "#8064a2", "#4bacc6", "#f79646", "#7f6000", "#2c4d75"] };

export const CARE_STEPS = 5;
// A building's size is a step from its note count (1 to MAX_SIZE, the biggest system reaching the top). It grows up to
// MAX_FLOORS floors, then wider: each step past that is one more bay, so a big system is a long block, not a thin tower.
// It is never much taller than wide (at most one floor more than its bays, TALLER). The same rule at every vault size.
export const MAX_SIZE = 8, MAX_FLOORS = 5, MIN_WIDTH = 2, MAX_WIDTH = 9, TALLER = 1;
// The bays one yard's buildings share across the picture (each building also takes about one bay of walls and the gap to the
// next); an archway to another yard takes ARCH_BAYS. Past it the widest buildings narrow first, never below MIN_WIDTH.
export const YARD_BAYS = 25, ARCH_BAYS = 2;
export const YARD_MAX = 8;        // buildings around one yard; more open another
export const REQUESTS_MAX = 3;    // speech bubbles at once
export const ANNEX_MIN = 5;       // notes a top folder outside every system needs for a building of its own
export const OTHER = "Other notes";
// layout, in yard units: a bay of a facade, a building's depth, the space between things, a yard's least inner size
export const BAY = 2, DEPTH = 3, GAP = 1, YARD_MIN = 6;

// ---- small helpers -----------------------------------------------------------------------------------------------------
const own = o => Object.entries(o || {}).filter(([k]) => !k.startsWith("_"));
export const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; };
const pick = (list, s) => list[hash(s) % list.length];
const words = s => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
const single = w => (w.length > 3 && w.endsWith("ies") ? w.slice(0, -3) + "y" : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const folderOf = id => (id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : "");
const under = (id, folder) => !!folder && id.startsWith(folder + "/");
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

// An accent colour from a name: the same name gets the same colour on every device, every time.
export function accentOf(name) {
  const h = hash(name), hue = h % 360, s = 0.42 + ((h >>> 9) % 20) / 100, l = 0.5 + ((h >>> 17) % 12) / 100;
  const k = n => (n + hue / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return "#" + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, "0")).join("");
}

// A size for a note count: the first `unit` notes give size 1, the next 2 x unit size 2, and so on, up to MAX_SIZE.
// unit grows with the biggest system, so the biggest building reaches the top floor in a 50-note vault and a 5,000-note one.
export const floorUnit = most => Math.max(1, Math.ceil(most / (MAX_SIZE * (MAX_SIZE + 1) / 2)));
export function sizeFor(count, unit) { let f = 1; while (f < MAX_SIZE && unit * f * (f + 1) / 2 < count) f++; return f; }
// floors and bays for a size and the number of kinds of note it holds
export function shapeFor(size, kinds) {
  const floors = Math.min(size, MAX_FLOORS);
  return { floors, width: clamp(Math.max(kinds, floors - TALLER, MIN_WIDTH) + Math.max(0, size - MAX_FLOORS), MIN_WIDTH, MAX_WIDTH) };
}
export const ageState = age => AGES.find(a => (age || 0) <= a.days).state;
// (a hair of slack, so an average that lands on a step by arithmetic, 4/5 as 0.7999..., is on it)
export const careStep = care => Math.min(CARE_STEPS - 1, Math.floor(care * CARE_STEPS + 1e-9));

// A note's kinds from the rules file's "kinds": one of its tags, or a whole word of its title (any case)
function kindMatcher(rules) {
  const list = own((rules.kinds || {}).kinds).map(([name, k]) => ({ name, tags: new Set((k.tags || []).map(t => String(t).toLowerCase())),
    rx: (k.words || []).length ? new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${k.words.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu") : null }));
  return n => list.filter(k => (n.tags || []).some(t => k.tags.has(String(t).toLowerCase())) || (k.rx && k.rx.test(n.name || ""))).map(k => k.name);
}

// ---- systems: which buildings there are, and where each note lives -----------------------------------------------------
// The folder a system's notes are filed in: the path (in the data) whose last folder is the system's name, the most used one.
function systemFolders(names, nodes) {
  const count = new Map();
  for (const n of nodes) { const parts = (n.folder || folderOf(n.id)).split("/"); for (let i = 0; i < parts.length; i++) if (names.has(parts[i])) { const f = parts.slice(0, i + 1).join("/"); count.set(f, (count.get(f) || 0) + 1); } }
  const best = new Map();
  for (const [f, c] of count) { const name = f.split("/").pop(); if (!best.has(name) || c > count.get(best.get(name))) best.set(name, f); }
  return best;
}

function plan(data, rules) {
  const nodes = data.nodes || [], F = rules.folders || {};
  const named = own(rules.systems);
  let systems;
  if (named.length) {
    const folders = systemFolders(new Set(named.map(([n]) => n)), nodes);
    systems = named.map(([name, s]) => ({ name, folder: folders.get(name) || null, tags: (s && s.tags) || [], courtyard: (s && s.courtyard) || null }));
  } else {
    // no systems in the rules file: each map's folder is one (the map is its front door)
    const seen = new Set();
    systems = (data.mocs || []).filter(m => !m.nav).map(m => folderOf(m.id)).filter(f => f && !seen.has(f) && seen.add(f)).map(f => ({ name: f.split("/").pop(), folder: f, tags: [], courtyard: null }));
  }
  const byTag = new Map(); systems.forEach(s => s.tags.forEach(t => { if (!byTag.has(t)) byTag.set(t, s); }));
  const deepest = systems.filter(s => s.folder).sort((a, b) => b.folder.length - a.folder.length);
  // the folder that holds the system folders (a note loose in it belongs to no system)
  const roots = new Set(systems.filter(s => s.folder).map(s => folderOf(s.folder)));
  const inbox = F.inbox || null;
  const isInbox = n => under(n.id, inbox);
  const homeOf = n => { const f = deepest.find(s => under(n.id, s.folder)); if (f) return f; const t = (n.tags || []).find(x => byTag.has(x)); return t ? byTag.get(t) : null; };
  return { systems, homeOf, isInbox, roots };
}

// ---- the look of one building ------------------------------------------------------------------------------------------
function lookOf(b, missing) {
  const accent = accentOf(b.name), material = pick(MATERIALS, b.name + "|material"), roofShape = pick(ROOF_SHAPES, b.name + "|roof");
  const given = b.courtyard && Array.isArray(b.courtyard.parts) ? b.courtyard.parts : null;
  if (given) {
    const known = given.filter(id => PARTS.some(p => p.id === id));
    given.filter(id => !PARTS.some(p => p.id === id)).forEach(id => missing.add(`part:${id}`));
    const slot = s => known.filter(id => PARTS.find(p => p.id === id).slot === s);
    const roofs = slot("roof").slice(0, ROOFS_MAX).length ? slot("roof").slice(0, ROOFS_MAX) : [OFFICE.roof];
    return { accent, material, roofShape, from: "rules", words: [], ground: slot("ground")[0] || OFFICE.ground, front: slot("front")[0] || OFFICE.front, roof: roofs[0], roofs, props: slot("props").slice(0, PROPS_MAX).length ? slot("props").slice(0, PROPS_MAX) : OFFICE.props.slice() };
  }
  const bag = new Set(b.words.map(single).concat(b.words));
  const score = p => p.tags.reduce((s, t) => s + (bag.has(t) || bag.has(single(t)) ? 1 : 0), 0);
  const ranked = s => PARTS.filter(p => p.slot === s).map(p => ({ p, s: score(p) })).filter(x => x.s > 0).sort((x, y) => y.s - x.s || PARTS.indexOf(x.p) - PARTS.indexOf(y.p)).map(x => x.p.id);
  const out = { accent, material, roofShape, words: [...bag].slice(0, 12) };
  let matched = 0;
  for (const s of SLOTS) { const r = ranked(s); if (r.length) matched++;
    out[s] = s === "props" ? (r.length ? r.slice(0, PROPS_MAX) : OFFICE.props.slice()) : (r[0] || OFFICE[s]);
    if (s === "roof") out.roofs = r.length ? r.slice(0, ROOFS_MAX) : [OFFICE.roof]; }
  out.from = matched ? "words" : "office";
  return out;
}
export const partsOf = look => [look.ground, look.front, ...(look.roofs || [look.roof]), ...look.props].filter(Boolean);

// ---- the model -----------------------------------------------------------------------------------------------------------
export function courtyardModel({ data, rules = {}, host = {} } = {}) {
  if (!data || !Array.isArray(data.nodes)) throw new Error("courtyardModel: data.nodes is required (the graph data)");
  if (typeof host.isStale !== "function" || typeof host.problems !== "function") throw new Error("courtyardModel: host.isStale and host.problems are required (courtyard/host.js makes them from VGRules and VGActions)");
  const missing = new Set(), nodes = data.nodes, byId = new Map(nodes.map(n => [n.id, n]));
  const { systems, homeOf, isInbox, roots } = plan(data, rules);
  const kindsOf = kindMatcher(rules);

  // buildings: one per system, then one per larger top folder outside every system, then one for the rest
  const table = own((rules.courtyard || {}).parts), lookFor = name => { const hit = table.find(([k]) => k === name); return hit && Array.isArray(hit[1]) ? { parts: hit[1] } : null; };
  const buildings = systems.map(s => ({ id: "system:" + s.name, name: s.name, system: true, folder: s.folder, tags: s.tags, courtyard: s.courtyard || lookFor(s.name), notes: [] }));
  const bySystem = new Map(systems.map((s, i) => [s, buildings[i]]));
  const housed = nodes.filter(n => !n.ghost && !n.person && !isInbox(n));
  const board = nodes.filter(n => !n.ghost && !n.person && isInbox(n)).map(n => ({ id: n.id, name: n.name }));
  const loose = [];
  for (const n of housed) { const s = homeOf(n); if (s) bySystem.get(s).notes.push(n); else loose.push(n); }
  const tops = new Map();
  for (const n of loose) { const f = n.id.split("/")[0]; const top = n.id.includes("/") && !roots.has(f) ? f : null; if (!tops.has(top)) tops.set(top, []); tops.get(top).push(n); }
  const rest = [];
  for (const [top, list] of [...tops].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    if (top && list.length >= ANNEX_MIN && !buildings.some(b => b.name === top)) buildings.push({ id: "annex:" + top, name: top, system: false, folder: top, tags: [], courtyard: lookFor(top), notes: list });
    else rest.push(...list);
  }
  if (rest.length) buildings.push({ id: "other", name: OTHER, system: false, folder: null, tags: [], courtyard: lookFor(OTHER), notes: rest });
  const buildingOf = new Map();
  buildings.forEach(b => b.notes.forEach(n => buildingOf.set(n.id, b)));

  // the front door: the building's map. For a system, the note named like its folder in that folder (the rule
  // _scripts/system_maps.py writes maps by), whether or not the analysis made it a topic map; else a topic map loose in
  // its folder. A navigation map is not a note in the data (the graph leaves it out), so it is found in data.mocs.
  // What is on the map: what the map note links to, and the map's own list when the analysis keeps one.
  const allMaps = data.mocs || [], mocs = allMaps.filter(m => !m.nav), mapEntry = new Map(allMaps.map(m => [m.id, m]));
  const linksFrom = new Map();
  for (const l of data.links || []) if (l.kind === "link") { if (!linksFrom.has(l.source)) linksFrom.set(l.source, new Set()); linksFrom.get(l.source).add(l.target); }
  for (const b of buildings) {
    const named = b.folder ? `${b.folder}/${b.name}.md` : null;
    const id = named && (byId.has(named) || mapEntry.has(named)) ? named : b.folder ? (mocs.find(x => folderOf(x.id) === b.folder) || {}).id : null;
    if (!id || (byId.has(id) ? buildingOf.get(id) !== b : !b.system)) { b.door = null; b.listed = () => false; continue; }
    const entry = mapEntry.get(id), links = linksFrom.get(id) || new Set();
    b.listed = n => links.has(n.id) || (!!entry && (typeof host.onMap === "function" ? host.onMap(entry, n.id) : (entry.members || []).includes(n.id)));
    b.door = { id, name: (entry && entry.title) || byId.get(id)?.name || id, entry };
  }

  // windows, floors and width
  const counts = buildings.map(b => b.notes.filter(n => !b.door || n.id !== b.door.id).length);
  const unit = floorUnit(Math.max(1, ...counts));
  const interiors = { ...INTERIORS, ...((rules.courtyard || {}).interiors || {}) };
  for (const b of buildings) {
    // the door is lit when its map is up to date: the topic map has nothing missing, or (not a topic map) it lists every note
    if (b.door) { const { entry } = b.door; delete b.door.entry;
      b.door.lit = entry ? !Object.values(entry.missing || {}).some(l => (l || []).length) : b.notes.every(n => n.id === b.door.id || n.moc || b.listed(n)); }
    const rel = n => (b.folder && under(n.id, b.folder) ? n.id.slice(b.folder.length + 1) : n.id);
    const list = b.notes.filter(n => !b.door || n.id !== b.door.id).map(n => {
      const r = rel(n), group = r.includes("/") ? r.split("/")[0] : "", type = group ? words(group).map(single).join(" ") : "", kinds = kindsOf(n);
      const interior = interiors[type] || kinds.map(k => interiors[k.toLowerCase()] || interiors[single(k.toLowerCase())]).find(Boolean) || INTERIOR_DEFAULT;
      return { id: n.id, name: n.name, group, type, kind: kinds[0] || null, interior, age: n.age || 0, state: ageState(n.age) };
    }).sort((x, y) => (x.group === y.group ? 0 : !x.group ? -1 : !y.group ? 1 : x.group.localeCompare(y.group)) || x.name.localeCompare(y.name));
    b.size = sizeFor(list.length, unit);
    Object.assign(b, shapeFor(b.size, new Set(list.map(w => w.kind)).size));
    b.windows = list;   // floor and bay: placeWindows, once the yard has settled the building's width
    // the words its look is matched on: its name, its tags, and the technology tags and kinds its notes carry most
    const tally = new Map(), bump = k => tally.set(k, (tally.get(k) || 0) + 1);
    b.notes.forEach(n => { (n.tags || []).filter(t => /^technology\//.test(t)).forEach(t => words(t.slice(11)).forEach(bump)); kindsOf(n).forEach(k => words(k).forEach(bump)); });
    b.words = [...words(b.name), ...b.tags.flatMap(t => words(String(t).replace(/^[^/]*\//, ""))), ...[...tally].filter(([, c]) => c >= 2).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([w]) => w)];
    b.look = lookOf(b, missing);
    // care: the share of its notes that are linked (both ways: something links to it and it links on), filed in the
    // building's folder, tagged, not stale (VGRules.isStale decides) and on its map (the front door lists it; no map, none
    // are), averaged
    const ns = b.notes.filter(n => !n.moc && (!b.door || n.id !== b.door.id)), share = f => (ns.length ? ns.filter(f).length / ns.length : 0);
    b.careParts = { linked: share(n => (n.inlinks || 0) > 0 && (n.outlinks || 0) > 0), filed: share(n => !!b.folder && under(n.id, b.folder)), tagged: share(n => (n.tags || []).length > 0), recent: share(n => !host.isStale(n)), mapped: share(n => b.listed(n)) };
    const parts = Object.values(b.careParts);
    b.care = ns.length ? parts.reduce((s, v) => s + v, 0) / parts.length : 0;
    b.careStep = careStep(b.care);
  }

  // links between buildings: paths, and the notes that join several buildings (yard features)
  const reach = new Map(), pathCount = new Map();
  for (const l of data.links || []) {
    if (l.kind !== "link") continue;
    const a = buildingOf.get(l.source), c = buildingOf.get(l.target);
    if (!a || !c) continue;
    for (const [n, other] of [[l.source, c], [l.target, a]]) { if (!reach.has(n)) reach.set(n, new Set([buildingOf.get(n).id])); reach.get(n).add(other.id); }
    if (a !== c) { const k = [a.id, c.id].sort().join("|"); pathCount.set(k, (pathCount.get(k) || 0) + 1); }
  }
  const most = Math.max(1, ...pathCount.values());
  const paths = [...pathCount].map(([k, links]) => { const [a, b] = k.split("|"); return { a, b, links, worn: links / most }; }).sort((x, y) => y.links - x.links || (x.a + x.b).localeCompare(y.a + y.b));
  const featureMax = clamp(Math.round(Math.sqrt(housed.length)), 3, 24);
  const joining = [...reach].filter(([, s]) => s.size >= 2).map(([id, s]) => ({ id, name: byId.get(id).name, joins: s.size, buildings: [...s].sort(), links: (byId.get(id).inlinks || 0) + (byId.get(id).outlinks || 0) }))
    .sort((x, y) => y.joins - x.joins || y.links - x.links || x.name.localeCompare(y.name));
  const features = joining.slice(0, featureMax).map((f, i) => ({ ...f, kind: FEATURES[Math.min(f.joins - 2, FEATURES.length - 1)], centre: i === 0 }));

  // gaps: the analysis's ranked topic gaps (VGEngine.rankGaps), as the two buildings their topics live in, best first
  const clusterHome = new Map();
  { const votes = new Map(); for (const n of housed) { if (n.cluster == null || n.cluster < 0) continue; const b = buildingOf.get(n.id); if (!b) continue; const k = n.cluster; if (!votes.has(k)) votes.set(k, new Map()); votes.get(k).set(b.id, (votes.get(k).get(b.id) || 0) + 1); }
    for (const [k, v] of votes) clusterHome.set(k, [...v].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0][0]); }
  const gapSeen = new Set(), gaps = [];
  (data.gaps || []).forEach((g, rank) => { const a = clusterHome.get(g.a), b = clusterHome.get(g.b); if (!a || !b || a === b) return;
    const k = [a, b].sort().join("|"); if (gapSeen.has(k)) return; gapSeen.add(k);
    gaps.push({ a, b, rank, links: g.links || 0, comentions: g.comentions || 0, usual: g.usual || 0, suggest: g.suggest || [], path: pathCount.get(k) || 0 }); });

  // litter: one per problem the analysis reports, at the building of the note it is about (the notice board for the Inbox)
  const litter = [];
  const drop = (key, note, b, fix, other) => {
    const t = LITTER[key];
    if (!t) missing.add(`litter:${key}`);
    const action = fix || (t && t.action) || null;
    if (!action) missing.add(`fix:${key}`);
    litter.push({ id: `${key}|${note}${other ? "|" + other : ""}`, key, note, other: other || null, building: b ? b.id : null, sprite: t ? t.sprite : LITTER_DEFAULT, fix: action });
  };
  for (const b of buildings) for (const n of b.notes) {
    if (b.door && n.id === b.door.id) continue;
    for (const p of host.problems(n) || []) drop(p.key, n.id, b, p.fix);
    if (!n.moc && !(n.tags || []).length) drop("untagged", n.id, b);
  }
  for (const p of board) drop("inbox", p.id, null);
  for (const [a, c] of data.near_dupes || []) if (byId.has(a) && byId.has(c)) drop("duplicate", a, buildingOf.get(a) || null, null, c);

  // residents: one per person note, spending time where the notes that name them live (more where they come up lately)
  const haunt = new Map();
  for (const l of data.links || []) { if (l.kind !== "person") continue; const p = byId.get(l.source), t = byId.get(l.target); if (!p || !p.person || !t) continue;
    const b = buildingOf.get(t.id); if (!b) continue; if (!haunt.has(p.id)) haunt.set(p.id, new Map()); const m = haunt.get(p.id); m.set(b.id, (m.get(b.id) || 0) + 1 + (t.recent || 0)); }
  const residents = nodes.filter(n => n.person).map(n => {
    const m = haunt.get(n.id) || new Map(), total = [...m.values()].reduce((s, v) => s + v, 0);
    const haunts = [...m].map(([building, w]) => ({ building, share: w / total })).sort((x, y) => y.share - x.share || x.building.localeCompare(y.building));
    return { id: n.id, name: n.name, look: { hair: pick(LOOKS.hair, n.name + "|hair"), coat: pick(LOOKS.coat, n.name + "|coat"), colour: pick(LOOKS.colour, n.name + "|colour") }, haunts, home: haunts[0] ? haunts[0].building : null };
  });
  // chats: two residents named in the same note this week (edited CHAT_DAYS ago or less), most shared notes first
  const namedIn = new Map();
  for (const l of data.links || []) { if (l.kind !== "person") continue; const p = byId.get(l.source), t = byId.get(l.target); if (!p || !p.person || !t || (t.age || 0) > CHAT_DAYS) continue;
    if (!namedIn.has(t.id)) namedIn.set(t.id, new Set()); namedIn.get(t.id).add(p.id); }
  const shared = new Map();
  for (const who of namedIn.values()) { const list = [...who].sort(); for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const k = list[i] + "|" + list[j]; shared.set(k, (shared.get(k) || 0) + 1); } }
  const chats = [...shared].map(([k, notes]) => { const [a, b] = k.split("|"); return { a, b, notes }; }).sort((x, y) => y.notes - x.notes || (x.a + x.b).localeCompare(y.a + y.b));
  // requests: what a resident needs, best first by HQ's To review order; one bubble a resident, REQUESTS_MAX at most
  const requests = [];
  if (Array.isArray(host.toReview) && Array.isArray(host.people)) {
    const rank = new Map(host.toReview.map((it, i) => [it.key, i])), here = new Set(residents.map(r => r.id));
    const asks = host.people.filter(p => here.has(p.id)).flatMap(p => (p.items || []).filter(it => rank.has(it.key)).map(it => ({ resident: p.id, it, at: rank.get(it.key) }))).sort((x, y) => x.at - y.at);
    const busy = new Set(), used = new Set();
    for (const a of asks) { if (requests.length >= REQUESTS_MAX) break; if (busy.has(a.resident) || used.has(a.it.key)) continue; busy.add(a.resident); used.add(a.it.key);
      requests.push({ resident: a.resident, key: a.it.key, kind: a.it.kind, title: a.it.title || a.it.text || "", note: (a.it.ids || [])[0] || a.it.path || null, action: a.it.kind, rank: a.at }); }
  }

  const yards = layout(buildings, pathCount);
  buildings.forEach(placeWindows);
  const notes = buildings.reduce((s, b) => s + b.notes.filter(n => !n.moc).length, 0);
  const care = notes ? buildings.reduce((s, b) => s + b.care * b.notes.filter(n => !n.moc).length, 0) / notes : 0;
  const lit = buildings.reduce((s, b) => s + b.windows.filter(w => w.state === "week" || w.state === "month").length, 0);
  const out = {
    buildings: buildings.map(({ notes: _n, words: w, courtyard: _c, listed: _l, ...b }) => ({ ...b, words: w })),
    yards, features, featuresMore: Math.max(0, joining.length - features.length), paths, gaps, litter, board, residents, chats, requests, week: host.week || null, weather: weatherOf(host.week, rules),
    missing: [...missing].sort(), care, floorUnit: unit,
    stat: `${plural(buildings.length, "building")} · ${lit} lit windows · ${litter.length} litter · care ${Math.round(care * 100)}%`,
  };
  return out;
}

// Windows in reading order, filling the floors from the ground up; when there are more notes than bays, a bay holds
// several (the scene shows how many). Bays on a floor are shared out evenly, so no bay is left empty while another holds two more.
function placeWindows(b) {
  const list = b.windows, perFloor = Math.max(1, Math.ceil(list.length / b.floors));
  list.forEach((w, i) => { w.floor = Math.floor(i / perFloor); const on = Math.min(perFloor, list.length - w.floor * perFloor); w.bay = Math.floor((i % perFloor) * b.width / on); });
}
// A yard's buildings share YARD_BAYS (less ARCH_BAYS for each archway): past it the widest narrows by a bay, until it fits
// or every building is at its least. A narrowed building loses floors by the same rule as shapeFor (never more than TALLER
// floors over its bays), so a crowded yard has lower blocks, not towers.
export function fitYard(list, arches = 0) {
  const room = YARD_BAYS - arches * ARCH_BAYS, used = () => list.reduce((s, b) => s + b.width + 1, 0);
  while (used() > room) { const wide = list.filter(b => b.width > MIN_WIDTH).sort((a, b) => b.width - a.width || a.id.localeCompare(b.id))[0]; if (!wide) break; wide.width--; }
  for (const b of list) b.floors = Math.min(b.floors, b.width + TALLER);
}

// ---- layout: which yard each building stands around, and where ----------------------------------------------------------
// Up to YARD_MAX buildings share a yard. More split into yards of about equal size, joining first the buildings with the
// most links between them. In a yard the biggest stand along the back, the rest down the left and right sides.
function layout(buildings, pathCount) {
  const n = buildings.length;
  let groups = buildings.map(b => [b]);
  if (n > YARD_MAX) {
    const k = Math.ceil(n / YARD_MAX), cap = Math.max(3, Math.ceil(n / k));
    const w = (a, b) => pathCount.get([a.id, b.id].sort().join("|")) || 0;
    const between = (g, h) => g.reduce((s, a) => s + h.reduce((t, b) => t + w(a, b), 0), 0) / (g.length * h.length);
    while (groups.length > k) {
      let best = null;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        if (groups[i].length + groups[j].length > cap) continue;
        const s = between(groups[i], groups[j]); if (s > 0 && (!best || s > best.s)) best = { i, j, s };
      }
      if (!best) break;
      groups[best.i] = groups[best.i].concat(groups[best.j]); groups.splice(best.j, 1);
    }
    // what links could not join: packed into yards, largest first, never past YARD_MAX
    if (groups.length > k) {
      const bins = [];
      for (const g of groups.sort((a, b) => b.length - a.length)) { const bin = bins.filter(x => x.length + g.length <= cap).sort((a, b) => a.length - b.length)[0] || bins.find(x => x.length + g.length <= YARD_MAX);
        if (bin) bin.push(...g); else bins.push(g.slice()); }
      groups = bins;
    }
  } else groups = n ? [buildings.slice()] : [];
  const size = b => b.windows.length;
  let ox = 0;
  groups.sort((a, b) => b.length - a.length || a[0].id.localeCompare(b[0].id));
  groups.forEach((g, yi) => fitYard(g, (yi > 0 ? 1 : 0) + (yi < groups.length - 1 ? 1 : 0)));
  return groups.map((g, yi) => {
    const list = g.slice().sort((a, b) => size(b) - size(a) || a.id.localeCompare(b.id));
    const backN = list.length <= 2 ? list.length : Math.ceil(list.length / 3), back = list.slice(0, backN), sides = [[], []];
    list.slice(backN).forEach((b, i) => sides[i % 2].push(b));
    const len = b => b.width * BAY, inner = DEPTH + GAP;
    let x = inner; for (const b of back) { b.rect = { x: ox + x, y: 0, w: len(b), h: DEPTH }; b.side = "back"; x += len(b) + GAP; }
    const right = Math.max(x, inner + YARD_MIN + GAP);
    let yl = inner, yr = inner;
    for (const b of sides[0]) { b.rect = { x: ox, y: yl, w: DEPTH, h: len(b) }; b.side = "left"; yl += len(b) + GAP; }
    for (const b of sides[1]) { b.rect = { x: ox + right, y: yr, w: DEPTH, h: len(b) }; b.side = "right"; yr += len(b) + GAP; }
    g.forEach(b => { b.yard = yi; });
    const w = right + DEPTH, h = Math.max(yl, yr, inner + YARD_MIN + GAP);
    const yard = { id: yi, buildings: list.map(b => b.id), rect: { x: ox, y: 0, w, h }, floor: { x: ox + inner, y: inner, w: right - inner - GAP, h: h - inner - GAP } };
    ox += w + 2 * GAP;
    return yard;
  });
}
