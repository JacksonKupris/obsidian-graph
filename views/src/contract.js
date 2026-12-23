// The host contract, one copy. A host (the Obsidian plugin, the dev page) calls
// mountViews(el, { view, data, inputs, onOpen, onAction, theme }).
// The data shape is owned by the plugin (its engine writes it); DATA_SHAPE is what these views read of it, and
// tests/test_contract.js fails when fixtures/sample-graph.json stops matching, so a change on either side shows up here.
// inputs are what one view needs beyond the data: something the plugin computes (the fold) or holds (the scan, the selection).

export const DATA_SHAPE = {
  top: { nodes: "array", links: "array", clusters: "array", wanted: "array" },
  node: { id: "string", name: "string", cluster: "number", folder: "string", inlinks: "number", outlinks: "number", words: "number" },
  link: { source: "string", target: "string", kind: "string" },
  cluster: { id: "number", name: "string", label: "string", size: "number" },
  // the journals as one strand (Genome fold): a day each, the notes each day names as indexes into ids
  strand: { days: "array", paths: "array", ids: "array", rows: "array" },
};
// Optional on a node: record, true when it is meant to stay as written and so never goes stale (a note named for a day, when absent); taskAge, the days its oldest open task has waited (the Heat clock's Waiting dial; the note's age when absent).
// Optional on data: rhythm, { [clusterId]: { wd: 7 counts (Monday first), mo: 12 counts (January first) } }, the Heat clock's week and year dials.
// inputs.fold (Genome fold): the plugin's VGScience.genomeFold(data.strand.rows), with its grade. X is a point a day.
export const FOLD_SHAPE = { n: "number", X: "array", stress: "number", grade: "string", domains: "array", loops: "array" };
// inputs.scan (Cas9): the Guide scan's result. notes: [{ path, hits }] (hits 0 is a look-alike). ids, when given, is the
// scan's scope (the notes in its folder or tag); where says that scope in words. No scan yet: leave it out.
export const SCAN_SHAPE = { guide: "string", where: "string", notes: "array" };
// inputs.web (Food web): the plugin's VGScience.webForViews. level[i] is the trophic height of ids[i]; edges are [from, to] indexes into ids
// (from links to, so rests on, to); stats are the web's figures.
export const WEB_SHAPE = { ids: "array", level: "array", edges: "array", stats: "object" };
// inputs.subway (Subway): the host's flat map. lines name their stops in track order; every stop has a station with its place seen from above.
export const SUBWAY_SHAPE = { lines: "array", stations: "array" };
// inputs.weather (Weather): how busy each topic is against its usual, as air pressure over the host's flat map. field.at holds the pressure
// row by row (w a row, h rows, cell apart, from x0 y0), iso its contour lines, wind a coarser grid of [u, v] pairs. All in the map's units.
export const WEATHER_SHAPE = { topics: "array", fronts: "array", field: "object", iso: "array", wind: "object", notes: "array" };
// inputs.brain (Neural): the host's anatomy of the vault, in units of the brain's front-to-back half length, y downward. ids and
// at (one [x, y, z] each) place the notes, captions name a lobe's topic, surface is the folded surface as grids of points.
// spikes, if the host has them, is a loop of pulses: { ms, shots: [[from, to, left at, arrives at, inhibitory]] } in order of
// leaving, from and to being places in ids.
export const BRAIN_SHAPE = { ids: "array", at: "array", captions: "array", surface: "array" };
export const THEME_TOKENS = ["bg", "fg", "muted", "accent", "warn", "palette"];

const typeOf = v => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
const part = (out, label, v, shape) => {
  for (const [k, t] of Object.entries(shape)) if (typeOf(v[k]) !== t) out.push(`${label}.${k} should be ${t}, is ${typeOf(v[k])}`);
};

// Returns a list of problems (empty when the data is usable). Never throws, so a host can show them.
export function check(data) {
  const out = [];
  if (!data || typeof data !== "object") return ["data is not an object"];
  part(out, "data", data, DATA_SHAPE.top);
  if (out.length) return out;
  if (data.nodes[0]) part(out, "nodes[0]", data.nodes[0], DATA_SHAPE.node);
  if (data.links[0]) part(out, "links[0]", data.links[0], DATA_SHAPE.link);
  if (data.clusters[0]) part(out, "clusters[0]", data.clusters[0], DATA_SHAPE.cluster);
  // a link ends on a note, or (kind "wanted") on a note that does not exist yet, listed in data.wanted
  const ids = new Set(data.nodes.map(n => n.id));
  for (const w of data.wanted) ids.add(w.id);
  const dangling = data.links.filter(l => !ids.has(l.source) || !ids.has(l.target)).length;
  if (dangling) out.push(`${dangling} links point at a note that is in neither nodes nor wanted`);
  return out;
}

// an input that names notes, none of which the data holds, was made from other data
const noneOf = (data, ids) => { const own = new Set(data.nodes.map(n => n.id)); return ids.length > 0 && !ids.some(id => own.has(id)); };

const BODY_TYPES = ["star", "planet", "binary", "blackhole", "repulsor"];

