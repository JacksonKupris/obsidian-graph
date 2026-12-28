// Heat clock: when each topic comes up in your daily notes, and how long its open tasks have waited. Up to three dials: the
// days of the week, the months of the year and Waiting. Each ring is a topic (the busiest outside). On the first two a cell
// is one weekday or month: the hotter and, tilted, the taller, the more mentions then. On Waiting a cell counts the notes
// whose oldest open task has waited that long; past 90 days it is red. A yellow hand marks right now. It is a flat
// view: it opens looking straight down, a drag slides it, Tilt lifts the cells.
//   data.rhythm       { [clusterId]: { wd: [7 counts, Monday first], mo: [12 counts, January first] } } (what the plugin's engine writes)
//   data.nodes[]      cluster, inlinks, outlinks (the busiest note of a topic is the one to open from its ring),
//                     tasks (open tasks), taskAge (days the oldest has waited; age when the data has none)
//   data.timeline     { clusters: { [clusterId]: [mentions per week, oldest first] } }, for a picked topic's this week
//   inputs.now        a Date, for tests; today when left out · inputs.selected the host's selected note
//   onOpen(id) a note · onAction("triage") to go through the tasks one by one · onAction("graph") when there is nothing to show
import { Mesh, Group, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, MeshStandardMaterial, MeshLambertMaterial, LineSegments, LineBasicMaterial, SphereGeometry, CircleGeometry, TorusGeometry, LatheGeometry, Vector2, Vector3, Color, DoubleSide } from "three";
import { etched } from "../models/etched.js";
import { special, topicName } from "../notes.js";
import { plural, clip } from "../text.js";

export const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const RING0 = 3.2, STEP = 1.5, THICK = 1.2, HMAX = 2.2, MAX_RINGS = 12, MIN_MENTIONS = 3, NOW = "#fde047", RED = "#f87171", HOLD_DAYS = 90, OTHER = -1;
// the Waiting dial's bands: each runs up to and including its number of days
export const AGES = [{ upTo: 7, short: "≤1 wk", long: "up to a week" }, { upTo: 30, short: "≤1 mo", long: "1 to 4 weeks" }, { upTo: HOLD_DAYS, short: "≤3 mo", long: "1 to 3 months" },
  { upTo: 365, short: "≤1 yr", long: "3 to 12 months" }, { upTo: Infinity, short: "1 yr+", long: "over a year" }];
export const ageSlot = days => AGES.findIndex(a => days <= a.upTo);
export const waited = n => (n.taskAge != null ? n.taskAge : n.age) || 0;
export const BRASS = "#b08d57", RIM = 0.7, RIM_WIDE = 0.55, RIM_HIGH = 0.45, LEGIBLE = 3;   // where the rim starts past the outer ring; engraved marks closer than LEGIBLE pixels are hidden
// the bevelled profile of a dial's rim, from its inner edge r outwards
const bevel = r => [[r, 0], [r, RIM_HIGH - 0.12], [r + 0.12, RIM_HIGH], [r + RIM_WIDE - 0.12, RIM_HIGH], [r + RIM_WIDE, RIM_HIGH - 0.12], [r + RIM_WIDE, 0]].map(([x, y]) => new Vector2(x, y));
const TIME_DIALS = [{ key: "wd", n: 7, name: "WEEK", labels: WD }, { key: "mo", n: 12, name: "YEAR", labels: MO }];
const AGE_DIAL = { key: "age", n: AGES.length, name: "WAITING", labels: AGES.map(a => a.short) };
const ang = (s, n) => (s / n) * 2 * Math.PI - Math.PI / 2;

