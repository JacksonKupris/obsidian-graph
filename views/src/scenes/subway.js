// Subway: each topic is a line of its most relied-on notes, and each line runs on a level of its own, so lines that cross on
// the flat map pass over and under one another here. A note on two lines stands on both levels, joined by a shaft. The host
// owns the map (which notes are on which line, and where each stands seen from above); this view only gives it depth.
//   data.nodes[]     name, recent, bridge (optional)
//   inputs.subway    { lines: [{ c, name, stops: [note ids in track order] }], stations: [{ id, x, y }] }, the largest topic first
//   inputs.selected  the host's selected note
//   onOpen(id) a note · onAction("graph") when there are no lines
import { InstancedMesh, Mesh, Group, SphereGeometry, CylinderGeometry, BoxGeometry, LatheGeometry, MeshBasicMaterial, Matrix4, Color, Vector2, DoubleSide } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { plural, clip } from "../text.js";
import { tag } from "../veil.js";
import { surface } from "../surfaces.js";
import { copies, scrap, mix } from "../models/parts.js";
import { round, cutaway } from "../models/plant.js";
import { tunnel, rounded, along } from "../models/tunnel.js";

export const RADIUS = 18, TALL = 1.15, GAP_MIN = 1.3, GAP_MAX = 7;
// a station's size, before a station that connects topics is drawn CONNECTS times bigger
export const R_MIN = 0.16, R_MAX = 0.55, CONNECTS = 1.25;
export const tubeOf = gap => Math.max(0.34, Math.min(0.72, gap * 0.26));   // a tunnel's radius, thicker where the levels stand further apart: always less than half the way between two of them
const WHITE = "#f8fafc", EARTH = "#0b0d13", INK = "#111827";
const PIT = RADIUS + 1.6, STREET = 3.4, CUT = Math.PI * 1.12;   // the cut in the ground the lines stand in, the street round it, and how much of it is open towards the viewer
const NARROW = 0.85;   // a pane narrower than this for its height gets its levels further apart

// track runs diagonal first, then straight, as on the flat map: the corner and the end of one hop
export const legs = (a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.min(Math.abs(dx), Math.abs(dz));
  return [[a[0] + Math.sign(dx) * d, a[1] + Math.sign(dz) * d], b];
};

// An empty stretch of the map is drawn shorter, as on a printed map of an underground: one topic far from the rest would
// otherwise press all the others into a corner. Order is kept. Returns place -> new place.
export function squeeze(values) {
  const v = [...new Set(values)].sort((a, b) => a - b), steps = v.slice(1).map((x, i) => x - v[i]), usual = [...steps].sort((a, b) => a - b)[steps.length >> 1] || 0;
  const most = Math.max((v[v.length - 1] - v[0]) * 0.12, usual * 2.5), to = new Map([[v[0], 0]]);
  steps.forEach((d, i) => to.set(v[i + 1], to.get(v[i]) + Math.min(d, most)));
  return x => to.get(x);
}

