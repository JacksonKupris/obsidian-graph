// Genome fold: the journals as one double thread folded inside a nucleus. A day is a bead the threads wind round, bigger and
// brighter the more notes it names; a stretch of days that belong together
// is a knot of one colour (inside it, days that name the same notes fold together), and a loop joins two days far apart in time that
// name the same notes, held by a ring at each end. Only the strongest loops are drawn until a day, a note or a loop is picked. Each
// knot has a soft territory of its colour, days buried among others are shaded, and dates are marked along the strand.
// Laid flat the strand unrolls into the diagonal of the grid the fold comes from: day against day, brighter where two days share more notes.
// It opens as a loose thread and folds itself up. A note sits among the days that name it. The folding is the plugin's (VGScience.genomeFold); this file draws it.
//   data.strand      { days, paths, ids, rows }: a day each, and the notes it names as indexes into ids
//   inputs.fold      the fold of those rows (contract.js, FOLD_SHAPE)
//   inputs.selected  the host's selected note
//   onOpen(path)     a note, or a day's journal
//   onAction("graph")   the host opens its main graph (the empty state's way out)
import { InstancedMesh, SphereGeometry, BoxGeometry, RingGeometry, TubeGeometry, CatmullRomCurve3, QuadraticBezierCurve3, Mesh, MeshStandardMaterial, MeshBasicMaterial, LineSegments, LineBasicMaterial, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3, Color, DoubleSide, TorusGeometry, Sprite, SpriteMaterial, AdditiveBlending, Curve, Points, PointsMaterial } from "three";
import { GLOW } from "../light.js";
import { importanceOf, hash } from "../notes.js";
import { plural, clip, dayLabel, daysApart } from "../text.js";
import { sparks, mix, softDot } from "../models/parts.js";
import { glide } from "../models/glide.js";
import { tag, whole } from "../veil.js";

export const SIZE = 18, MIN_DAYS = 4, LOOP = "#facc15", SHARED = "#7dd3fc", LOOPS = 10, TOP_NAMES = 6, MAP = 34, KNOT = 6.5, GAP = 2.5;
const SEG = 8;   // tube rings between one day and the next
const WIND = 0.42, TURNS = 1, ARRIVE = 2.6;   // how far out the two threads wind, turns a day, seconds to fold up on arrival
const CROWD = 1.8, DARKEST = 0.55, MARKS = 8, UNROLL = 1;   // how near counts as buried, the deepest shade, most date marks, seconds to unroll

// Where everything sits. Each stretch of days is a knot of its own: inside it the days keep the fold's distances (one
// scale a knot, so a long stretch is a bigger ball), and the knots stand in time order, left to right, or top to
// bottom when the pane is upright. A day the host's domains leave out belongs to the first. A note sits in the knot that
// names it most, among those days.
export function genomeLayout(strand, fold, upright = false) {
  const domains = !fold.n ? [] : fold.domains.length ? fold.domains : [[0, fold.n - 1]], domainOf = new Array(fold.n).fill(0), daysOf = new Map(), notes = new Map();
  domains.forEach(([a, b], d) => { for (let i = a; i <= b && i < fold.n; i++) domainOf[i] = d; });
  const raw = fold.X.map(p => [p[0] * SIZE, p[1] * SIZE, (p[2] || 0) * SIZE]), beads = raw.map(p => [...p]), knots = [];
  const along = upright ? 1 : 0, aside = upright ? 0 : 1, way = upright ? -1 : 1;
  let reached = 0;
  domains.forEach((_, d) => {
    const mine = beads.map((_, i) => i).filter(i => domainOf[i] === d), c = [0, 1, 2].map(k => mine.reduce((t, i) => t + raw[i][k] / mine.length, 0));
    const r = KNOT * Math.cbrt(mine.length / (fold.n / domains.length)), far = Math.max(0, ...mine.map(i => Math.hypot(...raw[i].map((v, k) => v - c[k]))));
    const at = [0, 0, 0];
    at[along] = way * (reached + r); at[aside] = (d % 2 ? -1 : 1) * r * (upright ? 1.5 : 0.8); at[2] = (d % 2 ? 1 : -1) * r * 0.25;
    reached += 2 * r + GAP;
    mine.forEach((i, k) => {
      // days the fold puts on one spot are spread round the knot's middle
      const off = far > 1e-9 ? raw[i].map((v, j) => (v - c[j]) * (r / far)) : [Math.cos(k * 2.4) * r * 0.6, (k / mine.length - 0.5) * r, Math.sin(k * 2.4) * r * 0.6];
      beads[i] = off.map((v, j) => v + at[j]);
    });
    knots.push({ c: at, r });
  });
  // a loop's arc bows to one side of the row of knots, further the longer it is
  const arcs = fold.loops.map(l => { const A = beads[l.a], B = beads[l.b], mid = [0, 1, 2].map(k => (A[k] + B[k]) / 2); mid[aside] += Math.hypot(...A.map((v, k) => v - B[k])) * (upright ? 0.28 : 0.42); return mid; });
  // the whole picture, arcs and all, is centred on the origin
  const drawn = [...beads, ...fold.loops.map((l, k) => arcs[k].map((v, j) => (v + (beads[l.a][j] + beads[l.b][j]) / 2) / 2))];
  const mid = [0, 1, 2].map(k => (Math.min(...drawn.map(p => p[k])) + Math.max(...drawn.map(p => p[k]))) / 2);
  for (const p of [...beads, ...arcs, ...knots.map(k => k.c)]) for (let k = 0; k < 3; k++) p[k] -= mid[k];
  strand.rows.forEach((row, i) => { for (const j of new Set(row)) { const id = strand.ids[j]; if (!daysOf.has(id)) daysOf.set(id, []); daysOf.get(id).push(i); } });
  for (const [id, days] of daysOf) {
    // the middle of those days (the latest stretch wins a tie), nudged its own way so two notes of the same days don't sit on each other
    const times = knots.map((_, d) => days.filter(i => domainOf[i] === d).length), home = times.lastIndexOf(Math.max(...times)), here = days.filter(i => domainOf[i] === home);
    const c = [0, 0, 0], h = hash(id), a = (h % 628) / 100, b = ((h >>> 10) % 314) / 100 - 1.57, r = SIZE * 0.07;
    for (const i of here) for (let k = 0; k < 3; k++) c[k] += beads[i][k] / here.length;
    notes.set(id, [c[0] + Math.cos(a) * Math.cos(b) * r, c[1] + Math.sin(b) * r, c[2] + Math.sin(a) * Math.cos(b) * r]);
  }
  return { beads, domainOf, daysOf, notes, knots, arcs };
}