// What one view needs on top of check(data). Same rule: a list of problems, never a throw.
export function checkInputs(view, data, inputs) {
  const out = [], inp = inputs || {};
  if (view === "courtyard") {
    // the courtyard is drawn from its model (courtyard/model.js), which the host makes with its own rules
    const m = inp.model;
    if (typeOf(m) !== "object") return [`inputs.model should be object (courtyardModel's answer), is ${typeOf(m)}`];
    for (const k of ["buildings", "yards", "litter", "features", "paths", "board"]) if (typeOf(m[k]) !== "array") out.push(`inputs.model.${k} should be array, is ${typeOf(m[k])}`);
    if (!out.length && m.buildings.length && !m.yards.length) out.push("inputs.model has buildings but no yards");
  }
  if (view === "genome") {
    const s = data && data.strand;
    if (typeOf(s) !== "object") return [`data.strand should be object, is ${typeOf(s)}`];
    part(out, "data.strand", s, DATA_SHAPE.strand);
    if (typeOf(inp.fold) !== "object") return out.concat(`inputs.fold should be object, is ${typeOf(inp.fold)}`);
    part(out, "inputs.fold", inp.fold, FOLD_SHAPE);
    if (out.length) return out;
    const f = inp.fold;
    if (s.rows.length !== s.days.length || s.paths.length !== s.days.length) out.push(`data.strand has ${s.days.length} days, ${s.rows.length} rows and ${s.paths.length} paths: they should be the same number`);
    if (f.n !== s.days.length || f.X.length !== f.n) out.push(`inputs.fold is for ${f.n} days (${f.X.length} points) and data.strand has ${s.days.length}: the fold is from other data`);
    const bad = f.loops.filter(l => !(l.a >= 0 && l.a < f.n && l.b >= 0 && l.b < f.n && typeof l.count === "number")).length;
    if (bad) out.push(`${bad} of inputs.fold.loops don't name two days of the strand and a count`);
  }
  if (view === "neural") {
    if (typeOf(inp.brain) !== "object") return out.concat(`inputs.brain should be object, is ${typeOf(inp.brain)}`);
    part(out, "inputs.brain", inp.brain, BRAIN_SHAPE);
    if (out.length) return out;
    const b = inp.brain;
    if (b.at.length !== b.ids.length) out.push(`inputs.brain has ${b.ids.length} ids and ${b.at.length} places: they should be the same`);
    const bad = b.surface.filter(g => !(g && g.p && g.f && g.l && g.p.length === (g.lat + 1) * (g.lon + 1) * 3)).length;
    if (bad) out.push(`${bad} of inputs.brain.surface aren't grids of points`);
    if (b.spikes != null && !(b.spikes.ms > 0 && Array.isArray(b.spikes.shots))) out.push("inputs.brain.spikes should be { ms, shots }");
    if (noneOf(data, b.ids)) out.push("inputs.brain names no note that is in data.nodes: it is from other data");
    if (out.length) return out;
  }
  if (view === "foodweb") {
    if (typeOf(inp.web) !== "object") return out.concat(`inputs.web should be object, is ${typeOf(inp.web)}`);
    part(out, "inputs.web", inp.web, WEB_SHAPE);
    if (out.length) return out;
    const w = inp.web;
    if (w.level.length !== w.ids.length) out.push(`inputs.web has ${w.ids.length} ids and ${w.level.length} levels: they should be the same`);
    const bad = w.edges.filter(e => !(e[0] >= 0 && e[0] < w.ids.length && e[1] >= 0 && e[1] < w.ids.length)).length;
    if (bad) out.push(`${bad} of inputs.web.edges don't name two of its ids`);
    if (noneOf(data, w.ids)) out.push("inputs.web names no note that is in data.nodes: it is from other data");
    for (const k of ["mean", "maxLevel", "incoherence"]) if (typeof w.stats[k] !== "number") out.push(`inputs.web.stats.${k} should be number, is ${typeOf(w.stats[k])}`);
    if (out.length) return out;
  }
  if (view === "weather") {
    const w = inp.weather;
    if (typeOf(w) !== "object") return out.concat(`inputs.weather should be object, is ${typeOf(w)}`);
    part(out, "inputs.weather", w, WEATHER_SHAPE);
    if (out.length) return out;
    for (const [name, at, per] of [["field", w.field.at, 1], ["wind", w.wind.uv, 2]]) {
      const { w: across, h: down } = w[name];
      if (!Array.isArray(at) || !(across > 1) || !(down > 1) || at.length !== across * down * per) out.push(`inputs.weather.${name} should hold ${per === 1 ? "one number" : "two numbers"} for each place of its w by h grid`);
    }
    if (w.topics.some(t => typeof t.name !== "string" || [t.x, t.y, t.a].some(v => !Number.isFinite(v)))) out.push("inputs.weather.topics[] should be { c: number, name: string, x: number, y: number, a: number, ratio: number, storm: boolean }");
    const known = new Set(w.topics.map(t => t.c)), lost = w.fronts.filter(f => !known.has(f.a) || !known.has(f.b)).length;
    if (lost) out.push(`${lost} fronts of inputs.weather name a topic that is not in its topics`);
    if (noneOf(data, w.notes.map(n => n.id))) out.push("inputs.weather names no note that is in data.nodes: it is from other data");
  }
  if (view === "subway") {
    if (typeOf(inp.subway) !== "object") return out.concat(`inputs.subway should be object, is ${typeOf(inp.subway)}`);
    part(out, "inputs.subway", inp.subway, SUBWAY_SHAPE);
    if (typeOf(inp.subway.lines) !== "array" || typeOf(inp.subway.stations) !== "array") return out;
    if (inp.subway.lines.some(l => typeof l.name !== "string" || !Array.isArray(l.stops))) return out.concat("inputs.subway.lines[] should be { c: number, name: string, stops: array }");
    const at = new Set(inp.subway.stations.filter(s => typeof s.x === "number" && typeof s.y === "number").map(s => s.id));
    const lost = inp.subway.lines.flatMap(l => l.stops).filter(id => !at.has(id)).length;
    if (lost) out.push(`${lost} stops of inputs.subway have no station with an x and a y`);
    if (noneOf(data, inp.subway.stations.map(s => s.id))) out.push("inputs.subway has no station that is in data.nodes: it is from other data");
  }
  if (view === "cas9" && inp.scan != null) {
    if (typeOf(inp.scan) !== "object") return [`inputs.scan should be object, is ${typeOf(inp.scan)}`];
    part(out, "inputs.scan", inp.scan, SCAN_SHAPE);
    if (inp.scan.ids !== undefined && !Array.isArray(inp.scan.ids)) out.push(`inputs.scan.ids should be array, is ${typeOf(inp.scan.ids)}`);
    if (!out.length && inp.scan.notes[0] && (typeof inp.scan.notes[0].path !== "string" || typeof inp.scan.notes[0].hits !== "number")) out.push("inputs.scan.notes[0] should be { path: string, hits: number }");
  }
  if (view === "cosmos") {
    if (inp.bodies != null && !Array.isArray(inp.bodies)) out.push(`inputs.bodies should be array, is ${typeOf(inp.bodies)}`);
    else if (inp.bodies) {
      const three = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
      const bad = inp.bodies.filter(b => !b || typeof b.id !== "string" || !BODY_TYPES.includes(b.type)).length;
      const lost = inp.bodies.filter(b => b && b.orbit && !(three(b.orbit.p) && three(b.orbit.v))).length;
      if (lost) out.push(`${lost} of inputs.bodies has an orbit that should be { parent: a body's id or null, p: [x, y, z], v: [x, y, z] }`);
      if (bad) out.push(`${bad} of inputs.bodies should be { id: string, type: ${BODY_TYPES.join(" | ")}, target }`);
    }
    if (inp.kept != null && !Array.isArray(inp.kept)) out.push(`inputs.kept should be array, is ${typeOf(inp.kept)}`);
  }
  if (inp.night != null && typeof inp.night !== "boolean") out.push(`inputs.night should be boolean, is ${typeOf(inp.night)}`);
  if (inp.plan != null && typeof inp.plan !== "string") out.push(`inputs.plan should be string, is ${typeOf(inp.plan)}`);
  if (inp.hour != null && typeof inp.hour !== "number") out.push(`inputs.hour should be number, is ${typeOf(inp.hour)}`);
  if (inp.selected != null && typeof inp.selected !== "string") out.push(`inputs.selected should be string, is ${typeOf(inp.selected)}`);
  return out;
}

