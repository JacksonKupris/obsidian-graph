// City: the vault as a town, by day or as a neon city at night. Each topic is a district and each note a building in its
// topic's colour. Height is how much the vault leans on the note (or another measure the person picks), lit windows how recently it was edited, a grey or dark
// building is stale, a yellow crane stands on a note written this week, a beacon on the roof is an open task, the low pale
// hall with a flag is the topic's map, and notes in no topic are stalls in the market at the front. Cars are a district's
// activity. The streets are laid out like a real town's (townplans.js), one plan of several. Pick a building: its links arc to the buildings it joins and everything else dims.
//   data.nodes[]   cluster, inlinks, mentions, bc, recent, words, age, tasks, isolated, moc, born ("2026-11-10": the crane)
//   data.links     the links drawn as arcs from the picked building (every kind but a wanted one), and counted between topics
//                  for the lit streets (streets.js)
//   inputs.selected  the host's selected note · inputs.night  true for the night look · inputs.hour  the hour the day sky shows
//   inputs.plan  the town plan's id (PLANS in townplans.js; the first when missing or unknown)
//   inputs.height  what a building's height shows (HEIGHTS' ids; the first when missing or unknown)
//   onOpen(id)     a note · onAction("graph") when there are too few notes to build a city
//   onAction("look", { night, plan, height })  the person pressed Night, Day, Plan or Height: the host keeps all three and mounts the view again
import { Mesh, InstancedMesh, ExtrudeGeometry, Shape, Vector2, Vector3, BoxGeometry, ConeGeometry, SphereGeometry, CylinderGeometry, IcosahedronGeometry, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial, CanvasTexture, RepeatWrapping, SRGBColorSpace, NearestFilter, Matrix4, Color } from "three";
import { importanceOf, activityOf, staleOf, staleWords, special, hash } from "../notes.js";
import { districtsOf, scatter } from "../districts.js";
import { PITCH, PLANS, planOf, townPlan, turn, inPoly, offLine, along } from "../townplans.js";
import { plural, clip } from "../text.js";
import { sparks } from "../models/parts.js";
import { surface } from "../surfaces.js";
import { landscape } from "../terrain.js";
import { tag } from "../veil.js";
import { crossings, streetGraph } from "../streets.js";

export { PITCH };
// how a note's tower is lit: 0 dark (stale), 1 dim, 2 busy
export const litLevel = (n, active, stale) => (stale(n) ? 0 : active(n) > 0.3 ? 2 : 1);

const STALL = 1.7;   // from one stall to the next
// the furthest forward anything of the town reaches within `half` of its middle line (its streets by their near edge)
function reachOf(town, half) {
  let reach = 0;
  const walk = (pts, pad, shut) => pts.forEach(([x, z], i) => {
    const [u, v] = pts[i + 1] || (shut ? pts[0] : pts[i]), steps = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 0.5));
    for (let k = 0; k < steps; k++) if (Math.abs(x + ((u - x) * k) / steps) <= half) reach = Math.max(reach, z + ((v - z) * k) / steps + pad);
  });
  for (const a of [...town.blocks, ...town.water, ...town.greens]) walk(a.poly, 0, true);
  for (const r of town.roads) walk(r.pts, r.w / 2);
  return reach;
}
// What a building's height can show. Area on the ground stays the note's length; height goes by the square root of the
// value, so a note with a quarter as much still stands half as tall and small notes don't vanish.
export const HEIGHTS = [
  { id: "reliance", name: "Reliance", tall: "a note everything else leans on", about: "how much the vault leans on it: links in, mentions in daily notes, how much runs through it and recent mentions" },
  { id: "links", name: "Links in", value: n => n.inlinks || 0, text: v => `${plural(v, "link")} in`, tall: "a note many others link to", about: "the number of notes that link to it" },
  { id: "words", name: "Length", value: n => n.words || 0, text: v => plural(v, "word"), tall: "a long note", about: "the number of words in the note" },
  { id: "age", name: "Days untouched", value: n => n.age || 0, text: v => `${plural(v, "day")} untouched`, tall: "a note nobody has edited for a long time", about: "the days since the note was last edited" },
];
const heightOf = id => HEIGHTS.find(h => h.id === id) || HEIGHTS[0];

// Where everything stands. Pure (no GPU), so tests check it.
//   plan (the id used) · town (what townPlan laid out: blocks, roads, water, greens, monument)
//   scale { id, name, ticks: [{ h, text }] }: the height of the biggest value and of a quarter of it, in words
//   towers [{ n, x, z, a (the way it faces), w, h, kind: "tower"|"hall"|"stall", d (district index, -1 for a stall), level }]
//   fresh [id]  the towers written in the week before `now`, newest first, at most 15
//   districts [{ cluster, name, notes, moc, x, z (its middle), nameAt, cars }]
//   front (z of the first row of stalls) · market { x, z, w, deep, notes } or null · landmarks [id] (the three tallest)
export function cityLayout(data, { now = Date.now(), plan, height } = {}) {
  const by = heightOf(height), measure = by.value || importanceOf(data.nodes);
  // reliance is already a share of the vault's most (0 to 1); a counted thing is divided by the biggest count
  const most = by.value ? Math.max(1, ...data.nodes.filter(n => !special(n)).map(measure)) : 1, tallAt = v => 0.9 + 9 * Math.sqrt(Math.max(0, v / most));
  const top = by.value ? most : Math.max(0, ...data.nodes.filter(n => !special(n)).map(measure)), part = by.value ? Math.round(top / 4) : top / 4;
  const scale = { id: by.id, name: by.name, ticks: [{ h: tallAt(top), text: by.text ? by.text(top) : "most relied on" }, { h: tallAt(part), text: by.text ? by.text(part) : "a quarter as much" }] };
  const active = activityOf(data.nodes), stale = staleOf(data);
  const ds = districtsOf(data), town = townPlan(plan, ds.map(d => ({ n: d.notes.length, hall: !!d.moc }))), towers = [], placed = new Set();
  ds.forEach((d, i) => {
    const block = town.blocks[i];
    [d.x, d.z] = block.centre; d.nameAt = block.nameAt;
    // the most relied-on notes take the plan's best lots, so each district has a skyline with a peak
    d.notes.forEach((n, j) => {
      const side = Math.max(0.7, Math.min(1.8, 0.35 + Math.log1p(n.words || 0) * 0.2)), h = tallAt(measure(n));
      towers.push({ n, ...block.lots[j], w: side, h, kind: "tower", d: i, level: litLevel(n, active, stale) }); placed.add(n.id);
    });
    // the topic's map: a low town hall on the spot the plan keeps for it
    if (d.moc) { towers.push({ n: d.moc, ...block.hall, w: 1.4, h: 1.1, kind: "hall", d: i, level: 2 }); placed.add(d.moc.id); }
    d.cars = Math.round(2 + 10 * Math.min(1, d.notes.reduce((s, n) => s + active(n), 0) / 6));
  });
  // the notes in no district stand in a market in front of the town: tidy rows, in an order set by their names
  const loose = data.nodes.filter(n => !special(n) && !placed.has(n.id)).sort((a, b) => hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : 1));
  const across = Math.max(town.bounds.x[1] - town.bounds.x[0], 12);
  const perRow = Math.max(1, Math.min(Math.floor((across - 2) / STALL), Math.max(8, Math.ceil(Math.sqrt(loose.length * 6))))), lines = Math.ceil(loose.length / perRow);
  const wide = Math.min(across, Math.min(perRow, loose.length) * STALL + 0.4);
  const front = reachOf(town, wide / 2 + 1.5) + 3;   // just past what the town builds where the market will stand
  loose.forEach((n, j) => {
    const line = Math.floor(j / perRow), inLine = Math.min(perRow, loose.length - line * perRow);
    towers.push({ n, x: (j % perRow - (inLine - 1) / 2) * STALL, z: front + line * STALL, a: 0, w: 0.7, h: 0.8, kind: "stall", d: -1, level: 1 });
  });
  const market = loose.length ? { x: 0, z: front + ((lines - 1) * STALL) / 2, w: wide, deep: lines * STALL + 0.8, notes: loose.length } : null;
  // the notes written in the last week, newest first, at most 15: the ones a look may mark as new (the cranes)
  const week = now - 7 * 864e5, bornAt = t => (typeof t.n.born === "string" ? Date.parse(t.n.born) : NaN);
  const fresh = towers.filter(t => t.kind === "tower" && bornAt(t) >= week).sort((a, b) => bornAt(b) - bornAt(a)).slice(0, 15).map(t => t.n.id);
  // the three tallest buildings, which the view names
  const landmarks = towers.filter(t => t.kind === "tower").sort((a, b) => b.h - a.h || (a.n.id < b.n.id ? -1 : 1)).slice(0, 3).map(t => t.n.id);
  return { plan: planOf(plan).id, scale, town, towers, districts: ds, front, fresh, landmarks, market, bounds: { x: [-across / 2, across / 2], z: [town.bounds.z[0], Math.max(town.bounds.z[1], market ? market.z + market.deep / 2 + 0.5 : front)] } };
}