// how much light reaches each day: less the more other days crowd round it
export function crevice(beads) {
  return beads.map(p => {
    let near = 0; for (const q of beads) if (q !== p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < CROWD) near++;
    return 1 - (1 - DARKEST) * Math.min(1, near / 8);
  });
}

// one of the two threads: wound round the strand's own line, `phase` radians round from the other
class Wound extends Curve {
  constructor(core, frames, turns, phase) { super(); Object.assign(this, { core, frames, turns, phase }); }
  getPoint(u, to = new Vector3()) {
    const rings = this.frames.normals.length - 1, k = Math.min(rings, Math.max(0, u * rings)), i = Math.min(rings - 1, Math.floor(k)), f = k - i;
    const a = u * this.turns * Math.PI * 2 + this.phase, c = Math.cos(a) * WIND, s = Math.sin(a) * WIND, N = this.frames.normals, B = this.frames.binormals;
    this.core.getPoint(u, to);
    for (const [j, axis] of [[0, "x"], [1, "y"], [2, "z"]]) to.setComponent(j, to.getComponent(j) + (N[i][axis] * (1 - f) + N[i + 1][axis] * f) * c + (B[i][axis] * (1 - f) + B[i + 1][axis] * f) * s);
    return to;
  }
  getPointAt(u, to) { return this.getPoint(u, to); }
  getTangentAt(u, to) { return this.getTangent(u, to); }
}

// the days a date is written by: the first of each month, or each seventh day when the strand covers few months; thinned
// evenly to at most `most`
export function dateMarks(days, most = MARKS) {
  const months = days.map((d, i) => i).filter(i => i && days[i].slice(0, 7) !== days[i - 1].slice(0, 7));
  const firsts = months.length >= 3 ? months : days.map((d, i) => i).filter(i => i && i % 7 === 0), every = Math.max(1, Math.ceil(firsts.length / most));
  return firsts.filter((_, k) => k % every === 0);
}

// the grid's squares: [{ a, b, count }] for every pair of days (a before b) that name a note in common
export function contacts(rows) {
  const sets = rows.map(r => new Set(r)), out = [];
  for (let a = 0; a < sets.length; a++) for (let b = a + 1; b < sets.length; b++) {
    let count = 0; for (const j of sets[a]) if (sets[b].has(j)) count++;
    if (count) out.push({ a, b, count });
  }
  return out;
}

