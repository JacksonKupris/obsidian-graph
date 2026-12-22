// Subway: each topic is a line of its most relied-on notes, and each line runs on a level of its own, so lines that cross on
// the flat map pass over and under one another here. A note on two lines stands on both levels, joined by a shaft. The host
// owns the map (which notes are on which line, and where each stands seen from above); this view only gives it depth.
//   data.nodes[]     name, recent, bridge (optional)
//   inputs.subway    { lines: [{ c, name, stops: [note ids in track order] }], stations: [{ id, x, y }] }, the largest topic first
//   inputs.selected  the host's selected note
//   onOpen(id) a note · onAction("graph") when there are no lines
import { InstancedMesh, SphereGeometry, CylinderGeometry, MeshBasicMaterial, Matrix4, Color, Vector3, Quaternion } from "three";
import { plural, clip } from "../text.js";
import { tag } from "../veil.js";

export const RADIUS = 18, TALL = 1.15, GAP_MIN = 1.3, GAP_MAX = 7;
// a station's size, before a station that connects topics is drawn CONNECTS times bigger
export const R_MIN = 0.16, R_MAX = 0.55, CONNECTS = 1.25;
const WHITE = "#f8fafc";

// track runs diagonal first, then straight, as on the flat map: the corner and the end of one hop
export const legs = (a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.min(Math.abs(dx), Math.abs(dz));
  return [[a[0] + Math.sign(dx) * d, a[1] + Math.sign(dz) * d], b];
};