// the topics: one ring each for those mentioned often enough or holding open tasks. Past MAX_RINGS, or for tasks in no named
// topic, one "Other topics" ring takes the rest, so the Waiting dial counts every open task
function ringsOf(data) {
  const names = new Map(data.clusters.map(c => [c.id, topicName(c)])), tasked = data.nodes.filter(n => !special(n) && n.tasks > 0);
  const make = (cluster, name, v, notes) => ({ cluster, name, wd: v ? v.wd : new Array(7).fill(0), mo: v ? v.mo : new Array(12).fill(0), tot: v ? v.wd.reduce((a, b) => a + b, 0) : 0,
    tasked: [...notes].sort((a, b) => waited(b) - waited(a) || (a.id < b.id ? -1 : 1)), tasks: notes.reduce((s, n) => s + n.tasks, 0) });
  const rhythm = data.rhythm || {}, all = [...names.keys()].map(c => make(c, names.get(c), rhythm[c], tasked.filter(n => n.cluster === c)))
    .filter(r => r.tot >= MIN_MENTIONS || r.tasks).sort((a, b) => a.tot - b.tot || a.tasks - b.tasks || a.cluster - b.cluster);
  const orphans = tasked.filter(n => !names.has(n.cluster));
  const other = orphans.length > 0 || all.slice(0, -MAX_RINGS).some(r => r.tasks), keep = all.slice(-(other ? MAX_RINGS - 1 : MAX_RINGS));
  if (!other) return keep;
  const held = new Set(keep.map(r => r.cluster));
  return [make(OTHER, "Other topics", null, tasked.filter(n => !held.has(n.cluster))), ...keep];
}

// Where everything stands. Pure (no GPU), so tests check it.
//   rings [{ cluster, name, tot, wd, mo, tasks, tasked (notes, longest waiting first) }] busiest last (outermost)
//   dials [{ key, n, name, labels, centre [x, z], totals, peak }] (a dial with nothing to show is left out)
//   cells [{ dial, ring, s, v, t (share of the ring's fullest slot), cluster, a0, a1, r0, r1, h; on Waiting also tasks, holding }]
//   rOut · now { wd, mo, frac { wd, mo } } · tasks · notes · holding (notes waiting past HOLD_DAYS)
export function clockLayout(data, now = new Date(), vertical = false) {
  const rings = ringsOf(data), rOut = RING0 + rings.length * STEP, gap = 2 * rOut + 6;
  const rhythm = rings.some(r => r.tot >= MIN_MENTIONS), tasked = rings.flatMap(r => r.tasked);
  const kinds = [...(rhythm ? TIME_DIALS : []), ...(tasked.length ? [AGE_DIAL] : [])];
  const cells = [], dials = kinds.map((d, di) => {
    const totals = new Array(d.n).fill(0);
    rings.forEach((r, ri) => {
      const here = d.key === "age" ? AGES.map((_, s) => r.tasked.filter(n => ageSlot(waited(n)) === s)) : null;
      const values = here ? here.map(x => x.length) : r[d.key], mx = Math.max(1, ...values);
      for (let s = 0; s < d.n; s++) { const v = values[s], t = v / mx; totals[s] += v;
        cells.push({ dial: di, ring: ri, s, v, t, cluster: r.cluster, a0: ang(s, d.n), a1: ang(s + 1, d.n), r0: RING0 + ri * STEP, r1: RING0 + ri * STEP + THICK, h: v ? 0.15 + HMAX * t : 0.04,
          ...(here ? { tasks: here[s].reduce((a, n) => a + n.tasks, 0), holding: v > 0 && AGES[s].upTo > HOLD_DAYS } : {}) }); }
    });
    const c = (di - (kinds.length - 1) / 2) * gap;
    return { ...d, centre: vertical ? [0, c] : [c, 0], totals, peak: totals.indexOf(Math.max(...totals)) };
  });
  const wd = (now.getDay() + 6) % 7, dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), mo = now.getMonth();
  return { rings: dials.length ? rings : [], dials, cells, rOut, now: { wd, mo, frac: { wd: (wd + (now.getHours() + now.getMinutes() / 60) / 24) / 7, mo: (mo + (now.getDate() - 1 + now.getHours() / 24) / dim) / 12 } },
    tasks: tasked.reduce((s, n) => s + n.tasks, 0), notes: tasked.length, holding: tasked.filter(n => waited(n) > HOLD_DAYS).length };
}