// things looked up by where they are: each is filed under every cell of a coarse grid its box touches
function grid(cell = 3) {
  const cells = new Map(), key = (i, j) => i * 4096 + j, at = v => Math.floor(v / cell);
  return {
    add(item, x0, z0, x1 = x0, z1 = z0) { for (let i = at(x0); i <= at(x1); i++) for (let j = at(z0); j <= at(z1); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(item); } },
    near: (x, z) => cells.get(key(at(x), at(z))) || [],
  };
}
// what stands on the ground, so that small things (trees, parked cars, lamps) are only put where there is room
function groundOf(L) {
  const houses = grid(), streets = grid();
  for (const t of L.towers) houses.add(t, t.x - 3, t.z - 3, t.x + 3, t.z + 3);
  L.town.roads.forEach(r => r.pts.slice(1).forEach(([x, z], i) => { const [u, v] = r.pts[i], pad = r.w / 2 + 2; streets.add({ road: r, seg: [[u, v], [x, z]] }, Math.min(x, u) - pad, Math.min(z, v) - pad, Math.max(x, u) + pad, Math.max(z, v) + pad); }));
  // is (x, z) within `room` of a building's walls?
  const built = (x, z, room = 0) => houses.near(x, z).some(t => { const [lx, lz] = turn(0, 0, -t.a, x - t.x, z - t.z); return Math.abs(lx) < t.w / 2 + room && Math.abs(lz) < t.w / 2 + room; });
  const onStreet = (x, z, room = 0, but = null) => streets.near(x, z).some(s => s.road !== but && offLine(s.seg, x, z) < s.road.w / 2 + room);
  const wet = (x, z) => L.town.water.some(w => inPoly(w.poly, x, z));
  const named = (x, z) => L.districts.some(d => Math.hypot(x - d.nameAt[0], z - d.nameAt[2]) < 1.4);
  return { built, onStreet, wet, named };
}
// level slabs of the given outlines, from `floor` up to `top`, as one shape
function slab(polys, top, floor = -0.17) {
  const shapes = polys.map(p => new Shape(p.map(([x, z]) => new Vector2(x, -z))));
  return new ExtrudeGeometry(shapes, { depth: top - floor, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, floor, 0);
}
// a thin strip from one point to the next, as [x, z, long, wide, turn]; `over` makes strips meet at corners
const strip = ([ax, az], [bx, bz], wide, over = 0) => [(ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) + over, wide, Math.atan2(az - bz, bx - ax)];

// a sheet of windows, 8 x 8 to the tile: lit ones coloured, the rest a dim pane; a tower tiles it by its size
// `colour` is the wall and its panes, `shine` only the lit windows, `gloss` how rough each part is (glass catches the sky)
function windows(lit, sheet) {
  const sheetOf = (ground, pane) => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"); g.scale(2, 2); g.fillStyle = ground;   // laid out on 128, painted at 256 g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const h = (hash(`${lit}:${x}:${y}`) % 1000) / 1000, on = h < lit;
      pane(g, on, h, x, y);
    }
    const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
    return t;
  };
  const glass = (g, x, y) => g.fillRect(x * 16 + 3, y * 16 + 3, 10, 11), shade = (h) => 0.55 + 0.45 * (h / lit);
  const colour = sheetOf(sheet.wall, (g, on, h, x, y) => {
    g.fillStyle = on ? sheet.lit[(x + y * 3) % sheet.lit.length] : sheet.pane; g.globalAlpha = on ? shade(h) : 0.75; glass(g, x, y);
    g.globalAlpha = 0.28; g.fillStyle = "#000"; g.fillRect(x * 16 + 3, y * 16 + 2, 10, 1); g.fillStyle = "#fff"; g.fillRect(x * 16 + 2, y * 16 + 14, 12, 1);   // the reveal above and the sill below
    // the frame in the wall's own shade, the ledge between floors, and the grain of the wall
    g.globalAlpha = 0.85; g.fillStyle = sheet.wall; g.fillRect(x * 16 + 7.6, y * 16 + 3, 0.8, 11); g.fillRect(x * 16 + 3, y * 16 + 6.6, 10, 0.8);
    g.globalAlpha = 0.16; g.fillStyle = "#000"; g.fillRect(x * 16, y * 16, 16, 0.8); g.globalAlpha = 0.4; g.fillStyle = "#fff"; g.fillRect(x * 16, y * 16 + 0.8, 16, 0.5);
    for (let k = 0; k < 5; k++) { const speck = hash(`wall:${x}:${y}:${k}`); g.globalAlpha = 0.07; g.fillStyle = k % 2 ? "#000" : "#fff"; g.fillRect(x * 16 + (speck % 15), y * 16 + (k % 2 ? 1.6 : 14.8), 1, 1); }
  });
  const shine = sheetOf("#000", (g, on, h, x, y) => { if (!on) return; g.globalAlpha = shade(h); g.fillStyle = sheet.lit[(x + y * 3) % sheet.lit.length]; glass(g, x, y); });
  const gloss = sheetOf("#e8e8e8", (g, on, h, x, y) => { g.fillStyle = on ? "#808080" : "#202020"; glass(g, x, y); });
  colour.colorSpace = shine.colorSpace = SRGBColorSpace;
  return { colour, shine, gloss };
}
const mix = (a, b, f) => new Color(a).lerp(new Color(b), f);