// Where everything stands. Pure (no GPU), so tests check it. tall: how high the levels may reach, as a share of the radius.
//   lines [{ c, name, y, stops, track [[x,y,z]...], path [[x,z]...] (the track with its bends rounded) }] · stations [{ id, n, x, z, lines [line index], ys, r, connects }] · gap · radius
export function subwayLayout(data, map, tall = TALL) {
  const byId = new Map(data.nodes.map(n => [n.id, n])), given = new Map(map.stations.filter(s => byId.has(s.id)).map(s => [s.id, s])), at = new Map();
  const kept = map.lines.map(l => ({ ...l, stops: l.stops.filter(id => given.has(id)) })).filter(l => l.stops.length > 1);
  const used = [...new Set(kept.flatMap(l => l.stops))], nearer = ["x", "y"].map(k => squeeze(used.map(id => given.get(id)[k])));
  for (const id of used) at.set(id, { x: nearer[0](given.get(id).x), y: nearer[1](given.get(id).y) });
  const xs = used.map(id => at.get(id).x), ys = used.map(id => at.get(id).y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const far = Math.max(1e-6, ...used.map(id => Math.hypot(at.get(id).x - cx, at.get(id).y - cy))), k = RADIUS / far;
  const place = id => [(at.get(id).x - cx) * k, (at.get(id).y - cy) * k];
  const gap = Math.min(GAP_MAX, Math.max(GAP_MIN, (tall * RADIUS) / Math.max(1, kept.length - 1)));
  const lines = kept.map((l, i) => {
    const y = (kept.length - 1 - i) * gap, track = [];
    l.stops.forEach((id, j) => {
      const p = place(id);
      if (!j) track.push([p[0], y, p[1]]);
      else for (const [x, z] of legs(place(l.stops[j - 1]), p)) track.push([x, y, z]);
    });
    // a bend at a station is tight, so the track still runs through the station
    const at2 = track.filter((p, j) => !j || p[0] !== track[j - 1][0] || p[2] !== track[j - 1][2]).map(p => [p[0], p[2]]), stands = new Set(l.stops.map(id => place(id).join()));
    return { c: l.c, name: l.name, y, stops: l.stops, track, path: rounded(at2, j => (stands.has(at2[j].join()) ? 0.35 : 1)) };
  });
  // how far each station is from the nearest next one on any of its lines: what it may grow into
  const room = new Map();
  for (const l of kept) l.stops.forEach((id, j) => { if (!j) return; const p = place(id), o = place(l.stops[j - 1]), d = Math.hypot(p[0] - o[0], p[1] - o[1]); for (const k2 of [id, l.stops[j - 1]]) room.set(k2, Math.min(room.has(k2) ? room.get(k2) : Infinity, d)); });
  const stations = used.map(id => {
    const n = byId.get(id), on = lines.map((l, i) => (l.stops.includes(id) ? i : -1)).filter(i => i >= 0), [x, z] = place(id);
    return { id, n, x, z, lines: on, ys: on.map(i => lines[i].y), r: Math.max(R_MIN, Math.min(R_MAX, 0.26 + (n.recent || 0) * 0.02, (room.get(id) * 0.45) / CONNECTS)), connects: on.length > 1 || !!n.bridge };
  });
  return { lines, stations, gap, radius: RADIUS };
}

export const subway = {
  picture: true,   // the pit and the street stand behind the words
  id: "subway", name: "Subway", goal: "See which notes connect your topics.", hint: "Each topic as a line of its notes, one line to a level; shafts join the notes two lines share",
  time: true, home: { yaw: 0.5, pitch: 0.45, dist: 46, min: 8, max: 160 }, night: true, stage: { fog: [80, 240], ambient: 0.5, whole: true, lit: true, sun: 2.3, toSun: [0.35, 1, 0.5], around: 0.5, glow: { strength: 0.35, radius: 0.5, threshold: 0.92 } },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const narrow = a => a < NARROW, shape = narrow(stage.camera.aspect || 1), L = subwayLayout(data, inputs.subway, shape ? TALL * 1.7 : TALL);
    if (!L.lines.length) {
      const stat = () => "No lines yet";
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["The Subway draws a line for each topic with notes that link to one another.", "There is none yet."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const colour = i => theme.palette[(L.lines[i].c || 0) % theme.palette.length], byId = new Map(L.stations.map(s => [s.id, s]));
    const stops = L.stations.flatMap(s => s.lines.map(i => ({ s, line: i, y: L.lines[i].y }))), top = L.lines[0].y + 2.6, floor = -1.5;
    const tube = tubeOf(L.gap), big = tube / 0.34, model = new Group(), open = new Group(), away = o => { o.traverse(x => { x.userData.backdrop = true; }); return o; }; model.add(open); stage.scene.add(model);
    const paintOf = c => stage.material("hull", c), matte = c => stage.material("matte", c);

    // the ground, cut open: layers of earth behind the lines, and the street on top of them. It turns so that the opening faces the viewer
    const arc = Math.PI * 2 - CUT, deep = top - floor, layers = [[0, "#3b3430", "#5a4c40"], [0.34, "#4b3d31", "#6b5640"], [0.68, "#5a4937", "#7d654a"], [0.93, "#3f4148", "#6d717b"]];
    layers.forEach(([from, skin, section], i) => {
      const y = floor + deep * from, to = floor + deep * (i + 1 < layers.length ? layers[i + 1][0] : 1);
      const own = (c, units) => surface(matte(c), "plaster", { units, own: true });
      open.add(away(cutaway([[PIT, y], [PIT + STREET, y], [PIT + STREET, to], [PIT, to]], { facing: 0, cut: CUT, skin: own(skin, 5), section: own(section, 2.5) })));
    });
    const slab = new Mesh(new CylinderGeometry(PIT + 0.05, PIT + 0.4, 0.8, 96), surface(matte("#34322f"), "gravel", { units: 5, own: true })); slab.position.y = floor - 0.4; model.add(away(slab));
    // the street: a road between two pavements, its middle line, lamps, trees and buildings
    const start = CUT / 2, bearings = (n, edge = 0.05) => Array.from({ length: n }, (_, i) => start + edge + ((arc - 2 * edge) * i) / Math.max(1, n - 1));
    const ring = (r, w, y, mat) => open.add(away(new Mesh(new LatheGeometry([[r, y - 0.1], [r, y], [r + w, y], [r + w, y - 0.1]].map(p => new Vector2(...p)), 96, start, arc), Object.assign(mat, { side: DoubleSide }))));
    ring(PIT, 0.55, top + 0.14, surface(matte("#8b8f98"), "paving", { units: 0.8, own: true })); ring(PIT + 0.55, 1.25, top + 0.05, surface(matte("#3a3d45"), "asphalt", { units: 2, own: true })); ring(PIT + 1.8, STREET - 1.8, top + 0.14, surface(matte("#8b8f98"), "paving", { units: 0.8, own: true }));
    const put = (geo, mat, list, each) => { const m = copies(geo, mat, list, each); open.add(away(m)); return m; };
    put(new BoxGeometry(0.06, 0.02, 0.5), matte("#e8e2c8"), bearings(44), (a, i, m) => { m.makeRotationY(a + Math.PI / 2).setPosition(...round(a, PIT + 1.17, top + 0.07)); });
    const tall = i => 1.1 + ((i * 37) % 11) * 0.17, homes = bearings(26, 0.09), shade = ["#a8764f", "#c2b49a", "#7f8794", "#b98d6a", "#8d9a8a"];
    const facing = (m, a, p, sx, sy, sz) => { m.makeRotationY(a); const e = m.elements; for (let k = 0; k < 3; k++) { e[k] *= sx; e[4 + k] *= sy; e[8 + k] *= sz; } return m.setPosition(...p); };
    put(new BoxGeometry(1, 1, 1), surface(matte("#ffffff"), "plaster", { units: 2, own: true }), homes, (a, i, m) => { facing(m, a, round(a, PIT + 2.75, top + 0.14 + tall(i) / 2), 1.25, tall(i), 0.95); return shade[i % shade.length]; });
    put(new BoxGeometry(1, 1, 1), matte("#4a4e58"), homes, (a, i, m) => { facing(m, a, round(a, PIT + 2.75, top + 0.18 + tall(i)), 1.35, 0.1, 1.05); });
    const panes = homes.flatMap((a, i) => Array.from({ length: Math.floor(tall(i) / 0.5) * 3 }, (_, k) => ({ a, i, x: (k % 3 - 1) * 0.36, y: 0.36 + Math.floor(k / 3) * 0.5, lit: (i * 7 + k * 5) % 4 })));
    put(new BoxGeometry(0.17, 0.24, 0.02), stage.material("light", "#ffffff"), panes, ({ a, x, y, lit }, k, m) => { const p = round(a, PIT + 2.27, top + 0.14 + y); m.makeRotationY(a).setPosition(p[0] + x * Math.cos(a), p[1], p[2] - x * Math.sin(a)); return lit ? "#ffd68a" : "#2a3140"; });
    const trees = bearings(25, 0.14);
    put(new CylinderGeometry(0.04, 0.05, 0.5, 6), matte("#5b4030"), trees, (a, i, m) => { m.setPosition(...round(a, PIT + 0.28, top + 0.36)); });
    put(new SphereGeometry(0.27, 10, 8), matte("#4f8a4a"), trees, (a, i, m) => { m.makeScale(1, 1.25, 1).setPosition(...round(a, PIT + 0.28, top + 0.82)); return i % 3 ? "#4f8a4a" : "#6b9b46"; });

    // each line is a tunnel opened along its top. The lines not asked for are faint, and are left out of what the view is fitted to
    const solid = Object.assign(paintOf("#ffffff"), { vertexColors: true, side: DoubleSide }), faint = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.09, depthWrite: false, side: DoubleSide });
    const tubes = L.lines.map((l, i) => { const c = colour(i), o = new Mesh(tunnel(l.path, { r: tube, y: l.y, shell: c, lining: mix(c, INK, 0.62), rim: mix(c, "#ffffff", 0.4), bed: "#2b303b", rail: "#c5ccd8" }), solid); o.frustumCulled = false; model.add(o); return o; });
    // a station is a platform, wider the more it is named lately: in its line's colour, or white with a dark rim where topics connect
    const wide = s => tube * 0.6 + s.r * (s.connects ? CONNECTS : 1) * 1.25, pool = (geo, mat, n) => { const o = new InstancedMesh(geo, mat, Math.max(1, n)); o.frustumCulled = false; model.add(o); return o; };
    const rims = pool(new CylinderGeometry(1, 1, 1, 28), paintOf("#ffffff"), stops.length), tops = pool(new CylinderGeometry(1, 1, 1, 28), matte("#ffffff"), stops.length);
    // a shaft between two levels: a glass tube round a turning stair, one piece to each level it passes, and a lift
    const steps = 9, stair = mergeGeometries([new CylinderGeometry(0.035, 0.035, 1, 6), ...Array.from({ length: steps }, (_, k) => new BoxGeometry(0.17, 0.035, 0.1).translate(0.1, (k + 0.5) / steps - 0.5, 0).rotateY((k / steps) * Math.PI * 2))]);
    const shafts = L.stations.filter(s => s.ys.length > 1).map(s => ({ s, from: Math.min(...s.ys), to: Math.max(...s.ys) })), flights = shafts.flatMap(h => Array.from({ length: Math.round((h.to - h.from) / L.gap) }, (_, k) => ({ ...h, y: h.from + (k + 0.5) * L.gap })));
    const stairs = pool(stair, paintOf("#ffffff"), flights.length), glass = pool(new CylinderGeometry(0.24, 0.24, 1, 14, 1, true), Object.assign(stage.material("glass", "#dbeafe"), { opacity: 0.2, depthWrite: false }), flights.length), lifts = pool(new BoxGeometry(0.2, 0.34, 0.2), stage.material("light", "#ffe9b0"), shafts.length);
    // trains run on the lines named in daily notes lately, up to three on the busiest; the quiet lines have none
    const recent = i => L.lines[i].stops.reduce((s, id) => s + (byId.get(id).n.recent || 0), 0), most = Math.max(...L.lines.map((l, i) => recent(i)));
    const ways = L.lines.map(l => along(l.path)), trains = L.lines.flatMap((l, i) => Array.from({ length: recent(i) ? Math.min(1 + Math.round((2 * recent(i)) / most), Math.max(1, Math.floor(ways[i].long / 5))) : 0 }, (_, k, a) => ({ line: i, phase: k / 3 + i * 0.17 }))), cars = trains.flatMap(t => [-0.62, 0, 0.62].map(back => ({ ...t, back: back * big })));
    const bodies = pool(new BoxGeometry(0.3 * big, 0.3 * big, 0.56 * big), paintOf("#ffffff"), cars.length), windows = pool(new BoxGeometry(0.31 * big, 0.1 * big, 0.46 * big), stage.material("light", "#ffe7a8"), cars.length);
    const m4 = new Matrix4(), NONE = new Matrix4().makeScale(0, 0, 0), ink = new Color();
    let on = null;   // the lines on show (null: all), as last painted
    function drive(t) {
      const seen = i => !on || on.includes(i);
      cars.forEach((c, i) => {
        const w = ways[c.line]; if (!seen(c.line)) { bodies.setMatrixAt(i, NONE); windows.setMatrixAt(i, NONE); return; }
        // there and back again, slowing at each end
        const u = (1 - Math.cos(((t * 1.6) / w.long + c.phase) * Math.PI)) / 2, p = w.at(0.9 + u * Math.max(0, w.long - 1.8) + c.back), y = L.lines[c.line].y;
        m4.makeRotationY(p.yaw).setPosition(p.at[0], y + 0.06 * big, p.at[1]); bodies.setMatrixAt(i, m4); m4.setPosition(p.at[0], y + 0.12 * big, p.at[1]); windows.setMatrixAt(i, m4);
      });
      shafts.forEach((h, i) => { const u = (1 - Math.cos((t * 0.9) / (h.to - h.from) * Math.PI + i)) / 2; if (only == null && (!on || h.s.lines.some(seen))) m4.makeTranslation(h.s.x, h.from + 0.35 + u * (h.to - h.from - 0.5), h.s.z); else m4.copy(NONE); lifts.setMatrixAt(i, m4); });
      for (const o of [bodies, windows, lifts]) o.instanceMatrix.needsUpdate = true;
    }

    let selected = inputs.selected && byId.has(inputs.selected) ? inputs.selected : null, hovered = null, only = null, clock = 0;
    const focus = () => hovered || selected, connects = L.stations.filter(s => s.connects);
    // the lines on show: the one picked by its name, else the lines through the focused note, else all
    const shown = () => (only != null ? [only] : focus() ? byId.get(focus()).lines : null);
    const stat = () => {
      const f = focus() && byId.get(focus());
      if (f) return `${clip(f.n.name, 40)} · on ${f.lines.map(i => L.lines[i].name).join(" and ")}`;
      if (only != null) return `${L.lines[only].name} · ${plural(L.lines[only].stops.length, "station")}`;
      return `${plural(L.lines.length, "line")} · ${plural(L.stations.length, "station")} · ${connects.length} connect topics`;
    };
    // fills a pool with what is on show: each(item, m) sets the copy's matrix and returns its colour
    const fill = (o, list, id, each) => { list.forEach((it, i) => { m4.identity(); const c = each(it, m4); o.setMatrixAt(i, m4); o.setColorAt(i, ink.set(c)); }); o.count = list.length; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; tag(o, list.map(id)); };
    function paint() {
      on = shown();
      const lit = i => !on || on.includes(i), dim = (c, yes) => mix(c, EARTH, yes ? 0 : 0.8), alone = only != null;
      tubes.forEach((o, i) => { o.material = lit(i) ? solid : faint; o.userData.backdrop = alone && !lit(i); });
      const stand = alone ? stops.filter(t => t.line === only) : stops, up = alone ? [] : flights, id = t => t.s.id;
      fill(rims, stand, id, (t, m) => { const r = wide(t.s); m.makeScale(r, 0.2, r).setPosition(t.s.x, t.y + 0.02, t.s.z); return dim(t.s.connects ? INK : colour(t.line), lit(t.line)); });
      fill(tops, stand, id, (t, m) => { const r = wide(t.s) * 0.74; m.makeScale(r, 0.24, r).setPosition(t.s.x, t.y + 0.03, t.s.z); return dim(t.s.connects ? WHITE : mix(colour(t.line), WHITE, 0.6), lit(t.line)); });
      fill(stairs, up, id, (h, m) => { m.makeScale(1, L.gap, 1).setPosition(h.s.x, h.y, h.s.z); return dim("#d5dbe6", h.s.lines.some(lit)); });
      fill(glass, up, id, (h, m) => { m.makeScale(1, L.gap, 1).setPosition(h.s.x, h.y, h.s.z); return dim("#dbeafe", h.s.lines.some(lit)); });
      drive(clock);
      frame.stat(stat());
    }
    // names and the filter chip change only with a choice, never with the pointer: a name rebuilt as the mouse reaches it can't be pressed
    function relabel() {
      const f = selected && byId.get(selected);
      const round8 = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0.7, 0.8, 0], [-0.7, 0.8, 0], [0.7, -0.8, 0], [-0.7, -0.8, 0]];
      const about = (s, y, far) => round8.map(([x, h]) => [s.x + x * wide(s) * far * Math.cos(turn()), y + h * wide(s) * far, s.z - x * wide(s) * far * Math.sin(turn())]);
      const labels = [], beside = (s, y) => ({ spots: [1.3, 2.4, 4, 6].flatMap(far => about(s, y, far)), from: [s.x, y, s.z] }), disc = (id, s, y) => ({ id, at: [s.x, y, s.z], r: wide(s) });
      // a line's name stands by an end of its track, or by one of the stations between, where it covers no station; a station's name keeps off its line's track
      let things = stops.map((t, i) => disc("s" + i, t.s, t.y));
      if (only == null) L.lines.forEach((l, i) => {
        const n = l.stops.length, by = [0, n - 1, n >> 1, n >> 2].map(k => byId.get(l.stops[k]));
        labels.push({ text: l.name, spots: [0.9, 1.3, 2, 3, 4.5].flatMap(far => by.flatMap(s => about(s, l.y, far).map(p => [...p, [s.x, l.y, s.z]]))), from: [0, l.y - 2, 0], plate: colour(i), run: () => pick(i), title: `Show the ${l.name} line alone` });
      });
      else {
        const { y, stops: own } = L.lines[only], way = ways[only], n = Math.ceil(way.long / tube);
        things = Array.from({ length: n + 1 }, (_, k) => { const p = way.at((k / n) * way.long).at; return { id: "t" + k, at: [p[0], y, p[1]], r: tube }; });
        for (const id of own) { const s = byId.get(id); labels.push({ note: id, text: clip(s.n.name, 28), at: [s.x, y, s.z], ...beside(s, y), run: () => visit(id), title: `Open ${s.n.name}` }); }
      }
      if (f) labels.unshift({ note: f.id, text: clip(f.n.name, 34), at: [f.x, Math.max(...f.ys), f.z], strong: true, dy: -20, run: () => visit(f.id), title: `Open ${f.n.name}` });
      frame.labels(labels, things);
      frame.chip(only != null ? `Line: ${L.lines[only].name}` : null, () => pick(only));
    }
    const turn = () => Math.atan2(stage.camera.position.x, stage.camera.position.z);   // which side the viewer stands on
    function visit(id) { selected = id; paint(); relabel(); invalidate(); onOpen(id); }
    // a line's name shows that line alone; pressing it again, or the chip, shows every line
    function pick(i) { only = only === i ? null : i; if (only != null) selected = hovered = null; paint(); relabel(); invalidate(); }
    const busiest = L.lines.map((l, i) => i).sort((x, y) => recent(y) - recent(x))[0];
    const hub = [...L.stations].sort((x, y) => y.lines.length - x.lines.length)[0];
    const insights = [];
    if (recent(busiest)) insights.push({ text: `${L.lines[busiest].name} is the busiest line: ${plural(recent(busiest), "mention")} in daily notes, last 30 days.`, label: "Show it", run: () => pick(busiest) });
    if (hub.lines.length > 1) insights.push({ text: `${hub.n.name} is on ${hub.lines.length} lines. If it goes out of date, each of those topics leans on something stale.`, label: "Open note", run: () => visit(hub.id) });
    frame.explain({
      plain: "Picture an underground railway with a floor for each line. A line is a topic and a station is a note. A shaft between floors is a note that two topics share.",
      about: "A line carries up to nine of its topic's most relied-on notes, in the order they stand on the flat map, plus up to two notes of other topics that share the most links with it (at least two). Neighbouring stations are not necessarily linked. A note linked from two topics puts both on it.",
      legend: [{ color: theme.palette[0], text: "line = a topic, one to a level" }, { color: WHITE, text: "white station = a note that connects topics" }, { color: "#ffe7a8", text: "train, or a wider station = named in recent daily notes" }], insights,
    });
    frame.controls({ lines: ["Pick a station to open its note, or a line's name to see it alone"] });
    stage.sky({ top: "#05070c", haze: EARTH });
    const face = () => { open.rotation.y = turn(); };
    face(); paint(); relabel();
    return {
      frame: face, fits: a => narrow(a) === shape, tick(t) { clock = t; drive(t); },
      // the wall and the street on it, so the opening view holds them too (not the bare floor in front); a line on its own fills the pane without them
      keep: view => { const yaw = view ? view.yaw : turn(); return only != null ? [] : bearings(12, 0).flatMap(a => [round(a + yaw, PIT + STREET, top + 2.6), round(a + yaw, PIT, floor)]); },
      targets: () => stops.filter(t => only == null || t.line === only).map(t => ({ at: [t.s.x, t.y, t.s.z], r: Math.max(t.s.r * 1.3, 0.8), key: { kind: "note", id: t.s.id, tip: `${t.s.n.name} · ${L.lines[t.line].name}` } })),
      click(k) { if (k.kind === "note") visit(k.id); },
      hover(k) { const h = k && k.kind === "note" ? k.id : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = next.selected && byId.has(next.selected) ? next.selected : null; if (selected) only = null; paint(); relabel(); } },
      stat,
      today: () => (recent(busiest) ? { text: `Busiest line: ${L.lines[busiest].name} · ${plural(recent(busiest), "mention")} in daily notes, last 30 days`, label: "Show it", run: () => pick(busiest) } : null),
      api: { layout: () => L, selected: () => selected, only: () => only, trains: () => L.lines.map((l, i) => trains.filter(t => t.line === i).length) },
      dispose() { scrap(stage.scene, model); solid.dispose(); faint.dispose(); },
    };
  },
};