// the busiest weekday and month of one ring (the first when two tie)
export const peakOf = (r, key) => r[key].indexOf(Math.max(...r[key]));

// one cell as a prism, its curved sides in steps of about CURVE so they read as curves. `at` holds the corners of its triangles, three
// numbers each: the whole top first (`top` corners, drawn brightest), then the walls.
const CURVE = Math.PI / 36, PAD = 0.012;
export function cellShape(c, centre) {
  const a0 = c.a0 + PAD, a1 = c.a1 - PAD, n = Math.max(1, Math.ceil((a1 - a0) / CURVE)), top = [], walls = [];
  const P = (a, r, y) => [centre[0] + Math.cos(a) * r, y, centre[1] + Math.sin(a) * r], face = (to, p, q, r, s) => to.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let k = 0; k < n; k++) {
    const a = a0 + ((a1 - a0) * k) / n, b = a0 + ((a1 - a0) * (k + 1)) / n;
    face(top, P(a, c.r0, c.h), P(b, c.r0, c.h), P(b, c.r1, c.h), P(a, c.r1, c.h));
    face(walls, P(a, c.r1, 0), P(b, c.r1, 0), P(b, c.r1, c.h), P(a, c.r1, c.h));
    face(walls, P(b, c.r0, 0), P(a, c.r0, 0), P(a, c.r0, c.h), P(b, c.r0, c.h));
  }
  face(walls, P(a0, c.r0, 0), P(a0, c.r1, 0), P(a0, c.r1, c.h), P(a0, c.r0, c.h));
  face(walls, P(a1, c.r1, 0), P(a1, c.r0, 0), P(a1, c.r0, c.h), P(a1, c.r1, c.h));
  return { at: [...top, ...walls], top: top.length / 3 };
}