export const genome = {
  id: "genome", name: "Genome fold", goal: "Find days far apart that dealt with the same notes.", hint: "The journals as one folded strand",
  time: true, home: { yaw: 0.3, pitch: 0.3, dist: 60, min: 12, max: 160 }, night: true, stage: { fog: [48, 112], ambient: 0.55, whole: true, glow: GLOW },
  actions: ["graph"],
  build({ stage, frame, orbit, tilting, data, inputs, onOpen, onAction, theme, invalidate }) {
    const strand = data.strand, fold = inputs.fold, n = fold.n;
    if (n < MIN_DAYS) {
      const stat = () => `${plural(n, "day")} of journals`;
      frame.stat(stat());
      frame.controls({ at: "centre", lines: [`Genome fold needs ${MIN_DAYS} days of journals that name notes.`, `${plural(n, "day")} so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const upright = (stage.camera.aspect || 1) < 1, G = genomeLayout(strand, fold, upright), byId = new Map(data.nodes.map(x => [x.id, x])), importance = importanceOf(data.nodes);
    const noteIds = [...G.notes.keys()].filter(id => byId.has(id)), weight = new Map(noteIds.map(id => [id, importance(byId.get(id))]));
    const size = id => 0.12 + 0.34 * Math.sqrt(Math.max(0, weight.get(id)));
    const pal = theme.palette, domainColour = d => pal[d % pal.length];
    const m = new Matrix4(), col = new Color();
    const add = o => { stage.scene.add(o); return o; };
    const narrow = upright;

    // the strand: one smooth line through the days, two threads wound round it, a colour a stretch, dimmed where it crosses from one to the next
    const curve = new CatmullRomCurve3(G.beads.map(p => new Vector3(...p)), false, "centripetal");
    // the tube's rings are spaced by day, not by length, so each ring knows which days it lies between
    curve.getPointAt = (u, to) => curve.getPoint(u, to); curve.getTangentAt = (u, to) => curve.getTangent(u, to);
    const rings = (n - 1) * SEG, sides = 5, tint = [], along3 = [], light = crevice(G.beads), ringPaths = Array.from({ length: rings + 1 }, (_, k) => strand.paths[Math.ceil(k / SEG)]);
    for (let k = 0; k <= rings; k++) {
      const i = Math.min(Math.floor(k / SEG), n - 2), a = G.domainOf[i], b = G.domainOf[i + 1], f = k / SEG - i;
      col.set(domainColour(f < 0.5 ? a : b)); if (a !== b) col.lerp(new Color(theme.bg), 0.55 * Math.sin(Math.PI * f));
      col.multiplyScalar(light[i] + (light[i + 1] - light[i]) * Math.max(0, Math.min(1, f)));
      along3.push(col.r, col.g, col.b);
      for (let s = 0; s <= sides; s++) tint.push(col.r, col.g, col.b);
    }
    // unrolled, the same strand lies along the grid's diagonal, day for day
    const straight = new CatmullRomCurve3(G.beads.map((_, i) => new Vector3(-MAP / 2 + (i + 0.5) * MAP / n, 0, -MAP / 2 + (i + 0.5) * MAP / n)), false, "centripetal");
    straight.getPointAt = (u, to) => straight.getPoint(u, to); straight.getTangentAt = (u, to) => straight.getTangent(u, to);
    const frames3 = curve.computeFrenetFrames(rings, false), flatFrames = straight.computeFrenetFrames(rings, false), laid = [];
    const threadMat = new MeshBasicMaterial({ vertexColors: true });
    const threads = [0, Math.PI].map(phase => {
      const geo = new TubeGeometry(new Wound(curve, frames3, (n - 1) * TURNS, phase), rings, 0.09, sides), down = new TubeGeometry(new Wound(straight, flatFrames, (n - 1) * TURNS, phase), rings, 0.09, sides);
      geo.setAttribute("color", new Float32BufferAttribute(tint, 3));
      geo.morphAttributes.position = [down.attributes.position]; geo.morphAttributes.normal = [down.attributes.normal];
      laid.push(down);
      const mesh = add(new Mesh(geo, threadMat));
      mesh.updateMorphTargets(); mesh.frustumCulled = false;
      return tag(mesh, ringPaths, sides + 1);   // the strand reaches as far as the days that are there
    });
    // rungs: what ties the two threads to each other, as in the double helix
    const centreOf = (mesh, ring) => { const p = mesh.geometry.attributes.position, c = [0, 0, 0]; for (let s = 0; s < sides; s++) { const v = ring * (sides + 1) + s; c[0] += p.getX(v) / sides; c[1] += p.getY(v) / sides; c[2] += p.getZ(v) / sides; } return c; };
    const rung = [], rungTint = [], rungPaths = [];
    for (let k = 1; k < rings; k += 2) { rung.push(...centreOf(threads[0], k), ...centreOf(threads[1], k)); for (let e = 0; e < 2; e++) rungTint.push(...along3.slice(k * 3, k * 3 + 3)); rungPaths.push(ringPaths[k]); }
    const rungs = add(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(rung, 3)).setAttribute("color", new Float32BufferAttribute(rungTint, 3)),
      new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false })));
    tag(rungs, rungPaths, 2).frustumCulled = false;
    // each day is a core: bigger and brighter the more notes it names
    const named = strand.rows.map(r => new Set(r).size), busiest = Math.max(1, ...named), weightOf = i => Math.sqrt(named[i] / busiest);
    const coreSize = i => 0.15 + 0.23 * weightOf(i), coreLight = i => 0.18 + 0.82 * weightOf(i);
    const halos = add(new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(G.beads.flat(), 3)).setAttribute("color", new Float32BufferAttribute(new Float32Array(n * 3), 3)),
      new PointsMaterial({ size: 3.2, map: softDot(), vertexColors: true, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false })));
    tag(halos, strand.paths).frustumCulled = false; halos.userData.backdrop = true;
    const days = add(new InstancedMesh(new SphereGeometry(1, 20, 14), new MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 }), n));
    const notes = add(new InstancedMesh(new SphereGeometry(1, 16, 12), new MeshStandardMaterial({ roughness: 0.4 }), Math.max(noteIds.length, 1)));
    tag(days, strand.paths); tag(notes, noteIds); notes.count = noteIds.length; notes.frustumCulled = days.frustumCulled = false;

    // two days and what both name: a loop is one of these, and so is any square of the grid
    function pairOf(a, b) {
      const ids = [...new Set(strand.rows[a].filter(j => strand.rows[b].includes(j)))].map(j => strand.ids[j]);
      const apart = daysApart(strand.days[a], strand.days[b]), pair = `${dayLabel(strand.days[a])} and ${dayLabel(strand.days[b])}`;
      return { a, b, ids, apart, pair, tip: `${pair}: ${plural(ids.length, "note")} named on both, ${plural(apart, "day")} apart` };
    }
    // loops: an arc from one day to the other, bowed outward, with a dot at its middle to press
    const gold = new MeshBasicMaterial({ color: LOOP, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false });
    const aura = new MeshBasicMaterial({ color: LOOP, transparent: true, opacity: 0.12, blending: AdditiveBlending, depthWrite: false });
    const dotGeo = new SphereGeometry(0.24, 12, 8), claspGeo = new TorusGeometry(0.62, 0.07, 8, 28), ahead = new Vector3(0, 0, 1);
    const pathsOf = (a, b) => [strand.paths[a], strand.paths[b]];
    const loops = fold.loops.map((l, k) => {
      const A = G.beads[l.a], B = G.beads[l.b], arc = new QuadraticBezierCurve3(new Vector3(...A), new Vector3(...G.arcs[k]), new Vector3(...B));
      const mid = arc.getPoint(0.5), body = add(new Mesh(new TubeGeometry(arc, 32, 0.035 + 0.015 * Math.min(4, l.count), 6), gold)), dot = add(new Mesh(dotGeo, gold));
      const halo = add(new Mesh(new TubeGeometry(arc, 32, 0.16 + 0.04 * Math.min(4, l.count), 6), aura));
      // a clasp: a ring round the strand at each of the two days
      const clasps = [l.a, l.b].map(i => { const c = add(new Mesh(claspGeo, gold)); c.position.set(...G.beads[i]); c.quaternion.setFromUnitVectors(ahead, curve.getTangent(i / (n - 1))); return c; });
      for (const o of [body, halo, dot, ...clasps]) whole(o, pathsOf(l.a, l.b));
      dot.position.copy(mid);
      return { ...pairOf(l.a, l.b), k, count: l.count, arc, body, halo, dot, clasps, mid: [mid.x, mid.y, mid.z] };
    });
    const strongest = [...loops].sort((a, b) => b.count - a.count || b.apart - a.apart || a.k - b.k);
    // the room each stretch takes up, as a soft cloud of its colour: scenery, never picked
    const dot = softDot();
    const clouds = G.knots.map((k, d) => {
      const c = add(new Sprite(new SpriteMaterial({ map: dot, color: domainColour(d), transparent: true, opacity: 0.2, depthWrite: false, blending: AdditiveBlending })));
      c.position.set(...k.c); c.scale.setScalar(k.r * 3.4); c.userData.backdrop = true;
      return whole(c, strand.paths[Math.min(fold.domains.length ? fold.domains[d][1] : n - 1, n - 1)]);
    });
    // the nucleus all of it is folded inside: a shell of motes round every day, and loose ones drifting within
    const reach = [0, 1, 2].map(k => Math.max(6, ...G.beads.map(p => Math.abs(p[k])))), fill = Math.max(...G.beads.map(p => Math.hypot(...p.map((v, k) => v / reach[k])))), radii = reach.map(v => v * Math.max(1, fill) / 0.85);
    const SHELL = 1400, LOOSE = 500, home = new Float32Array((SHELL + LOOSE) * 3);
    for (let i = 0; i < SHELL + LOOSE; i++) {
      const h = hash(`mote ${i}`), y = 1 - 2 * ((i + 0.5) / (i < SHELL ? SHELL : SHELL + LOOSE)) % 2, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y));
      const r = i < SHELL ? 0.96 + (h % 97) / 1200 : 0.25 + 0.65 * Math.cbrt((h % 1009) / 1009);
      home.set([Math.cos(a) * q * radii[0] * r, y * radii[1] * r, Math.sin(a) * q * radii[2] * r], i * 3);
    }
    const motes = add(new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(home.slice(), 3)),
      new PointsMaterial({ color: "#7c9cd6", size: 0.34, map: softDot(), transparent: true, opacity: 0.42, blending: AdditiveBlending, depthWrite: false })));
    motes.userData.backdrop = true; motes.frustumCulled = false;
    // they jiggle, as everything small in a cell does
    const drift = { object: motes, tick(t) { const p = motes.geometry.attributes.position; for (let i = SHELL; i < SHELL + LOOSE; i++) p.setXYZ(i, home[i * 3] + 0.3 * Math.sin(t * 0.9 + i), home[i * 3 + 1] + 0.3 * Math.sin(t * 0.7 + i * 1.7), home[i * 3 + 2] + 0.3 * Math.cos(t * 0.8 + i * 0.6)); p.needsUpdate = true; } };
    const marks = dateMarks(strand.days, narrow ? MARKS / 2 : MARKS), unroll = glide(UNROLL), arrive = glide(ARRIVE);
    let moving = null;   // while the strand unrolls or folds up: how far along the diagonal it is, 0 to 1
    const ringGeo = new RingGeometry(1, 1.18, 40), ring = c => add(new Mesh(ringGeo, new MeshBasicMaterial({ color: c, side: DoubleSide, fog: false })));
    const newest = ring(theme.fg), chosen = ring(theme.accent);
    newest.position.set(...G.beads[n - 1]); newest.scale.setScalar(0.62); whole(newest, strand.paths[n - 1]);
    const ties = add(new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.7 })));
    ties.frustumCulled = false;

    // the grid: column and row are days, oldest at the top left
    const step = MAP / n, along = i => -MAP / 2 + (i + 0.5) * step, cell = (i, j) => [along(i), 0, along(j)];
    const shared = contacts(strand.rows), most = shared.reduce((a, c) => Math.max(a, c.count), 1);
    const squares = [...G.beads.map((_, i) => ({ i, j: i })), ...shared.flatMap(c => [{ i: c.a, j: c.b, count: c.count }, { i: c.b, j: c.a, count: c.count }])];
    const looping = new Set(loops.map(l => `${l.a}-${l.b}`));
    const grid = add(new InstancedMesh(new BoxGeometry(step * 0.88, 0.1, step * 0.88), new MeshBasicMaterial({ fog: false, toneMapped: false }), squares.length));
    tag(grid, squares.map(q => pathsOf(q.i, q.j))).frustumCulled = false;
    const frames = [];
    fold.domains.forEach(([a, b], d) => {
      const lo = along(a) - step / 2, hi = along(Math.min(b, n - 1)) + step / 2, pts = [lo, 0.1, lo, hi, 0.1, lo, hi, 0.1, lo, hi, 0.1, hi, hi, 0.1, hi, lo, 0.1, hi, lo, 0.1, hi, lo, 0.1, lo];
      frames.push(add(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3)), new LineBasicMaterial({ color: domainColour(d), fog: false }))));
    });

    let selected = inputs.selected || null, hovered = null, shown = null;   // shown: the picked pair of days
    let flat = !orbit.tilted, visible = [];
    const focus = () => (hovered && G.notes.has(hovered) ? hovered : selected && G.notes.has(selected) ? selected : null);
    let overDay = null;
    // which loops are drawn: the picked one; else those of the pointed day or the picked note; else the strongest few
    function pickLoops() {
      const f = focus();
      if (shown) return loops.filter(L => L.a === shown.a && L.b === shown.b);
      const day = overDay === null ? [] : loops.filter(L => L.a === overDay || L.b === overDay);
      if (day.length) return day;
      if (f) return loops.filter(L => L.ids.includes(f));
      return strongest.slice(0, LOOPS);
    }

    // light: a pulse walks the strand from the oldest day to the newest (about 40 s), and sparks run along the drawn loops
    const TAIL = 7, walker = sparks(TAIL, (i, t) => curve.getPoint((((t * 5 - i * 0.18) % n + n) % n) / n).toArray(), { size: 4.5, color: "#e0f2fe", opacity: 1 });
    const RUN = LOOPS * 2, runners = sparks(RUN, (i, t) => { const many = visible.length, k = i % Math.max(1, 2 * many), L = visible[k % Math.max(1, many)]; return L ? L.arc.getPoint((t * 0.12 + (k >= many ? 0.5 : 0) + (k % many) * 0.137) % 1).toArray() : G.beads[n - 1]; }, { size: 4, color: LOOP, opacity: 1 });
    const lights = [walker, runners, drift]; let clock = 0;
    for (const f of lights) add(whole(f.object, strand.paths[n - 1]));   // lights run once the strand is whole
    stage.sky({ top: "#04060c", haze: "#0e121c" });

    const name = id => (byId.get(id) ? byId.get(id).name : id);
    const stat = () => `${plural(n, "day")} · ${plural(fold.domains.length, "stretch", "stretches")} · ${plural(fold.loops.length, "loop")}`;
    const best = strongest[0] || null;
    const topNames = [...noteIds].sort((a, b) => weight.get(b) - weight.get(a)).slice(0, narrow ? 4 : TOP_NAMES);
    const known = list => list.filter(id => byId.has(id));

    function paintStrand() {
      const f = focus(), mine = f ? new Set(G.daysOf.get(f)) : null, picked = shown ? new Set(shown.ids) : null;
      for (let i = 0; i < n; i++) {
        const ends = shown && (shown.a === i || shown.b === i), r = ends ? 0.55 : mine && mine.has(i) ? 0.45 : coreSize(i), faded = (mine && !mine.has(i)) || (shown && !ends);
        m.makeScale(r, r, r).setPosition(...G.beads[i]);
        days.setMatrixAt(i, m);
        days.setColorAt(i, col.set(domainColour(G.domainOf[i])).multiplyScalar(light[i]).multiplyScalar(faded ? 0.35 : 1));
        col.set(domainColour(G.domainOf[i])).multiplyScalar(coreLight(i) * (faded ? 0.15 : 1));
        halos.geometry.attributes.color.setXYZ(i, col.r, col.g, col.b);
      }
      halos.geometry.attributes.color.needsUpdate = true;
      noteIds.forEach((id, i) => {
        const r = size(id) * (id === f || (picked && picked.has(id)) ? 1.35 : 1);
        m.makeScale(r, r, r).setPosition(...G.notes.get(id));
        notes.setMatrixAt(i, m);
        notes.setColorAt(i, col.set(pal[(byId.get(id).cluster || 0) % pal.length]).multiplyScalar((picked && !picked.has(id)) || (f && id !== f) ? 0.25 : 0.8));
      });
      for (const mesh of [days, notes]) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; mesh.boundingSphere = null; }
      const pts = [];
      if (f) for (const i of G.daysOf.get(f)) pts.push(...G.notes.get(f), ...G.beads[i]);
      ties.geometry.dispose();
      tag(ties, f ? [...G.daysOf.get(f)].map(i => [f, strand.paths[i]]) : [], 2);
      ties.geometry = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3));
    }
    function paintGrid() {
      const f = focus(), mine = f ? new Set(G.daysOf.get(f)) : null;
      squares.forEach((q, k) => {
        const ends = shown && ((q.i === shown.a && q.j === shown.b) || (q.i === shown.b && q.j === shown.a));
        const lit = !shown && !mine ? true : ends || (mine && mine.has(q.i) && mine.has(q.j)) || (shown && q.i === q.j && (q.i === shown.a || q.i === shown.b));
        if (q.i === q.j) col.set(domainColour(G.domainOf[q.i]));
        else col.set(mix(theme.bg, looping.has(`${Math.min(q.i, q.j)}-${Math.max(q.i, q.j)}`) ? LOOP : SHARED, 0.3 + 0.7 * (q.count / most)));
        if (ends) col.set(theme.fg);
        if (!lit) col.lerp(new Color(theme.bg), 0.75);
        m.makeScale(1, 1, 1).setPosition(...cell(q.i, q.j));
        grid.setMatrixAt(k, m); grid.setColorAt(k, col);
      });
      grid.instanceMatrix.needsUpdate = true; if (grid.instanceColor) grid.instanceColor.needsUpdate = true; grid.boundingSphere = null;
    }
    // a day is opened one way, from its date on the picture or from its button
    const journal = i => ({ note: strand.paths[i], title: `Open the journal of ${strand.days[i]}`, run: () => onOpen(strand.paths[i]) });
    function names() {
      const f = focus(), labels = [];
      const note = (id, extra) => ({ note: id, text: clip(name(id), 26), at: G.notes.get(id), dy: 14, run: () => open(id), title: `Open ${name(id)}`, ...extra });
      if (flat) {
        fold.domains.forEach(([a, b], d) => { if (b - a >= 3) labels.push({ note: strand.paths[a], text: dayLabel(strand.days[a]), at: [along(a), 0, -MAP / 2 - 1], color: domainColour(d) }); });
        const ends = shown ? [shown.a, shown.b] : f ? G.daysOf.get(f).slice(-3) : [0, n - 1];
        for (const i of ends) labels.push({ note: strand.paths[i], text: dayLabel(strand.days[i]), at: [-MAP / 2 - 2.6, 0, along(i)], strong: !!shown, ...(shown ? journal(i) : {}) });
      } else {
        if (f) labels.push(note(f, { text: clip(name(f), 34), strong: true, dy: -22 }));
        if (shown) for (const i of [shown.a, shown.b]) labels.push({ text: dayLabel(strand.days[i]), at: G.beads[i], strong: true, dy: -20, ...journal(i) });
        if (!shown) fold.domains.forEach(([a, b], d) => { const k = G.knots[d]; if (b - a >= 3) labels.push({ note: strand.paths[Math.min(b, n - 1)], text: `${dayLabel(strand.days[a])} – ${dayLabel(strand.days[Math.min(b, n - 1)])}`, at: [k.c[0], k.c[1] - k.r, k.c[2]], color: domainColour(d), dy: 16, strong: true }); });
        for (const id of shown ? known(shown.ids).slice(0, 6) : f ? [] : topNames) if (id !== f) labels.push(note(id));
        // last in the list, so a month mark gives way to any name it would cover
        for (const i of marks) labels.push({ note: strand.paths[i], text: dayLabel(strand.days[i]), at: G.beads[i], dy: -10, ...journal(i) });
      }
      frame.labels(labels);
      frame.names(flat ? [] : noteIds.map(id => ({ id, title: clip(name(id), 28), at: () => G.notes.get(id), run: () => open(id) })));   // zoomed in, the middle names itself
    }
    function say() {
      const f = selected && G.notes.has(selected) && byId.has(selected) ? selected : null;
      const flip = tilting("Fold it back up", "Lay it flat as a grid of days");
      const clear = { label: "Clear", title: "Show the whole strand", run: () => choose(null) };
      let line = flat ? "A square is two days: press one" : "Pick a day, a note or a loop", buttons = best ? [{ label: "Strongest loop", main: true, title: best.tip, run: () => show(best) }] : [];
      if (shown) {
        const both = known(shown.ids);
        line = both.length ? `${shown.pair} both name ${clip(both.map(name).join(", "), narrow ? 40 : 80)}` : `${shown.pair} name no note in common`;
        buttons = [...both.slice(0, narrow ? 1 : 3).map(id => ({ label: clip(name(id), 18), title: `Open ${name(id)}`, run: () => open(id) })),
          ...(narrow ? [] : [shown.a, shown.b].map(i => ({ label: dayLabel(strand.days[i]), ...journal(i) }))), clear];
      } else if (f) {
        const its = loops.filter(L => L.ids.includes(f));
        line = `${clip(name(f), 40)} · named on ${plural(G.daysOf.get(f).length, "day")} · in ${plural(its.length, "loop")}`;
        buttons = [...(its.length ? [{ label: "Its strongest loop", title: its[0].tip, run: () => show(strongest.find(L => L.ids.includes(f))) }] : []), clear];
      }
      frame.controls({ lines: [line], buttons: [...buttons, flip] });
    }
    function paint() {
      visible = flat ? [] : pickLoops();
      for (const L of loops) for (const o of [L.body, L.halo, L.dot, ...L.clasps]) o.visible = visible.includes(L);
      for (const o of clouds) o.visible = !flat;
      for (const t of threads) t.morphTargetInfluences[0] = 0;
      for (const o of [...threads, rungs, halos, motes, days, notes, ties, walker.object]) o.visible = !flat;
      newest.visible = !flat; runners.object.visible = !flat && visible.length > 0;
      grid.visible = flat; for (const o of frames) o.visible = flat;
      chosen.visible = !flat && !!(selected && G.notes.has(selected) && byId.has(selected));
      if (chosen.visible) { chosen.position.set(...G.notes.get(selected)); chosen.scale.setScalar(size(selected) + 0.25); }
      if (flat) paintGrid(); else paintStrand();
      runners.tick(clock);   // onto the loops now drawn, also when nothing is moving
      names(); say(); frame.stat(stat());
    }
    function show(L) { shown = L; overDay = null; paint(); invalidate(); }
    function choose(id) { selected = id; shown = null; paint(); invalidate(); }
    // a note is opened one way, from its body or from its name: it becomes the selected one, and the host opens it
    function open(id) { selected = id; shown = null; paint(); invalidate(); onOpen(id); }
    const dayTip = i => `${strand.days[i]} · ${plural(new Set(strand.rows[i]).size, "note")} named`;
    const standing = [
      ...G.beads.map((p, i) => ({ at: p, r: 0.4, key: { kind: "day", id: i, notes: strand.paths[i], tip: dayTip(i) } })),
      ...noteIds.map(id => ({ at: G.notes.get(id), r: size(id), key: { kind: "note", id, tip: name(id) } })),
    ];
    const onGrid = [
      ...G.beads.map((_, i) => ({ at: cell(i, i), r: step * 0.45, key: { kind: "day", id: i, notes: strand.paths[i], tip: dayTip(i) } })),
      ...shared.flatMap(c => { const tip = pairOf(c.a, c.b).tip; return [[c.a, c.b], [c.b, c.a]].map(([i, j]) => ({ at: cell(i, j), r: step * 0.45, key: { kind: "cell", id: `${i}-${j}`, notes: pathsOf(i, j), tip } })); }),
    ];

    // the key names only what is drawn: beads and loops while it is folded, squares once it lies flat
    const explain = () => frame.explain({
      plain: "Picture your notes as what holds a chromosome folded. The double thread is your journal, one day after the next, and each bead it winds round is a day, bigger and brighter the more notes it names. A knot of one colour is a stretch of days, oldest first; inside it, days that name the same notes sit close. A gold loop joins two days far apart in time that name the same notes. Laid flat it is a grid of day against day: the brighter a square, the more notes those two days share.",
      about: `A loop is a subject you came back to: open it to see which notes.${fold.grade === "poor" ? " These days don't fit neatly into three dimensions, so read the distances inside a knot as rough and the grid as exact." : ""}`,
      legend: flat ? [{ color: SHARED, text: "square = two days, brighter the more notes they share" }] : [{ color: domainColour(0), text: "bead = a day, bigger = names more, one colour = days in a row" }, { color: LOOP, text: "gold loop = two days far apart that name the same notes" }],
      insights: best ? [{ text: `Strongest loop: ${best.pair} name the same ${plural(best.count, "note")}, ${plural(best.apart, "day")} apart.`, label: "Show it", run: () => show(best) }] : [],
    });
    explain();
    paint();
    arrive.run(1, 0);   // only a view that moves gets ticks: a still one is shown folded
    return {
      targets: () => (flat ? onGrid : [...standing, ...visible.map(L => ({ at: L.mid, r: 0.7, under: true, key: { kind: "loop", id: L.k, notes: pathsOf(L.a, L.b), tip: L.tip } }))]),
      click(k) {
        if (k.kind === "note") open(k.id);
        else if (k.kind === "day") onOpen(strand.paths[k.id]);
        else if (k.kind === "loop") show(loops[k.id]);
        else { const [i, j] = k.id.split("-").map(Number), a = Math.min(i, j), b = Math.max(i, j); show(loops.find(L => L.a === a && L.b === b) || pairOf(a, b)); }
      },
      hover(k) {
        const h = k && k.kind === "note" ? k.id : null, d = !flat && k && k.kind === "day" ? k.id : null;
        // a loop's own dot keeps the day's loops up, so the pointer can travel from the day to one of them
        if (k && k.kind === "loop") return;
        if (h !== hovered || d !== overDay) { hovered = h; overDay = d; paint(); }
      },
      // the rings face the viewer however the fold is turned
      frame() { newest.quaternion.copy(stage.camera.quaternion); chosen.quaternion.copy(stage.camera.quaternion); },
      relabel() { arrive.stop(); moving = null; flat = !orbit.tilted; overDay = hovered = null; explain(); unroll.run(flat ? 0 : 1, flat ? 1 : 0); paint(); invalidate(); },
      choices: { get: () => (shown ? { pair: [shown.a, shown.b] } : null), set(c) { const L = loops.find(q => q.a === c.pair[0] && q.b === c.pair[1]); if (L) show(L); } },
      update(next) { if ("selected" in next) { selected = next.selected || null; shown = null; paint(); } },
      tick(t, dt, unseen) {
        clock = t; for (const f of lights) f.tick(t);
        const step = arrive.step(t, unseen) || unroll.step(t, unseen);
        if (!step) return;
        if (step.done) { moving = null; paint(); return; }
        // part way: only the strand and its days, on their way between the fold and the grid's diagonal
        moving = step.value;
        days.visible = true;
        for (const s of threads) { s.visible = true; s.morphTargetInfluences[0] = moving; }
        for (const o of [rungs, halos, notes, ties, newest, chosen, walker.object, runners.object, ...clouds, ...loops.flatMap(L => [L.body, L.halo, L.dot, ...L.clasps])]) o.visible = false;
        for (let i = 0; i < n; i++) {
          const to = cell(i, i), p = G.beads[i].map((v, k) => v + (to[k] - v) * moving);
          days.setMatrixAt(i, m.makeScale(coreSize(i), coreSize(i), coreSize(i)).setPosition(...p));
          days.setColorAt(i, col.set(domainColour(G.domainOf[i])).multiplyScalar(light[i]));
        }
        days.instanceMatrix.needsUpdate = days.instanceColor.needsUpdate = true;
      },
      fits: aspect => (aspect < 1) === narrow,
      stat,
      today: () => (best ? { text: `Strongest loop: ${best.pair} name the same ${plural(best.count, "note")}, ${plural(best.apart, "day")} apart`, label: "Show them", run: () => show(best) } : null),
      api: { layout: () => G, loops: () => loops.map(L => ({ a: L.a, b: L.b, count: L.count, ids: L.ids, mid: L.mid })), drawn: () => visible.map(L => L.k).sort((a, b) => a - b), shown: () => (shown && shown.k !== undefined ? shown.k : null), pair: () => (shown ? { a: shown.a, b: shown.b, ids: shown.ids } : null), cell, selected: () => selected, notes: () => noteIds, show: k => show(loops[k]), marks: () => marks, unrolled: () => moving,
        beads: () => G.beads.map((_, i) => { days.getMatrixAt(i, m); return [m.elements[12], m.elements[13], m.elements[14]]; }),
        thread: i => threads.map(t => centreOf(t, i * SEG)),
        cores: () => named.map((_, i) => { days.getMatrixAt(i, m); const c = halos.geometry.attributes.color, base = new Color(domainColour(G.domainOf[i])); return { size: m.elements[0], light: (c.getX(i) + c.getY(i) + c.getZ(i)) / (base.r + base.g + base.b) }; }),
        envelope: () => ({ radii, dust: SHELL + LOOSE }),
        scenery: () => ({ clouds: clouds.filter(o => o.visible).length, clasps: loops.flatMap(L => L.clasps).filter(o => o.visible).length }) },
      dispose() { for (const f of lights) { stage.scene.remove(f.object); f.object.geometry.dispose(); f.object.material.dispose(); } gold.dispose(); aura.dispose(); threadMat.dispose(); dotGeo.dispose(); claspGeo.dispose(); dot.dispose(); for (const c of clouds) c.material.dispose(); for (const g of laid) g.dispose(); halos.material.dispose(); rungs.material.dispose(); ringGeo.dispose(); },
    };
  },
};