// A look is only colour and light. The words, buildings, halls and cranes are the same by day and by night.
const PAINTS = ["#e5e7eb", "#475569", "#b91c1c", "#1d4ed8", "#0f766e"];   // parked cars
const SPIRE = 2.4, HALL = "#e5e7eb", CRANE = "#facc15", GREY = "#5e626d", NIGHT_STALE = "#6b7280";
const DAY = {
  night: false,
  stage: { fog: [55, 135], ambient: 0.45, lit: true, sun: 2.7, around: 0.5, glow: { strength: 0.3, radius: 0.4, threshold: 0.85 } },
  shine: 0.3, road: "#3a3d46", paint: "#c9ccd4", green: "#6f9e55", water: "#4d86ad",
  // the colour of the sky's glow at an hour of the day (night, dawn, day, dusk), and how far the land sinks into the theme behind it
  sky: h => (h < 5 || h >= 21 ? "#4f5fc4" : h < 8 ? "#f9a8d4" : h < 17 ? "#7dd3fc" : "#fb923c"), land: { dim: 0.78, light: 0.15 }, cobble: "#c2b8a3", door: "#4a3428",
  // the sheet is multiplied by the building's colour: a pale wall takes the topic's colour, a pane stays dark, a lit window warm
  sheet: { wall: "#d9dbe3", pane: "#3d4352", lit: ["#ffd977", "#ffe9a8", "#ffc94d"] },
  windows: "#ffd977", stale: { color: GREY, word: "grey" }, beacon: { color: "#ef4444", name: "red" }, stall: "#a8a29e", arc: "#ffd977", lamp: "#ffe2a0", glow: "#fff2b0",
  wall: (c, level) => (level === 0 ? mix(c, GREY, 0.72) : mix(c, "#ffffff", 0.18)),
  cars: ["#f87171", "#fef08a"],   // tail lights one way, headlights the other
  awnings: ["#b91c1c", "#0f766e", "#b45309"], kerb: 0, tint: 0.86,
};
const NIGHT = {
  night: true,
  stage: { fog: [55, 170], ambient: 0.55, lit: true, sun: 0.45, around: 0.25, glow: { strength: 0.55, radius: 0.55, threshold: 0.62 } },
  shine: 1.1, road: "#15151f", paint: "#4b4b66", green: "#1f3d33", water: "#1b3358", land: { dim: 0.85, light: 0.85 }, cobble: "#3b4264", door: "#b98a45",
  sheet: { wall: "#2a2a36", pane: "#3a3a4a", lit: ["#22d3ee", "#f472b6", "#facc15", "#a5f3fc"] },
  routes: true, windows: "#22d3ee", stale: { color: NIGHT_STALE, word: "dark" }, beacon: { color: "#fb7185", name: "pink" }, stall: "#facc15", arc: "#22d3ee", lamp: "#ff9be0", glow: "#e0f2fe",
  wall: (c, level) => mix(c, "#ffffff", level === 0 ? 0.55 : 0.3).multiplyScalar(level === 0 ? 0.5 : 1),
  cars: ["#fb7185", "#e0f2fe"],
  // at night each district is edged in its colour, so the town still reads from above
  awnings: ["#f472b6", "#22d3ee", "#facc15"], kerb: 0.85, tint: 0.7,
};
// a district's name takes its colour, pulled toward the theme's text so it reads on the label in light and dark
export const districtInk = (color, theme) => "#" + mix(color, theme.fg, new Color(theme.bg).getHSL({}).l < 0.5 ? 0.45 : 0.75).getHexString();
const lookOf = inputs => (inputs && inputs.night ? NIGHT : DAY);
const words = (look, plan, old, height) => ({
  stat: s => `${plural(s.towers, "building")} · ${s.fresh} new this week · tallest: ${s.tallest}`,
  plain: `Picture your notes as a town. A tall building is ${height.tall}. Lit windows mean it was edited or named lately; a ${look.stale.word} building has been left alone for a long time. The streets are laid out like ${plan.like}.`,
  about: `Each topic is a district and each note a building in the topic's colour. Height is ${height.about}; the pole beside the town marks the biggest and a quarter of it. Lit windows mean a recent edit or a recent mention; ${look.stale.word} is stale. A lit street runs between two topics whose notes link to each other (all of them at night, one you ask for by day): wider for more links, in one topic's colour and then the other's, from the note on each side that has the most of them. Maps and notes in no topic are not counted. A crane stands on a note written this week, a ${look.beacon.name} beacon is an open task, the pale hall with a flag is the topic's map, a stall on the street is a note in no topic, and the three tallest buildings carry a gold spire and their names.`,
  legend: [{ color: null, text: `tall building = ${height.tall}` }, { color: look.windows, text: "lit windows = edited or named in a daily note lately" }, { color: look.stale.color, text: `${look.stale.word} = ${old}` }, { color: CRANE, text: "crane = new this week" }, { color: look.beacon.color, text: `${look.beacon.name} beacon = an open task` }, { color: HALL, text: "hall = the topic's map" }],
});
export const city = {
  id: "city", name: "City", goal: "See which notes others rely on, and which of those have gone quiet.", hint: "Notes as buildings: tall = relied on, lit = recent, grey or dark = stale; town halls are maps",
  time: true, rise: true, home: { yaw: 0.45, pitch: 0.56, dist: 58, min: 12, max: 140 }, stage: inputs => ({ ...lookOf(inputs).stage, whole: true }),   // every building is a note: none is a stray the camera may leave out
  actions: ["graph", "look"],
  build({ stage, frame, orbit, data, inputs, onOpen, onAction, theme, invalidate }) {
    const look = lookOf(inputs), plan = planOf(inputs.plan), next = PLANS[(PLANS.indexOf(plan) + 1) % PLANS.length], tall = heightOf(inputs.height), taller = HEIGHTS[(HEIGHTS.indexOf(tall) + 1) % HEIGHTS.length], text = words(look, plan, staleWords(data), tall);
    const L = cityLayout(data, { plan: plan.id, height: tall.id }), T = L.towers, own = T.filter(t => t.kind !== "stall");
    if (own.length < 3) {
      const stat = () => plural(T.length, "note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["City needs notes in topics, linked to one another.", `${plural(own.length, "building")} so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(T.map(t => [t.n.id, t])), name = t => t.n.name, add = o => { stage.scene.add(o); return o; };
    const neon = t => (t.kind === "stall" ? look.stall : t.kind === "hall" ? HALL : theme.palette[(t.n.cluster || 0) % theme.palette.length]);
    const nb = new Map(), join = (a, b) => { if (!nb.has(a)) nb.set(a, new Set()); nb.get(a).add(b); };
    for (const l of data.links) if (l.kind !== "wanted" && byId.has(l.source) && byId.has(l.target)) { join(l.source, l.target); join(l.target, l.source); }
    const m4 = new Matrix4(), size = new Vector3();
    // one copy's matrix: sized, turned to face `a`, set down
    const place = (x, y, z, sx, sy, sz, a = 0) => m4.makeRotationY(a).scale(size.set(sx, sy, sz)).setPosition(x, y, z);
    // a point given from a building's middle, in the building's own turn
    const by = (t, lx, y, lz) => { const [x, z] = turn(t.x, t.z, t.a, lx, lz); return [x, y, z]; };

    // a look with a sky stands under the hour's sky on open ground that fades into its haze (kept near the theme's background, so the frame's text still reads)
    const hour = typeof inputs.hour === "number" ? inputs.hour : new Date().getHours(), night = hour < 5 || hour >= 21;
    const darkTheme = new Color(theme.bg).getHSL({}).l < 0.5, glow = look.sky ? look.sky(hour) : null;
    const dim = c => (darkTheme ? mix(c, theme.bg, 0.45) : new Color(c));
    // a look with a bloom but no sky still needs a dark backdrop, or tone mapping lifts the background to grey
    if (!glow && look.stage.glow) stage.sky({ top: "#04060c", haze: "#0e121c" });
    if (glow) {
      stage.sky({ top: mix(theme.bg, glow, darkTheme ? 0 : 0.3), haze: mix(theme.bg, glow, darkTheme ? 0.025 : 0.1), stars: night && darkTheme });
    }
    // the town stands in the shared landscape, sunk towards the sky behind it so the frame's text still reads
    const land = landscape(stage, { core: { x: [L.bounds.x[0] - 1.5, L.bounds.x[1] + 1.5], z: [L.bounds.z[0] - 1.5, L.bounds.z[1] + 1] }, base: glow ? theme.bg : "#0e121c", dim: darkTheme ? look.land.dim : look.land.light });
    add(land.group);

    // each district's ground, tinted with its topic's colour, with the plan's green squares and water on it
    const solid = () => stage.material("matte", "#ffffff");   // lit, taking each instance's colour
    const hue = d => theme.palette[L.districts[d].cluster % theme.palette.length];
    const pads = L.town.blocks.map((b, d) => add(new Mesh(slab([b.poly], 0), surface(stage.material("matte", mix(hue(d), theme.bg, look.tint)), "paving"))));
    const sheet = (list, top, colour, kind, floor) => {
      if (!list.length) return null;
      const mesh = add(new Mesh(slab(list.map(s => s.poly), top, floor), surface(stage.material("matte", colour), kind)));
      mesh.userData.backdrop = true;
      return mesh;
    };
    const greens = sheet(L.town.greens, 0.03, dim(look.green), "grass"), water = sheet(L.town.water, 0.05, dim(look.water), "water");
    const market = L.market || { x: 0, z: L.front, w: 0, deep: 0 };
    const street = add(new Mesh(new BoxGeometry(1, 0.1, 1), surface(stage.material("matte", dim(look.cobble)), "cobble")));
    street.scale.set(market.w, 1, market.deep); street.position.set(market.x, -0.06, market.z); street.visible = !!L.market;
    // the lit kerbs of the night town: a strip along each edge of a district
    const kerbAt = look.kerb ? L.town.blocks.flatMap((b, d) => b.poly.map((p, i) => [...strip(p, b.poly[(i + 1) % b.poly.length], 0.14, 0.1), d])) : [];
    const kerbs = add(new InstancedMesh(new BoxGeometry(1, 0.06, 1), stage.material("light", "#ffffff"), Math.max(kerbAt.length, 1)));
    kerbs.count = kerbAt.length; kerbs.frustumCulled = false; kerbs.userData.backdrop = true;
    const kerbColour = d => new Color(hue(d)).multiplyScalar(look.kerb);
    kerbAt.forEach(([x, z, long, wide, a, d], i) => { kerbs.setMatrixAt(i, place(x, 0.05, z, long, 1, wide, a)); kerbs.setColorAt(i, kerbColour(d)); });
    // the plan's streets, a strip to each stretch, with a dashed line along the middle
    const roadAt = L.town.roads.flatMap(r => r.pts.slice(1).map((p, i) => strip(r.pts[i], p, r.w, r.w * 0.6)));
    const dash = L.town.roads.flatMap(r => { const way = along(r.pts); return Array.from({ length: Math.floor(way.length / 1.2) }, (_, i) => { const p = way.at(0.6 + i * 1.2); return [p.x, p.z, 0.5, 0.06, Math.atan2(-p.dz, p.dx)]; }); });
    const flat = (list, y, tall, colour, kind) => {
      const paint = stage.material("matte", colour), mesh = add(new InstancedMesh(new BoxGeometry(1, 1, 1), kind ? surface(paint, kind) : paint, Math.max(list.length, 1)));
      list.forEach(([x, z, long, wide, a], i) => mesh.setMatrixAt(i, place(x, y - tall / 2, z, long, tall, wide, a)));
      mesh.count = list.length; mesh.frustumCulled = false; mesh.userData.backdrop = true;
      return mesh;
    };
    const roads = flat(roadAt, 0.09, 0.25, dim(look.road), "asphalt"), marks = flat(dash, 0.115, 0.03, dim(look.paint));
    const ids = list => list.map(t => t.n.id);   // whose thing each copy is, so a note left out takes its whole building with it
    const feet = add(tag(stage.contact(T.map(t => ({ x: t.x, z: t.z, w: t.w, d: t.w, a: t.a })), { y: 0.13, spread: 2.1, strength: 0.45 }), ids(T)));

    // one mesh a lit level: the walls of every tower of that level, windows tiled by the tower's size, tinted by its district
    const parts = [0, 1, 2].map(level => {
      const list = T.filter(t => t.level === level && t.kind === "tower"), pos = [], uv = [], idx = [];
      list.forEach(t => {
        const hw = t.w / 2, o = (hash(t.n.id) % 8) / 8, c = [[-hw, -hw], [hw, -hw], [hw, hw], [-hw, hw]].map(([x, z]) => turn(t.x, t.z, t.a, x, z));
        for (const [i, [ax, az]] of c.entries()) {
          const [bx, bz] = c[(i + 1) % 4];
          // a tile is 4 stage units, so a window is half a unit and a tower of ten units has a score of floors
          const k = pos.length / 3, run = Math.hypot(bx - ax, bz - az) / 4, rise = t.h / 4;
          pos.push(ax, 0, az, bx, 0, bz, bx, t.h, bz, ax, t.h, az);
          uv.push(o, 0, o + run, 0, o + run, rise, o, rise);
          idx.push(k, k + 2, k + 1, k, k + 3, k + 2);   // wound so each wall faces away from its tower
        }
      });
      const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pos, 3)).setAttribute("uv", new Float32BufferAttribute(uv, 2)).setAttribute("color", new Float32BufferAttribute(new Float32Array(pos.length), 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      const sheets = windows([0.04, 0.28, 0.7][level], look.sheet), wall = stage.material("matte", "#ffffff");
      Object.assign(wall, { map: sheets.colour, emissiveMap: sheets.shine, roughnessMap: sheets.gloss, roughness: 1, metalness: 0.15, vertexColors: true, emissiveIntensity: look.shine });
      wall.emissive.set("#ffffff");
      const mesh = add(tag(new Mesh(geo, wall), ids(list), 16));
      mesh.frustumCulled = false;
      return { list, geo, mesh };
    });
    // each tower's top (a stall is one low box): one flat box each, in the district's neon
    const roofs = add(new InstancedMesh(new BoxGeometry(1, 1, 1), surface(solid(), "gravel", { strength: 0.75 }), T.length));
    tag(roofs, ids(T)).frustumCulled = false;
    const tasks = T.filter(t => t.n.tasks > 0), beacons = add(new InstancedMesh(new SphereGeometry(1, 10, 8), stage.material("light", look.beacon.color), Math.max(tasks.length, 1)));
    beacons.count = tasks.length; tag(beacons, ids(tasks)).frustumCulled = false;
    // a tower taller than 4 steps in at the top: a narrower crown on the roof, and a mast on every third one
    const crownOf = t => (t.kind === "tower" && t.h > 4 ? Math.min(1.4, t.h * 0.12) : 0);
    tasks.forEach((t, i) => beacons.setMatrixAt(i, m4.makeScale(0.28, 0.28, 0.28).setPosition(t.x, t.h + crownOf(t) + (t.kind === "stall" ? 0.75 : 0.35), t.z)));
    const crowned = T.filter(t => crownOf(t) > 0);
    const crowns = add(new InstancedMesh(new BoxGeometry(1, 1, 1), surface(solid(), "plaster"), Math.max(crowned.length, 1)));
    crowns.count = crowned.length; tag(crowns, ids(crowned)).frustumCulled = false;
    crowned.forEach((t, i) => { const c = crownOf(t); crowns.setMatrixAt(i, place(t.x, t.h + 0.12 + c / 2, t.z, t.w * 0.66, c, t.w * 0.66, t.a)); crowns.setColorAt(i, look.wall(neon(t), t.level).multiplyScalar(0.7)); });
    const marked = L.landmarks.map(id => byId.get(id)), masts = crowned.filter(t => hash(t.n.id) % 3 === 0 && !marked.includes(t));
    const mastMesh = add(new InstancedMesh(new BoxGeometry(1, 1, 1), stage.material("metal", "#ffffff"), Math.max(masts.length, 1)));
    mastMesh.count = masts.length; tag(mastMesh, ids(masts)).frustumCulled = false;
    masts.forEach((t, i) => { const len = 1.2 + (hash(t.n.id) % 5) * 0.35; mastMesh.setMatrixAt(i, m4.makeScale(0.05, len, 0.05).setPosition(t.x, t.h + 0.12 + crownOf(t) + len / 2, t.z)); mastMesh.setColorAt(i, mix(neon(t), "#ffffff", 0.4)); });
    // a gold spire on each landmark, and a striped awning over each stall
    const spires = add(new InstancedMesh(new ConeGeometry(0.2, 1, 6), stage.material("metal", CRANE), Math.max(marked.length, 1)));
    spires.count = marked.length; tag(spires, ids(marked)).frustumCulled = false;
    marked.forEach((t, i) => spires.setMatrixAt(i, m4.makeScale(1, SPIRE, 1).setPosition(t.x, t.h + 0.12 + crownOf(t) + SPIRE / 2, t.z)));
    const stallList = T.filter(t => t.kind === "stall"), awnings = add(new InstancedMesh(new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4), solid(), Math.max(stallList.length, 1)));
    awnings.count = stallList.length; tag(awnings, ids(stallList)).frustumCulled = false;
    stallList.forEach((t, i) => { awnings.setMatrixAt(i, place(t.x, t.h + 0.21, t.z, t.w * 1.5, 0.42, t.w * 1.5, t.a)); awnings.setColorAt(i, new Color(look.awnings[hash(t.n.id) % look.awnings.length])); });
    const ground = groundOf(L);
    // a few side streets are for parking: the moving cars leave them free
    const ways = L.town.roads.map((r, i) => ({ r, way: along(r.pts), parks: r.d >= 0 && hash(`kerbside:${i}`) % 4 === 0 })).filter(w => w.way.length > 1.5);
    const driven = ways.filter(w => !w.parks).length ? ways.filter(w => !w.parks) : ways;
    // each district's cars drive its own streets (the town's shared ones if it has none), one way on each side
    const cars = L.districts.flatMap((d, n) => {
      const own = driven.filter(w => w.r.d === n), list = own.length ? own : driven, total = list.reduce((s, w) => s + w.way.length, 0);
      return Array.from({ length: list.length ? d.cars : 0 }, (_, i) => {
        const [u, v] = scatter(`car:${d.cluster}:${i}`);
        let left = u * total, k = 0;
        while (k < list.length - 1 && left > list[k].way.length) left -= list[k++].way.length;
        return { street: list[k], from: left, side: i % 2 ? 1 : -1, speed: 0.4 + v * 0.7, c: look.cars[i % 2] };
      });
    });
    const carMesh = add(new InstancedMesh(new BoxGeometry(0.5, 0.2, 0.26), stage.material(look.night ? "light" : "matte", "#ffffff"), Math.max(cars.length, 1)));
    carMesh.count = cars.length; carMesh.frustumCulled = false; cars.forEach((c, i) => carMesh.setColorAt(i, new Color(c.c)));
    // parked cars stand along those streets, clear of buildings, crossings and water
    const parked = ways.filter(w => w.parks).flatMap(({ r, way }, n) => [-1, 1].flatMap(side => {
      const spots = [];
      for (let s = 0.7; s < way.length - 0.5; s += 0.9) {
        const [u, v] = scatter(`park:${n}:${side}:${s.toFixed(1)}`), p = way.at(s), off = side * (r.w / 2 - 0.14);
        const x = p.x - p.dz * off, z = p.z + p.dx * off;
        if ((u < 0.35 || (side === 1 && !spots.length)) && !ground.built(x, z, 0.14) && !ground.onStreet(x, z, -0.1, r) && !ground.wet(x, z)) spots.push({ x, z, a: Math.atan2(-p.dz, p.dx), c: PAINTS[Math.floor(v * PAINTS.length) % PAINTS.length] });
      }
      return spots;
    }));
    const parkMesh = add(new InstancedMesh(new BoxGeometry(0.5, 0.18, 0.24), solid(), Math.max(parked.length, 1)));
    parkMesh.count = parked.length; parkMesh.frustumCulled = false; parkMesh.userData.backdrop = true;
    parked.forEach((c, i) => { parkMesh.setMatrixAt(i, place(c.x, 0.18, c.z, 1, 1, 1, c.a)); parkMesh.setColorAt(i, dim(c.c)); });
    // the cabs: the moving cars' first, then the parked ones', turned their way
    const cabs = add(new InstancedMesh(new BoxGeometry(0.22, 0.13, 0.22), stage.material("glass", "#9fb8d0"), Math.max(cars.length + parked.length, 1)));
    cabs.count = cars.length + parked.length; cabs.frustumCulled = false; cabs.userData.backdrop = true;
    parked.forEach((c, i) => cabs.setMatrixAt(cars.length + i, place(c.x, 0.33, c.z, 1, 1, 1, c.a)));
    const arcs = add(new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: look.arc, transparent: true, opacity: 0.9 }))); arcs.frustumCulled = false;

    // a crane on each of the newest towers and a flag over each town hall: thin boxes in one mesh
    const cranes = L.fresh.map(id => byId.get(id)), halls = T.filter(t => t.kind === "hall"), bars = [], small = [];   // small things are backdrop: they never move the camera
    // each bar is [x, y, z, wide, tall, deep, colour, turn, the note it stands on]
    for (const t of cranes) bars.push([...by(t, t.w / 2, t.h + 0.8, t.w / 2), 0.09, 1.6, 0.09, CRANE, t.a, t.n.id], [...by(t, t.w / 2 - 0.45, t.h + 1.55, t.w / 2), 1.5, 0.09, 0.09, CRANE, t.a, t.n.id]);
    for (const t of halls) bars.push([t.x, t.h + 0.7, t.z, 0.07, 1.4, 0.07, "#94a3b8", t.a, t.n.id], [...by(t, 0.32, t.h + 1.2, 0), 0.6, 0.36, 0.05, hue(t.d), t.a, t.n.id]);
    // a rim round each roof that carries no crown, and on it a water tank or some plant, so no tower ends in a bare lid
    const bare = T.filter(t => t.kind === "tower" && !crownOf(t));
    const free = bare.filter(t => !(t.n.tasks > 0) && !marked.includes(t)), tanked = free.filter((t, i) => i === 0 || hash(`tank:${t.n.id}`) % 4 === 0);
    const rims = add(new InstancedMesh(new BoxGeometry(1, 1, 1), surface(solid(), "plaster"), Math.max(bare.length * 4, 1)));
    rims.count = bare.length * 4; tag(rims, ids(bare).flatMap(id => [id, id, id, id])).frustumCulled = false; rims.userData.backdrop = true;
    bare.forEach((t, i) => {
      const e = t.w * 0.52 - 0.035, long = t.w * 1.04;
      [[0, -e, long, 0.07], [0, e, long, 0.07], [-e, 0, 0.07, long], [e, 0, 0.07, long]].forEach(([x, z, sx, sz], k) => rims.setMatrixAt(i * 4 + k, place(...by(t, x, t.h + 0.17, z), sx, 0.12, sz, t.a)));
    });
    const tanks = add(new InstancedMesh(new CylinderGeometry(0.5, 0.5, 1, 10), stage.material("metal", "#b7bcc6"), Math.max(tanked.length, 1)));
    tanks.count = tanked.length; tag(tanks, ids(tanked)).frustumCulled = false; tanks.userData.backdrop = true;
    tanked.forEach((t, i) => { tanks.setMatrixAt(i, m4.makeScale(t.w * 0.42, 0.34, t.w * 0.42).setPosition(t.x, t.h + 0.47, t.z)); for (const side of [-1, 1]) small.push([...by(t, side * t.w * 0.14, t.h + 0.21, 0), 0.05, 0.2, 0.05, "#6b7280", t.a, t.n.id]); });
    for (const t of bare) if (!tanked.includes(t)) { const [u, v] = scatter(`roof:${t.n.id}`); bars.push([...by(t, (u - 0.5) * t.w * 0.4, t.h + 0.24, (v - 0.5) * t.w * 0.4), t.w * 0.3, 0.24, t.w * 0.24, "#8b92a3", t.a, t.n.id]); }
    // street lamps beside the streets, where there is room: a post here, its glow below
    const lamps = [], LAMP = 4.8;
    for (const { r, way } of ways) for (let s = 0.4; s < way.length; s += LAMP) {
      const p = way.at(s), off = r.w / 2 + 0.12, x = p.x - p.dz * off, z = p.z + p.dx * off;
      if (!ground.built(x, z, 0.1) && !ground.onStreet(x, z, 0, r) && !ground.wet(x, z)) lamps.push([x, 0.6, z]);
    }
    for (const [x, , z] of lamps) small.push([x, 0.3, z, 0.05, 0.6, 0.05, "#4b5563"]);
    // a door at the foot of every tower, in the wall that faces its street
    const doored = T.filter(t => t.kind === "tower"), doors = add(new InstancedMesh(new BoxGeometry(1, 1, 1), stage.material(look.night ? "light" : "matte", look.door), Math.max(doored.length, 1)));
    doors.count = doored.length; tag(doors, ids(doored)).frustumCulled = false; doors.userData.backdrop = true;
    const doorAt = doored.map(t => by(t, 0, 0.23, t.w / 2 + 0.02));
    doorAt.forEach((at, i) => doors.setMatrixAt(i, place(...at, doored[i].w * 0.24, 0.46, 0.04, doored[i].a)));
    const boxes = list => {
      const mesh = add(new InstancedMesh(new BoxGeometry(1, 1, 1), solid(), Math.max(list.length, 1)));
      mesh.count = list.length; tag(mesh, list.map(r => r[8] ?? null)).frustumCulled = false;
      list.forEach(([x, y, z, sx, sy, sz, c, a], i) => { mesh.setMatrixAt(i, place(x, y, z, sx, sy, sz, a)); mesh.setColorAt(i, new Color(c)); });
      return mesh;
    };
    const extras = boxes(bars), posts = boxes(small);
    posts.userData.backdrop = true;
    const monument = boxes(L.town.monument);   // the plan's own landmark: an arch, a castle keep, twin towers
    monument.userData.backdrop = true;
    // a pitched roof on each town hall
    const gables = add(new InstancedMesh(new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4), surface(solid(), "paving", { units: 0.9 }), Math.max(halls.length, 1)));
    gables.count = halls.length; tag(gables, ids(halls)).frustumCulled = false;
    halls.forEach((t, i) => { gables.setMatrixAt(i, place(t.x, t.h + 0.25, t.z, t.w * 1.12, 0.5, t.w * 1.12, t.a)); gables.setColorAt(i, new Color(HALL).multiplyScalar(0.75)); });
    // trees on the green squares and beside the streets, wherever there is room
    const spots = [];
    for (const g of L.town.greens) {
      const xs = g.poly.map(p => p[0]), zs = g.poly.map(p => p[1]);
      for (let x = Math.min(...xs) + 0.5; x < Math.max(...xs); x += 1.2) for (let z = Math.min(...zs) + 0.5; z < Math.max(...zs); z += 1.2) if (inPoly(g.poly, x, z)) spots.push([x, z, 0.3]);
    }
    for (const { r, way } of ways) for (let s = 0.9; s < way.length - 0.5; s += 1.7) for (const side of [-1, 1]) { const p = way.at(s), off = side * (r.w / 2 + 0.35); spots.push([p.x - p.dz * off, p.z + p.dx * off, 0.55]); }
    const treeAt = [], planted = grid(1);
    for (const [x, z, thin] of spots) {
      const [u, v] = scatter(`tree:${x.toFixed(1)}:${z.toFixed(1)}`);
      if (u <= thin || ground.built(x, z, 0.3) || ground.onStreet(x, z, 0.12) || ground.wet(x, z) || ground.named(x, z) || planted.near(x, z).some(([px, pz]) => Math.hypot(x - px, z - pz) < 0.7)) continue;
      treeAt.push([x, z, 0.75 + v * 0.5]); planted.add([x, z], x - 0.7, z - 0.7, x + 0.7, z + 0.7);
    }
    const roundAt = treeAt.filter((_, i) => scatter(`kind:${i}`)[0] > 0.55), pointAt = treeAt.filter(p => !roundAt.includes(p));
    const stand = (list, geometry, material, up, colours) => {
      const mesh = add(new InstancedMesh(geometry, material, Math.max(list.length, 1)));
      mesh.count = list.length; mesh.frustumCulled = false;
      list.forEach(([x, z, k], i) => { mesh.setMatrixAt(i, m4.makeScale(k, k, k).setPosition(x, up * k, z)); if (colours) mesh.setColorAt(i, mix(colours[i % colours.length], theme.bg, darkTheme ? 0.18 : 0)); });
      return mesh;
    };
    const trunks = stand(treeAt, new CylinderGeometry(0.05, 0.07, 0.3, 5), stage.material("matte", dim("#7a5a40")), 0.15);
    trunks.userData.backdrop = true;
    const pines = stand(pointAt, new ConeGeometry(0.26, 0.62, 8), solid(), 0.54, ["#3f7f52", "#4f8f5b", "#356b48"]);
    const rounds = stand(roundAt, new IcosahedronGeometry(0.27, 1), solid(), 0.47, ["#6da34d", "#82b366", "#5c9448"]);
    const tallest = T.filter(t => t.kind === "tower").sort((a, b) => b.h - a.h)[0] || null;
    // the scale: a pole beside the town with a mark at the biggest value and at a quarter of it
    const poleX = L.bounds.x[0] - 1.2, poleZ = (L.bounds.z[0] + L.bounds.z[1]) / 2, [most] = L.scale.ticks;
    boxes([[poleX, most.h / 2, poleZ, 0.08, most.h, 0.08, theme.fg, 0], ...L.scale.ticks.map(k => [poleX, k.h, poleZ, 0.7, 0.08, 0.08, theme.fg, 0])]).userData.backdrop = true;

    // lit streets: the topics whose notes link to each other, each pair joined along the town's own streets
    const pairs = crossings(data.links, id => { const t = byId.get(id); return t && t.kind === "tower" ? t.d : null; }), graph = pairs.length ? streetGraph(L.town.roads) : null;
    const busiest = pairs.length ? pairs[0].n : 1;
    const routes = pairs.map(p => {
      const [from, to] = p.ends.map(id => byId.get(id)), path = [[from.x, from.z], ...graph.path([from.x, from.z], [to.x, to.z]), [to.x, to.z]];
      return { ...p, path, way: along(path), wide: 0.14 + 0.36 * Math.sqrt(p.n / busiest) };
    });
    const pieces = routes.flatMap((r, i) => {
      let gone = 0;
      return r.path.slice(1).map((q, k) => {
        const [u, v] = r.path[k], half = gone + Math.hypot(q[0] - u, q[1] - v) / 2; gone = half * 2 - gone;
        return { i, at: strip(r.path[k], q, r.wide, r.wide * 0.6), side: half < r.way.length / 2 ? r.a : r.b };
      });
    });
    const trail = add(new InstancedMesh(new BoxGeometry(1, 0.02, 1), stage.material("light", "#ffffff"), Math.max(pieces.length, 1)));
    trail.count = pieces.length; trail.frustumCulled = false; trail.userData.backdrop = true;
    let selected = inputs.selected && byId.has(inputs.selected) ? inputs.selected : null, hovered = null, only = null, route = null, over = null;
    const routeShown = i => (route != null ? i === route : !!look.routes && (only == null || routes[i].a === only || routes[i].b === only));
    // the one pointed at, else those of the picked building's district, else all
    const routeBright = i => (over != null ? i === over : !focus() || [routes[i].a, routes[i].b].includes(byId.get(focus()).d));
    const pairName = r => `${clip(L.districts[r.a].name, 22)} and ${clip(L.districts[r.b].name, 22)}`;
    // the dots travel the streets on show, more of them the more links; hidden ones wait under the ground
    const riders = routes.flatMap((r, i) => { const dots = 1 + Math.round((4 * r.n) / busiest); return Array.from({ length: dots }, (_, k) => ({ i, at: (k / dots) * r.way.length })); });
    const riderAt = (c, t) => { if (!routeShown(c.i)) return [0, -5, 0]; const p = routes[c.i].way.at((c.at + t * 1.4) % routes[c.i].way.length); return [p.x, 0.24, p.z]; };
    let ride = null;
    if (riders.length) { ride = sparks(riders.length, (i, t) => riderAt(riders[i], t), { size: 4.5, color: "#ffffff", opacity: 0.95 }); ride.object.userData.backdrop = true; add(ride.object); }
    const paintRoutes = () => {
      pieces.forEach((p, k) => {
        const [x, z, long, wide, a] = p.at, on = routeShown(p.i);
        trail.setMatrixAt(k, place(x, 0.135 + p.i * 0.004, z, on ? long : 0, on ? 1 : 0, on ? wide : 0, a));
        trail.setColorAt(k, mix(hue(p.side), "#ffffff", 0.2).multiplyScalar(routeBright(p.i) ? 0.95 : 0.14));
      });
      trail.instanceMatrix.needsUpdate = true; if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
      if (ride) ride.tick(clock);
    };
    let clock = 0;
    const focus = () => hovered || selected, lit = new Set(), showing = t => (only == null || t.d === only || t.d < 0) && (route == null || t.d === routes[route].a || t.d === routes[route].b) && (!focus() || lit.has(t.n.id));
    const dark = T.filter(t => t.kind === "tower" && t.level === 0), darkIn = d => dark.filter(t => t.d === d);
    const stat = () => {
      const f = focus() && byId.get(focus());
      if (f && f.kind === "hall") return `${name(f)} · map of ${plural(L.districts[f.d].notes.length, "note")}`;
      if (f) return `${name(f)} · ${plural(f.n.inlinks || 0, "link")} in · ${f.level === 0 ? "dark" : f.level === 2 ? "busy" : "dim"}${f.n.tasks ? ` · ${plural(f.n.tasks, "open task")}` : ""}`;
      return text.stat({ towers: T.filter(t => t.kind === "tower").length, dark: dark.length, districts: L.districts.length, fresh: L.fresh.length, tallest: tallest ? clip(name(tallest), 22) : "" });
    };
    // street level: the camera stands before the picked building's door, at a person's height, as far out as the street is clear
    let walk = null, shownControls = null;   // walk: { id, was, opened } while in the street, was: the view it left
    // a tree in front of the door would fill the picture: those on the line from the camera to the building are left out meanwhile
    const clearTrees = sight => {
      for (const [mesh, list, high] of [[trunks, treeAt, 0.15], [pines, pointAt, 0.54], [rounds, roundAt, 0.47]]) {
        list.forEach(([x, z, k], i) => mesh.setMatrixAt(i, sight && offLine(sight, x, z) < 0.75 ? m4.makeScale(0, 0, 0) : m4.makeScale(k, k, k).setPosition(x, high * k, z)));
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    const standThere = () => {
      const t = byId.get(walk.id), out = [Math.sin(t.a), Math.cos(t.a)], clear = d => !ground.built(t.x + out[0] * d, t.z + out[1] * d, 0.15);
      let d = t.w / 2 + 0.7; while (d < t.w / 2 + 3.4 && clear(d + 0.3)) d += 0.2;
      const eye = 0.5, up = Math.min(Math.max(t.h * 0.25, eye), 1.3), far = Math.hypot(d, up - eye);
      clearTrees([[t.x + out[0] * d, t.z + out[1] * d], [t.x, t.z]]);
      orbit.stand([t.x, up, t.z], t.a, Math.asin((eye - up) / far), far);
    };
    const enter = id => { walk = { id, was: walk ? walk.was : orbit.now(), opened: walk ? walk.opened : !orbit.turned }; selected = id; paint(); standThere(); invalidate(); };
    const leave = (move = true) => {
      if (!walk) return false;
      const { was, opened } = walk; walk = null; clearTrees(null); orbit.unstand(move ? was : null, opened); paint(); invalidate(); return true;
    };
    function controls() {
      const key = JSON.stringify([walk && walk.id, selected]);
      if (key === shownControls) return;
      shownControls = key;
      frame.controls({ lines: ["Pick a building to see what it links to"], buttons: [
        ...(walk ? [{ label: "Back", title: "Back to the view over the town", run: () => leave() }] : selected ? [{ label: "Street level", main: true, title: "Stand in the street in front of this building", run: () => enter(selected) }] : []),
        { label: look.night ? "Day" : "Night", title: look.night ? "Show the city by day" : "Show the city at night", run: () => onAction("look", { night: !look.night, plan: plan.id, height: tall.id }) },
        { label: `Plan: ${plan.name}`, title: "Show the next city plan", run: () => onAction("look", { night: look.night, plan: next.id, height: tall.id }) },
        { label: `Height: ${tall.name}`, title: "Change what a building's height shows", run: () => onAction("look", { night: look.night, plan: plan.id, height: taller.id }) },
      ] });
    }
    function paint() {
      controls();
      paintRoutes();
      const f = focus(); lit.clear(); if (f) { lit.add(f); for (const id of nb.get(f) || []) lit.add(id); }
      for (const p of parts) {
        const c = p.geo.getAttribute("color"); let at = 0;
        p.list.forEach(t => { const tint = look.wall(neon(t), t.level).multiplyScalar(showing(t) ? 1 : 0.16); for (let k = 0; k < 16; k++) c.setXYZ(at++, tint.r, tint.g, tint.b); });
        c.needsUpdate = true;
      }
      T.forEach((t, i) => {
        const stall = t.kind === "stall" || t.kind === "hall", w = stall ? t.w : t.w * 1.04;
        roofs.setMatrixAt(i, place(t.x, stall ? t.h / 2 : t.h + 0.06, t.z, w, stall ? t.h : 0.12, w, t.a));
        roofs.setColorAt(i, mix(neon(t), theme.bg, showing(t) ? (t.level === 0 ? 0.55 : 0) : 0.85));
      });
      bare.forEach((t, i) => { const c = look.wall(neon(t), t.level).multiplyScalar(showing(t) ? 0.85 : 0.18); for (let k = 0; k < 4; k++) rims.setColorAt(i * 4 + k, c); });
      if (rims.instanceColor) rims.instanceColor.needsUpdate = true;
      roofs.instanceMatrix.needsUpdate = true; roofs.instanceColor.needsUpdate = true;
      const pts = [];
      if (f) {
        const a = byId.get(f);
        for (const id of nb.get(f) || []) {
          const b = byId.get(id), from = [a.x, a.h, a.z], to = [b.x, b.h, b.z], mid = [(a.x + b.x) / 2, Math.max(a.h, b.h) + 3 + Math.hypot(a.x - b.x, a.z - b.z) * 0.25, (a.z + b.z) / 2];
          let prev = from;
          for (let s = 1; s <= 12; s++) { const u = s / 12, q = [0, 1, 2].map(k => (1 - u) * (1 - u) * from[k] + 2 * (1 - u) * u * mid[k] + u * u * to[k]); pts.push(...prev, ...q); prev = q; }
        }
      }
      arcs.geometry.setAttribute("position", new Float32BufferAttribute(pts, 3)); arcs.visible = pts.length > 0;
      tag(arcs, f ? [...(nb.get(f) || [])].map(id => [f, id]) : [], 24);   // twelve pieces an arc
      const labels = walk ? [] : L.districts.map((d, i) => ({ d, i })).filter(x => only == null || only === x.i).map(({ d }) => ({ text: clip(d.name, 28) + (d.moc ? "" : " · no map"), at: d.nameAt, color: districtInk(theme.palette[d.cluster % theme.palette.length], theme), dy: 12 }));
      if (!walk) for (const k of L.scale.ticks) labels.push({ text: k.text, at: [poleX, k.h, poleZ], dy: -10, stack: true });
      if (L.market && only == null && !walk) labels.push({ text: `No topic · ${plural(L.market.notes, "note")}`, at: [L.market.x, 0, L.market.z + L.market.deep / 2], dy: 12 });
      if (route != null && !f && !walk) for (const id of routes[route].ends) { const t = byId.get(id); labels.unshift({ note: id, text: clip(name(t), 28), at: [t.x, t.h + crownOf(t), t.z], strong: true, stack: true, dy: -18, run: () => open(id), title: `Open ${name(t)}` }); }
      if (!f && !walk && route == null) for (const t of marked.filter(t => only == null || t.d === only)) labels.unshift({ note: t.n.id, text: clip(name(t), 28), at: [t.x, t.h + crownOf(t) + SPIRE + 0.4, t.z], strong: true, stack: true, color: mix(CRANE, theme.fg, darkTheme ? 0.55 : 0.75).getStyle(), dy: -8, run: () => open(t.n.id), title: `Open ${name(t)}` });
      if (f) { const t = byId.get(f); labels.unshift({ note: f, text: clip(name(t), 34), at: [t.x, t.h, t.z], strong: true, dy: -18, run: () => open(f), title: `Open ${name(t)}` }); }
      frame.labels(labels); frame.stat(stat());
      frame.names(T.map(t => ({ id: t.n.id, title: clip(name(t), 28), at: () => [t.x, t.h + 0.4, t.z], run: () => open(t.n.id) })));   // zoomed in, the middle names itself
      frame.chip(route != null ? `Street: ${pairName(routes[route])}` : only != null ? `District: ${clip(L.districts[only].name, 24)}` : null, () => { route = only = null; paint(); invalidate(); });
    }
    function open(id) { route = null; if (walk) enter(id); else { selected = id; paint(); invalidate(); } onOpen(id); }
    const show = id => { leave(); only = route = null; selected = id; paint(); invalidate(); };
    const goTo = d => { leave(); only = d; route = selected = null; paint(); invalidate(); };
    const showStreet = i => { leave(); route = route === i ? null : i; only = selected = hovered = null; paint(); invalidate(); };
    const worst = L.districts.map((_, i) => [darkIn(i).length, i]).sort((a, b) => b[0] - a[0])[0], stalls = T.filter(t => t.kind === "stall"), staleTall = [...dark].sort((a, b) => b.h - a.h)[0];
    const insights = [];
    if (worst && worst[0]) insights.push({ text: `${L.districts[worst[1]].name} is the darkest district: ${plural(worst[0], "stale note")}. Open the tallest and decide whether it is still true.`, label: "Show district", run: () => goTo(worst[1]) });
    if (staleTall && staleTall.h > 3 && (tall.id === "reliance" || tall.id === "links")) insights.push({ text: `${name(staleTall)} stands tall yet has gone dark: other notes lean on it and it has not been edited in ${staleTall.n.age} days.`, label: "Open note", run: () => open(staleTall.n.id) });
    if (tasks.length) insights.push({ text: `${plural(tasks.length, "building")} with a ${look.beacon.name} beacon: an open task. ${tall.id === "reliance" || tall.id === "links" ? "The tallest is the one the most notes wait on." : "Open the tallest first."}`, label: "Open note", run: () => open([...tasks].sort((a, b) => b.h - a.h)[0].n.id) });
    if (stalls.length) insights.push({ text: `${plural(stalls.length, "note")} stand as stalls on the street, in no topic. Link each to a topic's notes and it gets a building.`, label: "Open note", run: () => open(stalls[0].n.id) });
    if (tallest) insights.unshift({ text: `${name(tallest)} is the tallest building: ${tall.text ? tall.text(tall.value(tallest.n)) : `${plural(tallest.n.inlinks || 0, "note")} link to it`}.`, label: "Show tallest", run: () => show(tallest.n.id) });
    if (cranes.length) insights.push({ text: `${plural(cranes.length, "building")} went up this week, each with a crane. The newest is ${name(cranes[0])}: link it to the notes it belongs with.`, label: "Open note", run: () => open(cranes[0].n.id) });
    const noMap = L.districts.filter(d => !d.moc);
    if (noMap.length) insights.push({ text: `${plural(noMap.length, "district")} have no town hall: the topic has no map note. The biggest is ${noMap[0].name}.`, label: "Show district", run: () => goTo(L.districts.indexOf(noMap[0])) });
    if (routes.length) insights.push({ text: `${pairName(routes[0])} are the two topics most joined: ${plural(routes[0].n, "link")}, the most of them through ${clip(name(byId.get(routes[0].ends[0])), 28)} and ${clip(name(byId.get(routes[0].ends[1])), 28)}.`, label: "Show street", run: () => showStreet(0) });
    const legend = routes.length && look.routes ? [...text.legend, { color: hue(routes[0].a), text: "lit street = links between two topics, wider for more" }] : text.legend;
    frame.explain({ plain: text.plain, about: text.about, legend, insights });
    paint();
    // where a car is after `t` seconds: along its street, a little to its side, heading the way it goes
    const carAt = (c, t) => {
      const { way, r } = c.street, run = way.length, p = way.at((((c.from + c.side * c.speed * t) % run) + run) % run), off = c.side * r.w * 0.2;
      return [p.x - p.dz * off, 0.19, p.z + p.dx * off, Math.atan2(-p.dz, p.dx)];
    };
    const onRoad = ([x, y, z]) => y < 0.5 && ground.onStreet(x, z);
    // the lamps shine, and a glow rides each car
    const lampGlow = sparks(lamps.length, i => lamps[i], { size: 3, color: look.lamp, opacity: 0.8 }); add(lampGlow.object);
    const carGlow = sparks(cars.length, (i, t) => carAt(cars[i], t).slice(0, 3), { size: 3.5, color: look.glow, opacity: 0.9 }); add(carGlow.object);
    const drive = t => {
      carGlow.tick(t);
      cars.forEach((c, i) => { const [x, y, z, a] = carAt(c, t); carMesh.setMatrixAt(i, place(x, y, z, 1, 1, 1, a)); cabs.setMatrixAt(i, place(x, y + 0.15, z, 1, 1, 1, a)); });
      carMesh.instanceMatrix.needsUpdate = cabs.instanceMatrix.needsUpdate = true; if (carMesh.instanceColor) carMesh.instanceColor.needsUpdate = true;
    };
    drive(0);
    return {
      targets: () => [...routes.flatMap((r, i) => (walk || !routeShown(i) ? [] : r.path.filter((_, k) => k % 4 === 2).map(([x, z]) => ({ at: [x, 0.15, z], r: 0.45, key: { kind: "route", i, tip: `${pairName(r)} · ${plural(r.n, "link")}` } })))), ...T.filter(t => only == null || t.d === only || t.d < 0).map(t => ({ at: [t.x, t.h / 2, t.z], seen: [[t.x, t.h, t.z]], r: Math.max(t.w * 0.7, Math.min(t.h * 0.3, 1.5)), key: { kind: "note", id: t.n.id, tip: `${name(t)}${t.level === 0 ? " · dark" : ""}${t.n.tasks ? ` · ${plural(t.n.tasks, "open task")}` : ""}` } }))],
      click(k) { if (k.kind === "note") open(k.id); else if (k.kind === "route") showStreet(k.i); },
      hover(k) { const h = k && k.kind === "note" ? k.id : null, o = k && k.kind === "route" ? k.i : null; if (h !== hovered || o !== over) { hovered = h; over = o; paint(); } },
      update(next) {
        if (!("selected" in next)) return;
        const id = next.selected && byId.has(next.selected) ? next.selected : null;
        if (walk && !id) leave();
        else if (walk && id !== walk.id) enter(id);
        if (id) route = null;
        selected = id; paint();
      },
      leave, walking: () => (walk ? walk.id : null), reframed() { if (walk) standThere(); },
      // beacons blink and cars drive; paused, they are where they were and the beacons are lit
      tick(t, dt) { beacons.visible = !dt || Math.sin(t * 4) > -0.3; if (dt) { drive(t); clock = t; if (ride) ride.tick(t); } },
      stat,
      today: () => (worst && worst[0] ? { text: `Darkest district: ${L.districts[worst[1]].name} · ${plural(worst[0], "stale note")}`, label: "Go there", run: () => goTo(worst[1]) } : null),
      api: { surfaces: () => {
        const solids = [...pads, ...[greens, water].filter(Boolean), monument, street, roads, marks, trunks, pines, rounds, gables, spires, awnings, rims, tanks, parkMesh, cabs, ...land.group.children, roofs, crowns, mastMesh, extras, posts, ...parts.map(p => p.mesh)];
        let inward = 0;
        for (const p of parts) {
          const at = p.geo.getAttribute("position"), n = p.geo.getAttribute("normal");
          for (let v = 0; v < at.count; v += 4) { const t = p.list[Math.floor(v / 16)]; if (((at.getX(v) + at.getX(v + 1)) / 2 - t.x) * n.getX(v) + ((at.getZ(v) + at.getZ(v + 1)) / 2 - t.z) * n.getZ(v) <= 0) inward++; }
        }
        return { spires: spires.count, awnings: awnings.count, kerbs: kerbs.count, kerbTints: new Set(kerbAt.map(k => kerbColour(k[5]).getHexString())).size, cars: cars.length, carsOffRoad: cars.filter(c => !onRoad(carAt(c, 0))).length, bare: [...pads.map(p => ["pavements", p]), ...[["greens", greens], ["water", water]].filter(([, o]) => o), ["market", street], ["roads", roads], ["roofs", roofs], ["crowns", crowns], ["halls", gables]].filter(([, o]) => !o.material.userData.surface).map(([n]) => n), windowSheet: { size: parts[0].mesh.material.map.image.width, blocky: parts[0].mesh.material.map.magFilter === NearestFilter }, land: land.counts, market: L.market ? { red: +street.material.color.r.toFixed(3), blue: +street.material.color.b.toFixed(3) } : null, doors: doors.count, doorsInside: doorAt.filter(([x, , z], i) => { const t = doored[i]; return (x - t.x) * Math.sin(t.a) + (z - t.z) * Math.cos(t.a) <= t.w / 2; }).length, parapets: rims.count / 4, tanks: tanks.count, parked: parked.length, trunks: trunks.count, roundTrees: rounds.count, trees: pines.count + rounds.count, treesInside: treeAt.filter(([x, z]) => ground.built(x, z)).length, treesOnRoad: treeAt.filter(([x, z]) => L.town.roads.some(r => offLine(r.pts, x, z) < r.w / 2)).length, parkedInside: parked.filter(c => ground.built(c.x, c.z)).length, water: L.town.water.length && water ? water.geometry.getAttribute("position").count : 0, monument: monument.count, gables: gables.count, offscreen: T.filter(t => [0, t.h].some(y => { size.set(t.x, y, t.z).project(stage.camera); return Math.abs(size.x) > 1 || Math.abs(size.y) > 1; })).length, flat: solids.filter(o => !o.material.isMeshStandardMaterial).map(o => o.material.type), inward, glow: parts[0].mesh.material.emissiveIntensity, feet: feet.count, roads: roads.count, shadows: stage.renderer.shadowMap.enabled, casting: parts.every(p => p.mesh.castShadow), sun: look.stage.sun };
      }, night: () => look.night, walking: () => (walk ? walk.id : null), streets: () => routes.map((r, i) => ({ a: r.a, b: r.b, n: r.n, ends: r.ends, shown: routeShown(i), bright: routeShown(i) && routeBright(i), length: r.way.length })), eye: () => stage.camera.position.toArray(), trees: () => {
        const e = stage.camera.position, t = walk && byId.get(walk.id), at = new Matrix4(); let cleared = 0, inTheWay = 0;
        for (const [mesh, list] of [[trunks, treeAt], [pines, pointAt], [rounds, roundAt]]) list.forEach(([x, z], i) => {
          mesh.getMatrixAt(i, at);
          if (!at.elements[0] && !at.elements[5]) cleared++;
          else if (t && offLine([[e.x, e.z], [t.x, t.z]], x, z) < 0.6) inTheWay++;
        });
        return { cleared, inTheWay };
      }, back: () => stage.camera.position.distanceTo(stage.centre), sky: () => (glow ? { hour, glow, stars: night && darkTheme } : null), layout: () => L, selected: () => selected, district: () => (only == null ? null : L.districts[only].cluster), towers: () => T.filter(t => t.kind === "tower").length, stalls: () => stalls.length, dark: () => dark.length, halls: () => halls.length, cranes: () => cranes.length, tallest: () => (tallest ? tallest.n.id : null) },
      dispose() { for (const o of [feet, ...parts.map(p => p.mesh)]) for (const sheet of [o.material.map, o.material.emissiveMap, o.material.roughnessMap]) if (sheet) sheet.dispose(); },
    };
  },
};