export const clock = {
  id: "clock", name: "Heat clock", goal: "See when you work on each topic, and where tasks have waited longest.", hint: "When topics come up, and how long their open tasks have waited",
  home: { yaw: 0, pitch: 1.5, dist: 60, fill: 0.87, min: 20, max: 140, minPitch: 0.55, maxPitch: 1.5, pan: true }, night: true, stage: { fog: false, ambient: 1, lit: true, sun: 1.3, toSun: [-14, 30, -10], around: 0.35, glow: { strength: 0.3, radius: 0.4, threshold: 0.85 } },
  actions: ["graph", "triage"],
  build({ stage, frame, orbit, tilting, data, inputs, onOpen, onAction, theme, invalidate }) {
    const vertical = (stage.camera.aspect || 1) < 1, L = clockLayout(data, inputs.now ? new Date(inputs.now) : new Date(), vertical), add = o => { stage.scene.add(o); return o; };
    if (L.rings.length < 1) {
      const stat = () => "Nothing to show yet";
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["The Heat clock shows when each topic comes up in your daily notes, and how long open tasks have waited.", "There is nothing to show yet."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const colorOf = c => (c === OTHER ? "#94a3b8" : theme.palette[Math.max(0, data.clusters.findIndex(k => k.id === c)) % theme.palette.length]);
    const timed = L.dials.filter(d => d.key !== "age");   // the dials with a hand: right now means nothing on Waiting
    const base = new Color("#1f2933"), idle = new Color("#1a2027"), tint = new Color(), col = new Color();
    const at = (d, a, r) => [d.centre[0] + Math.cos(a) * r, d.centre[1] + Math.sin(a) * r];
    stage.sky({ top: "#02040a", haze: "#070b14" });   // a dark room, so the lit cells and the hand are the brightest things in it

    // one geometry for every cell: a prism per cell (top, outer and inner wall, two sides), coloured per vertex so a focus can dim the rest
    const pos = [], ranges = [];
    for (const c of L.cells) { const made = cellShape(c, L.dials[c.dial].centre); ranges.push([pos.length / 3, made.at.length / 3, made.top]); for (const v of made.at) pos.push(v); }
    const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pos, 3)), colours = new Float32BufferAttribute(new Float32Array(pos.length), 3);
    geo.setAttribute("color", colours);
    geo.computeVertexNormals();
    // enamel: the cell's colour is what it says, so the surface is matt: no shine that would wash one heat into the next
    const enamel = add(new Mesh(geo, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })));
    enamel.frustumCulled = false; enamel.castShadow = enamel.receiveShadow = true;

    // the instrument around the cells: a face plate, a bevelled brass rim with engraved marks (a long one at every slot's edge),
    // and a domed glass with one faint reflection along the rim. Scenery: never picked, and nothing of it lies over a cell but the glass
    const furniture = [], scales = [];
    const piece = (geometry, material, d, y = 0, parent = stage.scene) => { const o = new Mesh(geometry, material); o.position.set(d.centre[0], y, d.centre[1]); o.userData.backdrop = true; parent.add(o); furniture.push(o); return o; };
    const brass = new MeshStandardMaterial({ color: BRASS, metalness: 0.75, roughness: 0.34, side: DoubleSide });
    const plate = new MeshStandardMaterial({ color: "#0d131c", metalness: 0.2, roughness: 0.8 });
    const glass = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.018, depthWrite: false });
    const glint = new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.14, depthWrite: false });
    const engraving = new LineBasicMaterial({ color: "#241806" });
    const R = L.rOut + RIM, dome = HMAX + 1.1;
    L.dials.forEach(d => {
      piece(new CircleGeometry(R, 96).rotateX(-Math.PI / 2), plate, d, -0.03).receiveShadow = true;
      piece(new LatheGeometry(bevel(R), 128), brass, d).castShadow = true;
      piece(new TorusGeometry(RING0 - 0.6, 0.09, 8, 96).rotateX(Math.PI / 2), brass, d, 0.05);
      // a sphere's cap as wide as the rim and `dome` high
      const ball = (R * R + dome * dome) / (2 * dome);
      piece(new SphereGeometry(ball, 64, 16, 0, Math.PI * 2, 0, Math.asin(Math.min(1, R / ball))), glass, d, dome - ball);
      piece(new TorusGeometry(R + RIM_WIDE / 2, 0.05, 6, 48, Math.PI * 0.45).rotateX(Math.PI / 2), glint, d, RIM_HIGH + 0.08).rotation.y = Math.PI * 0.95;
      const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(etched(R + RIM_WIDE - 0.14, { ticks: d.n * 4, major: 4, short: 0.018, long: 0.036 }), 3));
      const marks = new LineSegments(g, engraving); marks.position.set(d.centre[0], RIM_HIGH + 0.012, d.centre[1]); marks.rotation.y = Math.PI / 2; marks.userData.backdrop = true;
      stage.scene.add(marks); scales.push({ marks, d, gap: (2 * Math.PI * (R + RIM_WIDE - 0.14)) / (d.n * 4) });
    });
    // engraved marks that would smear into one another on a small screen are left off
    const p0 = new Vector3(), p1 = new Vector3();
    function legible() {
      const wide = stage.canvas.clientWidth || 1, tall = stage.canvas.clientHeight || 1;
      for (const s of scales) {
        p0.set(s.d.centre[0], RIM_HIGH, s.d.centre[1] + R).project(stage.camera); p1.set(s.d.centre[0] + s.gap, RIM_HIGH, s.d.centre[1] + R).project(stage.camera);
        s.px = Math.hypot(((p1.x - p0.x) * wide) / 2, ((p1.y - p0.y) * tall) / 2); s.marks.visible = s.px >= LEGIBLE;
      }
    }

    // the hands: right now, on each dial, and the slice it falls in
    const hand = [], slot = [];
    timed.forEach(d => {
      const f = L.now.frac[d.key], a = ang(f * d.n, d.n), s = L.now[d.key], r0 = RING0 - 0.6, r1 = L.rOut + 0.4;
      // a machined blade: broad at its root, drawn to a point, with a ridge down the middle
      const P = (r, side, y) => { const [x, z] = at(d, a, r); return [x - Math.sin(a) * side, y, z + Math.cos(a) * side]; };
      const root = P(r0, 0, 0.36), tip = P(r1, 0, 0.36), l = P(r0 + 0.5, 0.2, 0.3), r = P(r0 + 0.5, -0.2, 0.3);
      for (const q of [root, l, tip, root, tip, r]) hand.push(...q);
      for (const e of [ang(s, d.n), ang(s + 1, d.n)]) { const [p, q] = at(d, e, r0), [u, v] = at(d, e, r1); slot.push(p, 0.3, q, u, 0.3, v); }
    });
    const line = (pts, opacity) => { const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3)); return add(new LineSegments(g, new LineBasicMaterial({ color: NOW, transparent: true, opacity }))); };
    const blades = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(hand, 3)); blades.computeVertexNormals();
    const bladeOf = add(new Mesh(blades, new MeshStandardMaterial({ color: NOW, emissive: NOW, emissiveIntensity: 0.2, metalness: 0.6, roughness: 0.3, side: DoubleSide }))); bladeOf.castShadow = true;
    const slotLines = line(slot, 0.55);
    const beads = timed.map(d => { const a = ang(L.now.frac[d.key] * d.n, d.n), [x, z] = at(d, a, L.rOut + 0.4), b = add(new Mesh(new SphereGeometry(0.4, 12, 8), new MeshBasicMaterial({ color: NOW }))); b.position.set(x, 0.3, z); return b; });

    const byRing = new Map(L.rings.map(r => [r.cluster, r]));
    const notesOf = c => (c === OTHER ? byRing.get(c).tasked : data.nodes.filter(n => n.cluster === c && !special(n))).slice().sort((a, b) => (b.inlinks + b.outlinks) - (a.inlinks + a.outlinks) || (a.id < b.id ? -1 : 1));
    const noteById = new Map(L.rings.flatMap(r => r.tasked.map(n => [n.id, { n, cluster: r.cluster }])));
    // what is chosen: a topic's ring (focus), a Waiting cell (picked) and a note with open tasks (selected)
    let focus = null, picked = null, selected = null, hovered = null;
    const isAge = c => L.dials[c.dial].key === "age", slotName = c => (isAge(c) ? AGES[c.s].long : L.dials[c.dial].labels[c.s]), share = c => Math.round((100 * c.v) / Math.max(1, byRing.get(c.cluster).tot));
    const cellOf = new Map(L.cells.map((c, i) => [`${c.dial}:${c.ring}:${c.s}`, i]));
    const waitingCell = id => { const e = noteById.get(id); return e && L.cells.find(c => isAge(c) && c.cluster === e.cluster && c.s === ageSlot(waited(e.n))); };
    const notesIn = c => byRing.get(c.cluster).tasked.filter(n => ageSlot(waited(n)) === c.s);
    const cellStat = c => `${clip(byRing.get(c.cluster).name, 28)} · ${slotName(c)} · ` + (isAge(c) ? `${plural(c.v, "note")} · ${plural(c.tasks, "open task")}` : plural(c.v, "mention"));
    const peaks = () => timed.map(d => d.labels[d.peak]).join(" · ");
    const stat = () => {
      if (hovered != null) return cellStat(L.cells[hovered]);
      if (selected) { const n = noteById.get(selected).n; return `${clip(n.name, 28)} · ${plural(n.tasks, "open task")} · waiting ${plural(waited(n), "day")}`; }
      if (picked != null) return cellStat(L.cells[picked]);
      if (focus != null) { const r = byRing.get(focus); return [clip(r.name, 28), ...(r.tot ? [`busiest ${WD[peakOf(r, "wd")]} · ${MO[peakOf(r, "mo")]} · ${plural(r.tot, "mention")}`] : []), ...(r.tasks ? [plural(r.tasks, "open task")] : [])].join(" · "); }
      return [plural(L.rings.length, "topic"), ...(timed.length ? [`busiest ${peaks()}`] : []), ...(L.tasks ? [plural(L.tasks, "open task")] : [])].join(" · ");
    };
    function paint() {
      const arr = colours.array;
      L.cells.forEach((c, i) => {
        const on = focus == null || c.cluster === focus, [start, count, top] = ranges[i], hot = i === hovered || i === picked;
        if (c.v) col.copy(base).lerp(tint.set(c.holding ? RED : colorOf(c.cluster)), c.holding ? 0.45 + 0.55 * c.t : 0.15 + 0.85 * c.t); else col.copy(idle);
        if (!on) col.multiplyScalar(0.3);
        if (hot) col.lerp(tint.set(theme.fg), 0.35);
        for (let v = 0; v < count; v++) { const k = v < top ? 1 : 0.62; arr[(start + v) * 3] = col.r * k; arr[(start + v) * 3 + 1] = col.g * k; arr[(start + v) * 3 + 2] = col.b * k; }
      });
      colours.needsUpdate = true;
      const labels = [];
      L.dials.forEach(d => {
        const now = d.key === "age" ? null : L.now[d.key];
        d.labels.forEach((t, s) => { const a = (ang(s, d.n) + ang(s + 1, d.n)) / 2, [x, z] = at(d, a, L.rOut + 1.6); labels.push({ text: t, at: [x, 0, z], color: s === now ? NOW : d.key === "age" && AGES[s].upTo > HOLD_DAYS ? "#fecaca" : "#e2e8f0" }); });
        labels.push({ text: d.name, at: [d.centre[0], 0, d.centre[1]], dy: -11, color: "#94a3b8" }, { text: d.key === "age" ? `${L.holding} past ${HOLD_DAYS} days` : `busiest: ${d.labels[d.peak]}`, at: [d.centre[0], 0, d.centre[1]], dy: 11, color: "#f8fafc" });
      });
      if (focus != null) { const n = notesOf(focus)[0], r = byRing.get(focus), d = L.dials[0], ri = L.rings.indexOf(r), [x, z] = at(d, ang(0, d.n), RING0 + ri * STEP + THICK / 2); labels.push({ text: clip(r.name, 26), at: [x, 0.5, z], strong: true, dy: -10, ...(n ? { run: () => onOpen(n.id), title: `Open ${n.name}` } : {}) }); }
      if (selected) { const c = waitingCell(selected), d = L.dials[c.dial], [x, z] = at(d, (c.a0 + c.a1) / 2, (c.r0 + c.r1) / 2), n = noteById.get(selected).n; labels.unshift({ text: clip(n.name, 30), at: [x, c.h + 0.5, z], strong: true, dy: -18, run: () => open(selected), title: `Open ${n.name}` }); }
      // the Waiting rings' scale: how many notes each raised cell stands for, when it is raised or its topic is picked
      L.cells.forEach(c => { if (!isAge(c) || !c.v || !(orbit.tilted || c.cluster === focus)) return; const d = L.dials[c.dial], [x, z] = at(d, (c.a0 + c.a1) / 2, (c.r0 + c.r1) / 2); labels.push({ text: String(c.v), at: [x, c.h + 0.05, z], color: "#ffffff" }); });
      frame.labels(labels); frame.stat(stat());
    }
    const redraw = () => { paint(); controls(); invalidate(); };
    function pick(c) { focus = focus === c && picked == null && !selected ? null : c; picked = selected = null; redraw(); }
    function pickCell(i) { const c = L.cells[i], off = picked === i && !selected; picked = off ? null : i; focus = off ? null : c.cluster; selected = null; redraw(); }
    function clear() { focus = picked = selected = null; redraw(); }
    function choose(id) { const e = noteById.get(id); if (e) { selected = id; focus = e.cluster; picked = hovered = null; redraw(); } }
    function open(id) { choose(id); onOpen(id); }
    const triage = () => onAction("triage");
    const held = L.rings.flatMap(r => r.tasked).filter(n => waited(n) > HOLD_DAYS).sort((a, b) => waited(b) - waited(a)), oldest = L.rings.flatMap(r => r.tasked).sort((a, b) => waited(b) - waited(a))[0];
    const concentrated = L.rings.filter(r => r.tot >= 10).map(r => ({ r, k: Math.max(...r.wd) / r.tot })).sort((a, b) => b.k - a.k)[0];
    const insights = [];
    if (held.length) insights.push({ text: `${plural(held.length, "note")} ${held.length === 1 ? "has" : "have"} a task waiting more than ${HOLD_DAYS} days. Each is either still wanted or can be crossed off.`, label: "Triage", run: triage });
    if (oldest && waited(oldest) > 30) insights.push({ text: `${clip(oldest.name, 40)} has waited longest: ${waited(oldest)} days.`, label: "Open note", run: () => open(oldest.id) });
    if (timed.length) insights.push({ text: `Mentions peak on ${timed[0].labels[timed[0].peak]} and in ${timed[1].labels[timed[1].peak]}.`, label: "Busiest topic", run: () => pick(L.rings[L.rings.length - 1].cluster) });
    if (concentrated && concentrated.k > 0.3) insights.push({ text: `${concentrated.r.name} clusters on ${WD[peakOf(concentrated.r, "wd")]}: ${Math.round(concentrated.k * 100)}% of its mentions.`, label: "Show its ring", run: () => pick(concentrated.r.cluster) });
    frame.explain({
      plain: "Picture clock faces where each topic is a ring. On the week and year faces a cell glows when the topic comes up in your daily notes then. On the Waiting face a cell shows notes whose open tasks have sat that long, red past three months.",
      about: `Each ring is a topic, the busiest outside. On the week and year dials a cell's heat, and its height when you tilt, is the topic's mentions on that weekday or month measured against its fullest one. It counts mentions in daily notes, not hours worked, and the yellow hand is right now. On the Waiting dial each note with open tasks counts once, by how long its oldest task has waited; pick a cell to open its notes and tick tasks off.`,
      legend: [{ color: theme.fg, text: "bright, tall = the topic comes up most then" }, { color: "#1f2933", text: "dark = comes up rarely, or nothing waiting" }, ...(L.tasks ? [{ color: RED, text: `red = open tasks waiting ${HOLD_DAYS}+ days` }] : []), ...(timed.length ? [{ color: NOW, text: "yellow hand = now" }] : [])], insights,
    });
    // a picked topic's mentions this week against its usual week
    const week = c => { const s = ((data.timeline || {}).clusters || {})[c]; if (!s || s.length < 2) return []; return [`This week ${plural(s[s.length - 1], "mention")} · usual ${(s.slice(0, -1).reduce((a, b) => a + b, 0) / (s.length - 1)).toFixed(1)}`]; };
    function controls() {
      const chosen = picked != null || selected, n = focus != null && !chosen ? notesOf(focus)[0] : null;
      const cell = selected ? waitingCell(selected) : picked != null ? L.cells[picked] : null, notes = cell ? notesIn(cell).slice(0, 3) : [];
      frame.controls({ lines: cell ? [`${byRing.get(cell.cluster).name} · ${AGES[cell.s].long}`, ...week(cell.cluster)] : focus != null ? [byRing.get(focus).name, ...week(focus)] : ["Pick a cell to see its topic"], buttons: [
        ...notes.map(x => ({ label: clip(x.name, 18), title: `Open ${x.name}, ${plural(x.tasks, "open task")}, waiting ${plural(waited(x), "day")}`, run: () => open(x.id) })),
        ...(n ? [{ label: `Open ${clip(n.name, 18)}`, title: `Open ${n.name}, the topic's most linked note`, run: () => onOpen(n.id) }] : []),
        ...(L.tasks ? [{ label: "Triage", main: true, title: "Go through the open tasks one by one", run: triage }] : []),
        ...(focus != null ? [{ label: "Clear", title: "Show every topic again", run: clear }] : []),
        tilting("Tilt into 3D: a cell is as tall as its heat", "Look straight down again")] });
    }
    if (inputs.selected) choose(inputs.selected);
    controls(); paint();
    const top = L.rings[L.rings.length - 1];
    return {
      targets: () => L.cells.map((c, i) => { const d = L.dials[c.dial], a = (c.a0 + c.a1) / 2, [x, z] = at(d, a, (c.r0 + c.r1) / 2), arc = ((c.a1 - c.a0) * (c.r0 + c.r1)) / 2;
        const tip = `${byRing.get(c.cluster).name} · ${slotName(c)} · ` + (isAge(c) ? `${plural(c.v, "note")}, ${plural(c.tasks, "open task")}` : `${plural(c.v, "mention")} (${share(c)}%)`);
        return { at: [x, c.h / 2, z], r: Math.max(0.55, Math.min(STEP * 0.6, arc * 0.4)), key: { kind: "ring", id: c.cluster, cell: i, tip } }; }),
      click(k) { if (k.kind !== "ring") return; const c = L.cells[k.cell]; if (isAge(c) && c.v) pickCell(k.cell); else pick(k.id); },
      hover(k) { const h = k && k.kind === "ring" ? k.cell : null; if (h !== hovered) { hovered = h; paint(); } },
      // the host's selection (its triage queue steps through notes): a note with open tasks shows on its Waiting cell
      update(next) {
        if (!("selected" in next) || next.selected === selected) return;
        if (noteById.has(next.selected)) choose(next.selected); else if (selected) clear();
      },
      // the hand's bead breathes, and the slice it stands in glows with it (one slow breath about every 4 seconds)
      frame: legible,
      tick(t) { const b = 0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / 4); beads.forEach(m => m.scale.setScalar(0.85 + 0.45 * b)); slotLines.material.opacity = 0.3 + 0.5 * b; },
      stat,
      today() {
        if (held.length) return { text: `${plural(held.length, "note")} ${held.length === 1 ? "has" : "have"} tasks waiting ${HOLD_DAYS}+ days · oldest: ${clip(held[0].name, 30)} (${waited(held[0])} days)`, label: "Triage", run: triage };
        if (!timed.length) return null;
        const w = L.now.wd, best = L.rings.filter(r => r.tot).map(r => ({ r, k: r.wd[w] / r.tot })).sort((a, b) => b.k - a.k)[0], n = best && notesOf(best.r.cluster)[0];
        return best && best.k > 0 ? { text: `It is ${WD[w]}: ${clip(best.r.name, 30)} usually comes up most on this day (${Math.round(best.k * 100)}% of its mentions)`, label: n ? "Open note" : "Show ring", run: () => (n ? onOpen(n.id) : pick(best.r.cluster)) } : null;
      },
      relabel: () => { paint(); controls(); },
      fits: aspect => (aspect < 1) === vertical,
      api: { engraved: () => scales.map(s => ({ shown: s.marks.visible, px: s.px })), furniture: () => furniture.length, beadScale: () => (beads[0] ? beads[0].scale.x : null), layout: () => L, focus: () => focus, selected: () => selected, hovered: () => hovered, tilted: () => orbit.tilted, rings: () => L.rings.length, cells: () => L.cells.length, vertical: () => vertical, cell: (d, r, s) => cellOf.get(`${d}:${r}:${s}`), top: () => top && top.cluster },
      dispose() {},
    };
  },
};