// Where everything stands. Pure (no GPU), so tests check it.
//   lines [{ c, name, y, stops, track [[x,y,z]...] }] · stations [{ id, n, x, z, lines [line index], ys, r, connects }] · gap · radius
export function subwayLayout(data, map) {
  const byId = new Map(data.nodes.map(n => [n.id, n])), at = new Map(map.stations.filter(s => byId.has(s.id)).map(s => [s.id, s]));
  const kept = map.lines.map(l => ({ ...l, stops: l.stops.filter(id => at.has(id)) })).filter(l => l.stops.length > 1);
  const used = [...new Set(kept.flatMap(l => l.stops))], xs = used.map(id => at.get(id).x), ys = used.map(id => at.get(id).y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const far = Math.max(1e-6, ...used.map(id => Math.hypot(at.get(id).x - cx, at.get(id).y - cy))), k = RADIUS / far;
  const place = id => [(at.get(id).x - cx) * k, (at.get(id).y - cy) * k];
  const gap = Math.min(GAP_MAX, Math.max(GAP_MIN, (TALL * RADIUS) / Math.max(1, kept.length - 1)));
  const lines = kept.map((l, i) => {
    const y = (kept.length - 1 - i) * gap, track = [];
    l.stops.forEach((id, j) => {
      const p = place(id);
      if (!j) track.push([p[0], y, p[1]]);
      else for (const [x, z] of legs(place(l.stops[j - 1]), p)) track.push([x, y, z]);
    });
    return { c: l.c, name: l.name, y, stops: l.stops, track };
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

const mix = (a, b, f) => new Color(a).lerp(new Color(b), f);

export const subway = {
  id: "subway", name: "Subway", hint: "Each topic as a line of its notes, one line to a level; shafts join the notes two lines share",
  time: true, home: { yaw: 0.5, pitch: 0.45, dist: 46, min: 8, max: 160 }, stage: { fog: [80, 240], ambient: 0.6, whole: true },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const L = subwayLayout(data, inputs.subway), add = o => { stage.scene.add(o); o.frustumCulled = false; return o; };
    if (!L.lines.length) {
      const stat = () => "No lines yet";
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["The Subway draws a line for each topic with notes that link to one another.", "There is none yet."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const colour = i => theme.palette[(L.lines[i].c || 0) % theme.palette.length], byId = new Map(L.stations.map(s => [s.id, s]));
    // a run of track or a shaft is a cylinder from one point to the next
    const m4 = new Matrix4(), q = new Quaternion(), UP = new Vector3(0, 1, 0), a = new Vector3(), b = new Vector3(), mid = new Vector3(), dir = new Vector3(), size = new Vector3();
    const pipes = [];
    L.lines.forEach((l, i) => l.track.forEach((p, j) => { if (j) pipes.push({ from: l.track[j - 1], to: p, r: 0.13, line: i }); }));
    for (const s of L.stations) if (s.ys.length > 1) pipes.push({ from: [s.x, Math.min(...s.ys), s.z], to: [s.x, Math.max(...s.ys), s.z], r: 0.07, shaft: s });
    const track = add(new InstancedMesh(new CylinderGeometry(1, 1, 1, 8), new MeshBasicMaterial(), pipes.length)); tag(track, pipes.map(p => (p.shaft ? p.shaft.id : null)));
    const stops = L.stations.flatMap(s => s.lines.map(i => ({ s, line: i, y: L.lines[i].y })));
    const balls = add(new InstancedMesh(new SphereGeometry(1, 14, 10), new MeshBasicMaterial(), stops.length)); tag(balls, stops.map(t => t.s.id));
    pipes.forEach((p, i) => {
      a.set(...p.from); b.set(...p.to); dir.subVectors(b, a); const len = dir.length();
      track.setMatrixAt(i, m4.compose(mid.addVectors(a, b).multiplyScalar(0.5), q.setFromUnitVectors(UP, len ? dir.normalize() : UP), size.set(p.r, Math.max(1e-3, len), p.r)));
    });
    stops.forEach((t, i) => { const r = t.s.r * (t.s.connects ? CONNECTS : 1); balls.setMatrixAt(i, m4.makeScale(r, r, r).setPosition(t.s.x, t.y, t.s.z)); });

    let selected = inputs.selected && byId.has(inputs.selected) ? inputs.selected : null, hovered = null, only = null;
    const focus = () => hovered || selected, connects = L.stations.filter(s => s.connects);
    // the lines on show: the one picked by its name, else the lines through the focused note, else all
    const shown = () => (only != null ? [only] : focus() ? byId.get(focus()).lines : null);
    const stat = () => {
      const f = focus() && byId.get(focus());
      if (f) return `${clip(f.n.name, 40)} · on ${f.lines.map(i => L.lines[i].name).join(" and ")}`;
      if (only != null) return `${L.lines[only].name} · ${plural(L.lines[only].stops.length, "station")}`;
      return `${plural(L.lines.length, "line")} · ${plural(L.stations.length, "station")} · ${connects.length} connect topics`;
    };
    function paint() {
      const on = shown(), dim = (c, lit) => mix(c, theme.bg, lit ? 0 : 0.82);
      pipes.forEach((p, i) => track.setColorAt(i, p.shaft ? dim(WHITE, !on || p.shaft.lines.some(l => on.includes(l))) : dim(colour(p.line), !on || on.includes(p.line))));
      stops.forEach((t, i) => balls.setColorAt(i, dim(t.s.connects ? WHITE : mix(colour(t.line), WHITE, 0.45), !on || on.includes(t.line))));
      track.instanceColor.needsUpdate = true; balls.instanceColor.needsUpdate = true;
      frame.stat(stat());
    }
    // names and the filter chip change only with a choice, never with the pointer: a name rebuilt as the mouse reaches it can't be pressed
    function relabel() {
      const f = selected && byId.get(selected);
      const labels = L.lines.map((l, i) => ({ text: l.name, at: l.track[0], color: colour(i), dy: -16, run: () => pick(i), title: `Show the ${l.name} line alone` }));
      if (only != null) for (const id of L.lines[only].stops) { const s = byId.get(id); labels.push({ note: id, text: clip(s.n.name, 28), at: [s.x, L.lines[only].y, s.z], dy: 18, run: () => open(id), title: `Open ${s.n.name}` }); }
      if (f) labels.unshift({ note: f.id, text: clip(f.n.name, 34), at: [f.x, Math.max(...f.ys), f.z], strong: true, dy: -20, run: () => open(f.id), title: `Open ${f.n.name}` });
      frame.labels(labels);
      frame.chip(only != null ? `Line: ${L.lines[only].name}` : null, () => pick(only));
    }
    function open(id) { selected = id; paint(); relabel(); invalidate(); onOpen(id); }
    // a line's name shows that line alone; pressing it again, or the chip, shows every line
    function pick(i) { only = only === i ? null : i; if (only != null) selected = hovered = null; paint(); relabel(); invalidate(); }
    const recent = i => L.lines[i].stops.reduce((s, id) => s + (byId.get(id).n.recent || 0), 0), busiest = L.lines.map((l, i) => i).sort((x, y) => recent(y) - recent(x))[0];
    const hub = [...L.stations].sort((x, y) => y.lines.length - x.lines.length)[0];
    const insights = [];
    if (recent(busiest)) insights.push({ text: `${L.lines[busiest].name} is the busiest line: ${plural(recent(busiest), "mention")} in daily notes, last 30 days.`, label: "Show it", run: () => pick(busiest) });
    if (hub.lines.length > 1) insights.push({ text: `${hub.n.name} is on ${hub.lines.length} lines. If it goes out of date, each of those topics leans on something stale.`, label: "Open note", run: () => open(hub.id) });
    frame.explain({
      plain: "Picture an underground railway with a floor for each line. A line is a topic and a station is a note. A shaft between floors is a note that two topics share.",
      about: "A line carries its topic's most relied-on notes, in the order they stand on the flat map, plus the notes of other topics it links to most. Neighbouring stations are not necessarily linked. A note linked from two topics puts both on it.",
      legend: [{ color: theme.palette[0], text: "line = topic, one to a level" }, { color: WHITE, text: "station that connects topics" }, { color: "#94a3b8", text: "bigger = named in recent daily notes" }], insights,
    });
    frame.controls({ lines: ["Pick a station to open its note, or a line's name to see it alone"] });
    paint(); relabel();
    return {
      targets: () => stops.map(t => ({ at: [t.s.x, t.y, t.s.z], r: Math.max(t.s.r * 1.3, 0.8), key: { kind: "note", id: t.s.id, tip: `${t.s.n.name} · ${L.lines[t.line].name}` } })),
      click(k) { if (k.kind === "note") open(k.id); },
      hover(k) { const h = k && k.kind === "note" ? k.id : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = next.selected && byId.has(next.selected) ? next.selected : null; if (selected) only = null; paint(); relabel(); } },
      stat,
      today: () => (recent(busiest) ? { text: `Busiest line: ${L.lines[busiest].name} · ${plural(recent(busiest), "mention")} in daily notes, last 30 days`, label: "Show it", run: () => pick(busiest) } : null),
      api: { layout: () => L, selected: () => selected, only: () => only },
      dispose() { for (const m of [track, balls]) { m.geometry.dispose(); m.material.dispose(); } },
    };
  },
};