// palette: the plugin's topic colours (its PALETTE), so a note is the same colour here as everywhere else in the plugin
const PALETTE = ["#4385BE", "#879A39", "#DA702C", "#8B7EC8", "#3AA99F", "#D14D41", "#D0A215", "#CE5D97",
  "#205EA6", "#66800B", "#BC5215", "#5E409D", "#24837B", "#AF3029", "#AD8301", "#A02F6F"];
// A host may hand over any CSS colour (color-mix(), oklch()); Three.js reads only the simple ones and warns on every
// frame about the rest. Painting one pixel turns a written-out colour into the #rrggbb the browser would show.
let pen = null;
function plain(c) {
  if (typeof c !== "string" || !c.includes("(") || typeof document === "undefined") return c;
  if (!pen) { const el = document.createElement("canvas"); el.width = el.height = 1; pen = el.getContext("2d", { willReadFrequently: true }); }
  pen.clearRect(0, 0, 1, 1); pen.fillStyle = "#000"; pen.fillStyle = c; pen.fillRect(0, 0, 1, 1);
  return "#" + [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(v => v.toString(16).padStart(2, "0")).join("");
}
// The words of a view that paints its own dark room, whatever the host's theme: light ink on the dark, and the host's colours kept.
export const night = t => ({ ...t, bg: "#05070d", fg: "#e6e9ef", muted: "#9aa3b2" });
export function theme(t) {
  const out = Object.assign({ bg: "#14161a", fg: "#dddddd", muted: "#8a8f98", accent: "#6aa9ff", warn: "#f59e0b", palette: PALETTE }, t || {});
  for (const [k, v] of Object.entries(out)) out[k] = Array.isArray(v) ? v.map(plain) : plain(v);
  return out;
}
