// Cosmos: the vault as a sky in three dimensions. A star sits on a map note, a planet holds what a search finds, a black hole
// holds the stale notes; every held note circles its body under gravity, and the notes nothing holds drift round the centre.
// Who holds whom and where everything starts come from sky.js, the pull from gravity.js.
//   data.nodes[]  moc, age, recent, cluster, tags, folder · data.links[] (link, moc) · data.wanted[] (id, name, refs)
//                 · data.quality.stale_days
//   inputs.bodies  the host's placed bodies (sky.js); left out, the vault's first sky · inputs.kept  note ids a black hole leaves
//                 a body's `name`, when the host gives one, is what it is called
//   inputs.proposals [{ type, target, name, kind, count }] bodies the host would add; Populate lists those the sky has no body for
//   and adds them all at once (onAction("add-body") for each); Arrange puts every body on its own orbit (onAction("move-body", { id, orbit: null }))
//   inputs.first { key, title, why, label } today's first job, or null; onAction("first-job", { key }) when its button is pressed
//   inputs.since { day, ids } the notes added or changed since the person's last visit, or null
//   inputs.declined [{ from, to }] suggested links the person has declined, kept by the host so they stay gone
//   onOpen(id) a note · onAction("graph") when there is nothing to put in the sky
//   onAction("move-body", { id, orbit }) when a body was dragged to a new orbit (null: the move was undone); saved as that
//   body's `orbit` in inputs.bodies, it starts there again
//   onAction("add-body", { body }) and onAction("remove-body", { id }) when a body was added or removed, or either undone;
//   the host adds it to inputs.bodies or takes it out
//   onAction("add-link", { from, to }) and onAction("decline-link", { from, to }) from a wormhole; the view writes nothing
import { Group, Mesh, Line, LineSegments, SphereGeometry, RingGeometry, TorusGeometry, BufferGeometry, Float32BufferAttribute, MeshBasicMaterial, LineBasicMaterial, Sprite, SpriteMaterial, PointLight, IcosahedronGeometry, Color, Matrix4, Vector3, Quaternion, AdditiveBlending, DoubleSide } from "three";
import { firstSky, arrange, holds, noteStart, gmOf, RING0, BIN_SEP, BODY_R, CORE, GM_CORE, holdOf, offers, healthOf } from "../sky.js";
import { advance, onOrbit, tiltOf, circleAt, deflect, apsides } from "../gravity.js";
import { special, activityOf, staleWords, hash } from "../notes.js";
import { copies, mix, scrap, softDot } from "../models/parts.js";
import { lensedHole } from "../models/lensed.js";
import { GLOW } from "../light.js";
import { plural, clip, dayLabel } from "../text.js";
import { tooFew } from "./few.js";
import { project, nearest } from "../pick.js";
import { tag, whole } from "../veil.js";

export const SCALE = 0.06;   // stage units to a unit of the sky
export const SIZE = { ...BODY_R, note: 5, free: 3.5, moon: 2.6 };
const MOONS = { most: 6, out: 7, turn: 0.025, color: "#cbd5e1" };   // task moons: how far outside their note, radians a frame
const HEALTH = { room: 20, thick: 0.045, colour: h => (h >= 70 ? "#4ade80" : h >= 40 ? "#facc15" : "#f87171") };   // the ring round a body
const SPIN = 0.12, SWIRL = 0.04;   // radians a second: a star's surface, its corona
const NIGHT = 0.82;                // how much of a planet's colour its night side hides
const GAS = ["#8b5cf6", "#2f9e8f", "#b4579a"], GAS_LAYERS = 18;   // the nebula's colours and how many layers of gas it has
const CLOUD = { r: 105, grow: 12, out: 0.74, bearing: 2.55, lift: 20, gm: 4 };   // its size by notes held, how far out and where it starts, its own weak pull
const ROCK = "#8b93a1";            // the colour of an unwritten note
const BELT = { at: 0.9, wide: 0.12, thick: 36, small: 4.5, big: 14, full: 8 };   // the belt's place in the sky's span, its depth, its rocks' sizes (biggest at 1 + full links)
// a comet's tails: how many notes get them, their length by how often a note is named (full at 1 + full), longer within `near`
// of what the note circles, the dust tail's share of that length and how far it bends back
const COMET = { most: 24, short: 45, long: 110, full: 8, near: 120, dust: 0.7, bend: 0.7, steps: 14 };
const TAIL = [
  { part: "gas", color: "#7dd3fc", bright: 0.9, wide: t => 2.6 * (1 - 0.7 * t) },
  { part: "dust", color: "#f3d9a4", bright: 0.55, wide: t => 2.5 + 9 * t },
];
// wormholes: this many at most, how high one arches for its length, its mouth, its waist for its mouth, the hoops along it,
// the points round a hoop, its winding threads, and which suggestions come first
const WORM = { most: 12, rise: 0.16, mouth: 9, waist: 0.22, hoops: 15, round: 16, threads: 4, wind: 1.5, spin: 0.012 };
const WORMS = { gap: "#f472b6", similar: "#c084fc", shared: "#c084fc" }, KINDS = Object.keys(WORMS);
// trails: the stretch of time one covers (frames), no more than this share of a trip round, its points, and the step it is
// worked out in
const WAKE = "#fde68a";
const TRAIL = { frames: 900, turn: 0.5, points: 32, step: 6 };
const KIND = { star: "Star", planet: "Planet", binary: "Pair", blackhole: "Black hole", repulsor: "Repulsor" };
const CAPTURE = 360;   // a planet let go this near a star circles it
const STRETCH = 3, CLOSE = [1.8, 4];   // a falling note is up to 1 + STRETCH times longer: fully at the first distance (in hole radii), not at all past the second
const PACE = 60, LABELS = 8, HOT = "#fff3d0", FIRE = "#f97316", NET = "#4f6fb8";
// the grid: how far a pull dips it, how broad a dip is, the deepest it goes, the gap under the lowest orbit, and its fineness
const WELL = 240, SOFT = 55, DEEPEST = 480, UNDER = 40, GRID = { lines: 37, points: 72 };

// The sky and where everything is in it. Pure (no GPU), so tests check it.
//   bodies [{ id, type, target, parent, gm, p, v }] parents before what circles them · notes [{ id, body, hold, gm, p, v }] held,
//   relative to their body · field [{ id, p }] held by nothing · t frames run
export function cosmosLayout(data, inputs = {}) {
  const asked = inputs.bodies || firstSky(data), placed = arrange(data, asked), own = new Map(asked.map(b => [b.id, b]));
  const bodies = [...placed].map(([id, at]) => ({ ...own.get(id), parent: at.parent, gm: at.gm, p: at.p.slice(), v: at.v.slice(), ...(at.fixed && { fixed: true }) }));
  const byId = new Map(data.nodes.map(n => [n.id, n])), held = holds(data, bodies, { kept: inputs.kept });
  const notes = [...held].filter(([id, h]) => own.has(h.body) && byId.has(id)).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, hold]) => {
    const s = noteStart(data, byId.get(id), hold, own.get(hold.body), placed.get(hold.body).fixed ? CORE : 1);
    return { id, body: hold.body, hold, gm: s.gm, p: s.p.slice(), v: s.v.slice() };
  });
  const anchors = new Set(bodies.flatMap(b => (b.type === "star" || b.type === "binary" ? [].concat(b.target || []) : [])));
  const field = data.nodes.filter(n => !special(n) && !held.has(n.id) && !anchors.has(n.id)).map(n => {
    const h = hash(n.id), g = hash("field " + n.id), r = RING0 * (0.12 + 0.46 * Math.sqrt((h % 1009) / 1009)), a = (g % 6283) / 1000;
    return { id: n.id, p: [Math.cos(a) * r, (((h >>> 10) % 101) - 50) * 0.6 * (1 - r / RING0), Math.sin(a) * r] };
  });
  const L = { asked, bodies, byBody: new Map(bodies.map(b => [b.id, b])), notes, field, cloud: null, belt: [], comets: [], worms: [], t: 0, passes: 0, seen: new Map(), met: new Set() };
  // the grid's level (under every orbit) and how far out it reaches
  const paths = bodies.flatMap(b => { const c = b.parent ? bodyAt(L, b.parent) : [0, 0, 0]; return orbitPath(b, 48).map(p => add(p, c)); });
  L.floor = Math.min(0, ...paths.map(p => p[1])) - UNDER;
  L.span = Math.max(RING0, ...paths.map(p => Math.hypot(p[0], p[2]))) * 1.25;
  // the notes with no links at all drift together in a cloud on a slow orbit of its own
  const linked = new Set(data.links.filter(l => l.kind === "link" || l.kind === "moc").flatMap(l => [l.source, l.target]));
  const alone = field.filter(f => !linked.has(f.id));
  if (alone.length) {
    const r = CLOUD.r + CLOUD.grow * Math.sqrt(alone.length);
    L.cloud = { p: [0, 0, 0], r, far: L.span * CLOUD.out };
    for (const f of alone) {
      const h = hash(f.id), g = hash("cloud " + f.id), d = r * (0.15 + 0.65 * Math.sqrt((h % 997) / 997));
      f.neb = { d, a: (g % 6283) / 1000, lift: (((h >>> 10) % 101) / 100 - 0.5) * 0.5 * r, dir: h % 5 ? 1 : -1 };   // a few swirl the other way
    }
  }
  // a note that is linked to and not written yet is a rock in a belt out at the edge
  L.belt = (data.wanted || []).map(w => {
    const h = hash(w.id), g = hash("rock " + w.id), r = L.span * (BELT.at + BELT.wide * ((h % 997) / 997 - 0.5)), refs = w.refs.length;
    return {
      id: w.id, name: w.name, refs, r, a: (g % 6283) / 1000, size: BELT.small + (BELT.big - BELT.small) * Math.min(1, (refs - 1) / BELT.full),
      shape: [1, 0.55 + ((g >>> 4) % 40) / 100, 0.55 + ((g >>> 11) % 40) / 100],
      axis: [((h >>> 3) % 21) - 10, ((h >>> 8) % 21) - 10 || 7, ((h >>> 13) % 21) - 10], rate: 0.004 + ((g >>> 17) % 100) / 8000,
      p: [0, (((g >>> 7) % 101) / 100 - 0.5) * BELT.thick, 0],
    };
  });
  // a note with open tasks has a moon for each, six at most
  const act = activityOf(data.nodes), tasked = (n, mine, size) => { const x = byId.get(n.id); return x.tasks > 0 && !special(x) ? [{ id: n.id, note: n, count: Math.min(MOONS.most, x.tasks), r: size(x) + MOONS.out }] : []; };
  L.mooned = [...L.notes.flatMap(n => tasked(n, n, x => SIZE.note + 2 * act(x))), ...L.field.flatMap(n => tasked(n, n, () => SIZE.free))];
  // a held note that recent daily notes name is a comet (one falling into the black hole is past that)
  L.comets = L.notes.filter(n => !n.hold.falling && byId.get(n.id).recent > 0)
    .map(n => ({ id: n.id, note: n, recent: byId.get(n.id).recent })).sort((p, q) => q.recent - p.recent || (p.id < q.id ? -1 : 1))
    .slice(0, COMET.most).map(c => ({ ...c, len: COMET.short + (COMET.long - COMET.short) * Math.min(1, (c.recent - 1) / COMET.full) }));
  L.worms = wormsOf(data, L, inputs.declined);
  drift(L);
  return L;
}
const pairOf = (a, b) => (a < b ? a + "\n" + b : b + "\n" + a);
// where a note is in the sky, as a function of the time: held, drifting free, or the star its map has become
function placeOf(L) {
  const at = new Map(L.field.map(f => [f.id, () => f.p]));
  for (const n of L.notes) at.set(n.id, () => noteAt(L, n));
  for (const b of L.bodies) {
    if (b.type === "star") at.set(b.target, () => bodyAt(L, b.id));
    else if (b.type === "binary") b.target.forEach((id, i) => at.set(id, () => add(bodyAt(L, b.id), pairAt(L, b, i))));
  }
  return at;
}
// the suggested links between notes in this sky that are neither written nor declined: seen together first, then the strongest
export function wormsOf(data, L, declined = []) {
  const at = placeOf(L), taken = new Set((declined || []).map(d => pairOf(d.from, d.to)));
  for (const l of data.links) if (l.kind === "link" || l.kind === "moc") taken.add(pairOf(l.source, l.target));
  const offered = data.links.filter(l => KINDS.includes(l.kind) && l.source !== l.target && at.has(l.source) && at.has(l.target))
    .sort((p, q) => KINDS.indexOf(p.kind) - KINDS.indexOf(q.kind) || (q.w || 0) - (p.w || 0) || (pairOf(p.source, p.target) < pairOf(q.source, q.target) ? -1 : 1));
  const out = [];
  for (const l of offered) {
    const key = pairOf(l.source, l.target);
    if (out.length === WORM.most || taken.has(key)) continue;
    taken.add(key);
    out.push({ id: key, from: l.source, to: l.target, kind: l.kind, why: l.why || "", a: at.get(l.source), b: at.get(l.target) });
  }
  return out;
}
// the middle of a wormhole where it is now, as points from one note to the other, arched over what lies between
export function wormPath(L, w, steps = WORM.hoops - 1) {
  const a = w.a(), b = w.b(), rise = WORM.rise * Math.hypot(...a.map((v, i) => b[i] - v));
  return Array.from({ length: steps + 1 }, (_, k) => {
    const t = k / steps, p = a.map((v, i) => v + (b[i] - v) * t);
    p[1] += 4 * t * (1 - t) * rise;
    return p;
  });
}
const unit = v => { const d = Math.hypot(...v) || 1; return v.map(x => x / d); };
// a comet's two tails where it is now, as points from the note outwards: the gas straight away from what it circles, the
// shorter dust curving back from the way it travels
export function tailsOf(L, c) {
  const n = c.note, from = noteAt(L, n), out = unit(n.p), speed = unit(n.v), along = speed.reduce((s, v, i) => s + v * out[i], 0);
  const back = unit(speed.map((v, i) => along * out[i] - v));
  const len = c.len * (0.6 + 0.4 * Math.min(1, COMET.near / (Math.hypot(...n.p) || 1)));
  const points = at => Array.from({ length: COMET.steps + 1 }, (_, k) => { const t = k / COMET.steps; return from.map((v, i) => v + at(t, i) * len); });
  return { gas: points((t, i) => out[i] * t), dust: points((t, i) => COMET.dust * (out[i] * t + COMET.bend * back[i] * t * t)) };
}
// where every task moon is now, going round its note on a tilted circle [{ id (the note), body, p }]
export function moonsOf(L) {
  return L.mooned.flatMap(({ id, note, count, r }) => {
    const middle = note.body ? noteAt(L, note) : note.p, start = (hash("moon " + id) % 628) / 100;
    return Array.from({ length: count }, (_, k) => {
      const a = start + (k / count) * 2 * Math.PI + L.t * MOONS.turn;
      return { id, body: note.body, p: add(middle, [Math.cos(a) * r, Math.sin(a) * r * 0.45, Math.sin(a) * r * 0.9]) };
    });
  });
}
// how long one trip round takes, in frames; a body that never comes back has no end to it
function periodOf(b) {
  const a = 1 / (2 / Math.hypot(...b.p) - b.v.reduce((s, v) => s + v * v, 0) / b.gm);
  return a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / b.gm) : Infinity;
}
// where each body has just been, newest first: its motion, and that of what it circles, run backwards. One for each body,
// one for each star of a pair [{ id, body, star, span, points }]
export function trailsOf(L) {
  return L.bodies.filter(b => !b.fixed).flatMap(b => {
    const chain = [];
    for (let at = b; at; at = at.parent && L.byBody.get(at.parent)) chain.push({ gm: at.gm, p: at.p.slice(), v: at.v.slice(), since: at.since });
    // no further back than the last time it, or what it circles, was moved
    const span = Math.min(TRAIL.frames, TRAIL.turn * periodOf(b), L.t - Math.max(...chain.map(c => c.since ?? -Infinity))), each = span / (TRAIL.points - 1);
    const middles = Array.from({ length: TRAIL.points }, (_, k) => {
      if (k) for (const s of chain) advance(s, s.gm, -each, TRAIL.step);
      return chain.reduce((sum, s) => add(sum, s.p), [0, 0, 0]);
    });
    if (b.type !== "binary") return [{ id: b.id, body: b.id, span, points: middles }];
    return [0, 1].map(star => ({ id: b.id + ":" + star, body: b.id, star, span, points: middles.map((p, k) => add(p, pairAt({ ...L, t: L.t - k * each }, b, star))) }));
  });
}
// how far the grid dips at (x, z): the pull of every body there, the nearer and heavier the deeper. pulls [{ gm, p }]
function dipOf(pulls, x, z) {
  let sum = 0;
  for (const { gm, p } of pulls) sum += gm / Math.hypot(p[0] - x, p[1], p[2] - z, SOFT);
  return Math.min(DEEPEST, sum * WELL);
}
const pullsOf = L => L.bodies.map(b => ({ gm: gmOf(b), p: bodyAt(L, b.id) }));
export const wellAt = (L, x, z) => dipOf(pullsOf(L), x, z);

// The sheet under the sky: a net of lines, two numbers (x, z) for each end of each short piece of line.
export function sheetPoints(span) {
  const flat = [], { lines, points } = GRID, to = (i, of) => -span + (2 * span * i) / (of - 1);
  for (let l = 0; l < lines; l++) {
    const c = to(l, lines);
    for (let i = 0; i + 1 < points; i++) flat.push(to(i, points), c, to(i + 1, points), c, c, to(i, points), c, to(i + 1, points));
  }
  return flat;
}
// Lets every point of the net down by dipOf, writing only the heights into out (x, y, z). It runs on every picture while
// a body is dragged, so: no Math.hypot (several times slower than a square root here), and a piece that starts where the
// piece before it ended takes that height instead of working it out again.
export function sink(out, flat, pulls, floor, scale) {
  const count = pulls.length, body = new Float64Array(count * 4);
  pulls.forEach(({ gm, p }, k) => body.set([p[0], p[2], p[1] * p[1] + SOFT * SOFT, gm], 4 * k));
  for (let i = 0, n = flat.length / 2; i < n; i++) {
    const x = flat[2 * i], z = flat[2 * i + 1];
    if (i >= 3 && flat[2 * i - 6] === x && flat[2 * i - 5] === z) { out[3 * i + 1] = out[3 * i - 8]; continue; }
    let sum = 0;
    for (let k = 0; k < 4 * count; k += 4) { const dx = body[k] - x, dz = body[k + 1] - z; sum += body[k + 3] / Math.sqrt(dx * dx + dz * dz + body[k + 2]); }
    out[3 * i + 1] = (floor - Math.min(DEEPEST, sum * WELL)) * scale;
  }
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export function bodyAt(L, id) {
  const b = L.byBody.get(id);
  return b.parent ? add(bodyAt(L, b.parent), b.p) : b.p.slice();
}
// where star i (0 or 1) of a pair is from the pair's middle: the two circle each other, opposite
export function pairAt(L, b, i) {
  const angle = L.t * Math.sqrt((2 * gmOf(b)) / BIN_SEP ** 3) + i * Math.PI;
  return onOrbit({ gm: 1, a: BIN_SEP / 2, angle, tilt: tiltOf([].concat(b.target).join("|")) }).p;
}
export function noteAt(L, n) {
  const centre = bodyAt(L, n.body);
  return add(n.hold.between === false ? add(centre, pairAt(L, L.byBody.get(n.body), n.hold.anchor)) : centre, n.p);
}
// the rocks, the cloud and the notes inside it, where they are at L.t
function drift(L) {
  for (const k of L.belt) {
    const a = k.a + L.t * Math.sqrt(GM_CORE / k.r ** 3);
    k.p[0] = Math.cos(a) * k.r; k.p[2] = Math.sin(a) * k.r;
  }
  const c = L.cloud;
  if (!c) return;
  const a = CLOUD.bearing + L.t * Math.sqrt(GM_CORE / c.far ** 3);
  c.p = [Math.cos(a) * c.far, CLOUD.lift, Math.sin(a) * c.far];
  for (const f of L.field) {
    if (!f.neb) continue;
    const { d, lift, dir } = f.neb, b = f.neb.a + dir * L.t * Math.sqrt(CLOUD.gm / d ** 3);
    f.p = [c.p[0] + Math.cos(b) * d * 0.9, c.p[1] + lift, c.p[2] + Math.sin(b) * d * 0.9];
  }
}
const LOOK = 5;                  // frames between looks for a close pass
const PASS = 0.5;                // how near is a close pass, in the two bodies' shared Hill radius
const BOUND = [2600, 520];       // the furthest a pass may send a body from the middle, or a planet from its star
// Bodies bend each other's course only when they sweep close: a constant pull would need friction to keep the sky together.
// Speed between the two is kept and momentum shared by strength. A pass that would throw either one out is left alone.
function passBys(L) {
  const all = L.bodies.filter(b => !b.fixed && gmOf(b) > 0), seen = new Map();
  const whole = (b, key) => { let sum = [0, 0, 0]; for (let at = b; at; at = at.parent && L.byBody.get(at.parent)) sum = add(sum, at[key]); return sum; };
  const minus = (a, b) => a.map((x, i) => x - b[i]), inner = L.bodies.some(b => b.fixed) ? BODY_R.blackhole * CORE * 4 : 0;
  const stays = (b, v) => { const [near, far] = apsides(b.p, v, b.gm); return far <= BOUND[b.parent ? 1 : 0] && near >= (b.parent ? BODY_R.star : inner); };
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const b = all[i], o = all[j];
    if (b.parent === o.id || o.parent === b.id) continue;
    const at = whole(b, "p"), to = whole(o, "p"), e = minus(at, to), w = minus(whole(b, "v"), whole(o, "v"));
    const key = b.id + "|" + o.id, closing = e.reduce((s, x, k) => s + x * w[k], 0);
    seen.set(key, closing);
    const gb = gmOf(b), go = gmOf(o), gm = gb + go, d = Math.hypot(...e), speed2 = w.reduce((s, x) => s + x * x, 0);
    const reach = PASS * ((Math.hypot(...at) + Math.hypot(...to)) / 2) * Math.cbrt(gm / (3 * GM_CORE));
    // the bend points them back together, so one meeting counts once: they have to draw apart before the next
    if (L.met.has(key)) { if (d > 2 * reach) L.met.delete(key); continue; }
    if (!(L.seen.get(key) < 0 && closing >= 0)) continue;   // only the step they are nearest
    if (d > reach || speed2 / 2 < gm / Math.max(d, 1)) continue;   // too far, or going round each other
    const change = minus(deflect(e, w, gm), w);
    const mine = b.v.map((x, k) => x + (change[k] * go) / gm), theirs = o.v.map((x, k) => x - (change[k] * gb) / gm);
    if (!stays(b, mine) || !stays(o, theirs)) continue;
    Object.assign(b, { v: mine, since: L.t }); Object.assign(o, { v: theirs, since: L.t });
    L.passes++; L.met.add(key);
  }
  L.seen = seen;
}
export function step(L, frames) {
  // a long step is taken in pieces, so no close pass falls between two looks
  const pieces = Math.max(1, Math.ceil(Math.abs(frames) / LOOK)), each = frames / pieces;
  for (let i = 0; i < pieces; i++) {
    for (const b of L.bodies) if (!b.fixed) advance(b, b.gm, each);
    for (const n of L.notes) advance(n, n.gm, each);
    L.t += each;
    passBys(L);
  }
  drift(L);
}
// a body let go at a place in the sky: it takes a round orbit from there, about the nearest star when it is a planet let
// go near one, otherwise about the core. Returns the orbit to save
export function moveBody(L, id, at) {
  const b = L.byBody.get(id);
  if (b.fixed) return { parent: null, p: b.p.slice(), v: b.v.slice() };
  const core = L.bodies.some(x => x.fixed) ? BODY_R.blackhole * CORE * 4 : 0, far = s => Math.hypot(...bodyAt(L, s.id).map((v, i) => v - at[i]));
  const star = b.type === "planet" ? L.bodies.filter(s => (s.type === "star" || s.type === "binary") && far(s) < CAPTURE).sort((p, q) => far(p) - far(q))[0] : null;
  let p = star ? at.map((v, i) => v - bodyAt(L, star.id)[i]) : at.slice();
  // let go on top of what it will circle, it sits beside it
  const gap = Math.max(20, star ? SIZE[star.type] + SIZE[b.type] : core), out = Math.hypot(...p);
  if (out < gap) p = (out > 1e-6 ? p.map(v => v / out) : [1, 0, 0]).map(v => v * gap);
  const turned = [b.p[1] * b.v[2] - b.p[2] * b.v[1], b.p[2] * b.v[0] - b.p[0] * b.v[2], b.p[0] * b.v[1] - b.p[1] * b.v[0]];
  Object.assign(b, { parent: star ? star.id : null, gm: holdOf(star), since: L.t });
  Object.assign(b, { p, v: circleAt(p, b.gm, turned) });
  drift(L);
  return { parent: b.parent, p: b.p.slice(), v: b.v.slice() };
}
const stateOf = b => ({ parent: b.parent, gm: b.gm, p: b.p.slice(), v: b.v.slice(), since: b.since });
// the sky with another list of bodies: every body that is listed as before carries on from where it is, with its notes
export function reshape(L, data, inputs) {
  const next = cosmosLayout(data, inputs), listed = new Map(L.asked.map(b => [b.id, JSON.stringify(b)]));
  next.t = L.t;
  for (const asked of next.asked) {
    const was = L.byBody.get(asked.id);
    if (was && listed.get(asked.id) === JSON.stringify(asked) && (!was.parent || next.byBody.has(was.parent))) Object.assign(next.byBody.get(asked.id), stateOf(was));
  }
  const notes = new Map(L.notes.map(n => [n.id, n]));
  for (const n of next.notes) { const was = notes.get(n.id); if (was && was.body === n.body) Object.assign(n, { p: was.p.slice(), v: was.v.slice() }); }
  drift(next);
  return next;
}
// a new body, let go at a place in the sky: the new sky, and the body with the orbit to save
export function addBody(L, data, inputs, body, at) {
  const next = reshape(L, data, { ...inputs, bodies: [...L.asked, body] });
  const made = next.byBody.get(body.id).fixed ? body : { ...body, orbit: moveBody(next, body.id, at) };
  next.asked = next.asked.map(b => (b.id === body.id ? made : b));
  return { L: next, body: made };
}
// the path a body is on, as points from what it circles: one trip round
// points the view has to hold: round every orbit (a moon's about where its body is now) and round the cloud's trip
export function keptIn(L, points = 24) {
  const trips = L.bodies.flatMap(b => { const c = b.parent ? bodyAt(L, b.parent) : [0, 0, 0]; return orbitPath(b, points).map(p => add(p, c)); });
  if (!L.cloud) return trips;
  const round = Array.from({ length: points }, (_, i) => { const a = (i / points) * 2 * Math.PI; const out = L.cloud.far + L.cloud.r / 2; return [Math.cos(a) * out, CLOUD.lift, Math.sin(a) * out]; });
  return trips.concat(round);
}

export function orbitPath(b, points = 128) {
  const r = Math.hypot(...b.p), speed2 = b.v.reduce((s, v) => s + v * v, 0), a = 1 / (2 / r - speed2 / b.gm);
  if (!(a > 0)) return [];
  const each = (2 * Math.PI * Math.sqrt(a ** 3 / b.gm)) / points, s = { p: b.p.slice(), v: b.v.slice() }, out = [s.p.slice()];
  for (let i = 0; i < points; i++) { advance(s, b.gm, each); out.push(s.p.slice()); }
  return out;
}

const AHEAD = new Vector3(0, 0, 1), spin = new Quaternion();
const stage3 = p => [p[0] * SCALE, p[1] * SCALE, p[2] * SCALE];

const staleHole = b => b.target == null || b.target === "stale";

export const cosmos = {
  id: "cosmos", name: "Cosmos", goal: "Look around your vault by map, and clear out what has gone stale.", hint: "The vault as a sky: stars on maps, planets on searches, a black hole holding the stale notes",
  time: true, home: { yaw: 0.5, pitch: 0.9, fill: 0.99, dist: 80, min: 8, max: 300 }, night: true, stage: { light: "camera", fog: false, ambient: 0.45, sun: 0.5, glow: GLOW },
  actions: ["graph", "add-link", "decline-link", "move-body", "add-body", "remove-body"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    let given = inputs || {}, L = cosmosLayout(data, given);
    let chosen = null, dealt = [];
    if (!L.bodies.length && !offers(data, L.asked).length) return tooFew(frame, onAction, plural(data.nodes.length, "note"), ["The Cosmos needs a map note that lists other notes, or stale notes."]);
    const byId = new Map(data.nodes.map(n => [n.id, n])), name = id => (byId.get(id) || { name: id }).name, act = activityOf(data.nodes);
    const colour = c => theme.palette[(c || 0) % theme.palette.length], colourOf = id => colour((byId.get(id) || {}).cluster);
    let targets = null;
    let model = null, tracks = null, drawnPasses = 0, moving = [], noteMesh = null, fieldMesh = null, rockMesh = null, tailMesh = null, moonMesh = null, health = new Map(), wormLines = [], wake = null, grid = null, labels = [], focus = null, over = false;
    let held = null, last = null;   // the body being dragged · the last change to the sky: what to say, and how to undo it
    let adding = null;              // null · "choose" a body to add · the one being placed
    let populating = false;
    const hidden = new Set(), layersOpen = { open: false };   // the layers switched off · whether their list is open   // the list of proposed bodies is open · how fast the sky moves, a multiple of normal
    const m = new Matrix4(), at3 = new Vector3(), way = new Vector3(), size3 = new Vector3(), turn = new Quaternion(), ALONG = new Vector3(1, 0, 0);
    let sizes = [], start = null, begun = null;
    const title = b => (b.name ? b.name : b.type === "blackhole" ? (staleHole(b) ? "Stale notes" : "Black hole") : b.type === "binary" ? b.target.map(name).join(" + ") : b.type === "star" ? name(b.target) : String(b.target).replace(/^tag:/, "#"));
    const topicOf = b => {
      const count = new Map();
      for (const n of L.notes) if (n.body === b.id) { const c = byId.get(n.id).cluster; count.set(c, (count.get(c) || 0) + 1); }
      return [...count].sort((p, q) => q[1] - p[1] || p[0] - q[0]).map(x => x[0])[0] || 0;
    };
    const heldBy = id => L.notes.filter(n => n.body === id).length;
    const tasksOf = id => { const n = byId.get(id); return n && n.tasks > 0 ? ` · ${plural(n.tasks, "open task")}` : ""; };
    const stat = () => `${plural(L.bodies.length, "body", "bodies")} ${L.bodies.length === 1 ? "holds" : "hold"} ${plural(L.notes.length, "note")}${L.field.length ? ` · ${L.field.length} drift free` : ""}`;

    // a sphere painted by shade(x, y, z) (each -1 to 1), which returns a colour
    const painted = (r, shade) => {
      const geo = new SphereGeometry(r, 48, 32), p = geo.getAttribute("position"), col = [], c = new Color();
      for (let i = 0; i < p.count; i++) { c.set(shade(p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r)); col.push(c.r, c.g, c.b); }
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      return geo;
    };
    const halo = (size, c, opacity) => {
      const s = new Sprite(new SpriteMaterial({ map: softDot(), color: c, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false }));
      s.scale.set(size, size, 1); s.userData.backdrop = true;
      return s;
    };
    // streamers of gas round a star, brightest at its edge, uneven all the way round; turned to face the viewer
    function corona(r, c, seed) {
      const geo = new RingGeometry(r * 0.98, r * 2.7, 96, 6), p = geo.getAttribute("position"), col = [], tone = new Color();
      for (let i = 0; i < p.count; i++) {
        const d = (Math.hypot(p.getX(i), p.getY(i)) / r - 0.98) / 1.72, a = Math.atan2(p.getY(i), p.getX(i));
        const ray = 0.5 + 0.3 * Math.sin(7 * a + seed) + 0.2 * Math.sin(17 * a - 2 * seed);
        tone.set(c).multiplyScalar(0.75 * Math.max(0, 1 - d / (0.35 + 0.65 * ray)) ** 2);
        col.push(tone.r, tone.g, tone.b);
      }
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      mesh.userData.backdrop = true;
      return mesh;
    }
    // the light of a companion on the side of a star that faces it (that side is the shell's +z)
    function glint(r, c) {
      const tone = new Color(), geo = new SphereGeometry(r * 1.02, 48, 32), p = geo.getAttribute("position"), col = [];
      for (let i = 0; i < p.count; i++) {
        tone.set(c).multiplyScalar(0.9 * Math.max(0, p.getZ(i) / (r * 1.02)) ** 2);
        col.push(tone.r, tone.g, tone.b);
      }
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      mesh.userData.backdrop = true;
      return mesh;
    }
    function star(r, c, seed, companion) {
      const g = new Group();
      // grains of hotter and cooler gas over the surface
      const grain = (x, y, z) => 0.5 + 0.25 * Math.sin(9 * x + seed) * Math.sin(11 * y - seed) + 0.25 * Math.sin(13 * z + 7 * x * y + seed);
      const surface = new Mesh(painted(r, (x, y, z) => mix(c, HOT, 0.05 + 0.6 * grain(x, y, z))), new MeshBasicMaterial({ vertexColors: true }));
      const crown = corona(r, c, seed), lit = companion ? glint(r, companion) : null;
      g.add(surface, crown, halo(r * 5, c, 0.4), halo(r * 9, c, 0.12));
      if (lit) g.add(lit);
      g.userData.sun = { surface, crown, lit, swirl: 0 };
      return g;
    }
    // the night over the side of a planet away from its light: a dark shell, clear towards +z
    function night(r) {
      const geo = new SphereGeometry(r * 1.012, 48, 32), p = geo.getAttribute("position"), col = [];
      for (let i = 0; i < p.count; i++) {
        const t = Math.min(1, Math.max(0, (0.3 - p.getZ(i) / (r * 1.012)) / 0.65));
        col.push(0, 0, 0.02, NIGHT * t * t * (3 - 2 * t));
      }
      geo.setAttribute("color", new Float32BufferAttribute(col, 4));
      const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
      mesh.userData.backdrop = true;
      return mesh;
    }
    // the star a planet is lit by: the one it circles, else the nearest; null when the sky has none
    function lightOf(b) {
      const stars = L.bodies.filter(s => s.type === "star" || s.type === "binary"), at = bodyAt(L, b.id);
      const far = s => Math.hypot(...bodyAt(L, s.id).map((v, i) => v - at[i]));
      return stars.find(s => s.id === b.parent) || stars.sort((p, q) => far(p) - far(q))[0] || null;
    }
    function planet(r, c, seed) {
      const g = new Group();
      const band = y => 0.5 + 0.5 * Math.sin(y * (7 + (seed % 5)) + (seed % 7) + 0.6 * Math.sin(y * 17));
      g.add(new Mesh(painted(r, (x, y, z) => mix(mix(c, "#0b1020", 0.45), mix(c, "#ffffff", 0.3), band(y + 0.04 * Math.sin(6 * x + 5 * z)))), new MeshBasicMaterial({ vertexColors: true })));
      const dark = night(r); g.add(dark); g.userData.dark = dark;
      g.add(new Mesh(new SphereGeometry(r * 1.08, 32, 20), new MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false })));
      g.rotation.z = 0.35;
      return g;
    }
    const line = (points, c, opacity) => new Line(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points.flatMap(stage3), 3)), new LineBasicMaterial({ color: c, transparent: true, opacity, depthWrite: false }));

    // a flat net of lines under the sky, each point let down by the pull above it
    function net() {
      const flat = sheetPoints(L.span), at = new Float32Array((flat.length / 2) * 3);
      for (let i = 0; i < flat.length / 2; i++) { at[3 * i] = flat[2 * i] * SCALE; at[3 * i + 2] = flat[2 * i + 1] * SCALE; }
      const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at, 3));
      const set = new LineSegments(geo, new LineBasicMaterial({ color: mix(theme.bg, NET, 0.7), transparent: true, opacity: 0.22, depthWrite: false }));
      set.userData = { backdrop: true, flat };
      set.frustumCulled = false;
      return set;
    }
    function letDown() {
      const p = grid.geometry.getAttribute("position");
      sink(p.array, grid.userData.flat, pullsOf(L), L.floor, SCALE);
      p.needsUpdate = true;
    }
    // layers of coloured gas, scattered through a flattened ball so that turning the view shows its depth
    function nebula(r, mine) {
      const g = new Group();
      for (let i = 0; i < GAS_LAYERS; i++) {
        const h = hash("gas " + i), at = k => ((h >>> k) % 201) / 100 - 1, size = r * (0.8 + 0.7 * (((h >>> 5) % 100) / 100));
        const puff = halo(size, GAS[i % GAS.length], mine ? 0.14 : 0.03);
        puff.position.set(at(0) * r * 0.65, at(8) * r * 0.3, at(16) * r * 0.65);
        g.add(puff);
      }
      g.userData.gas = r;
      return g;
    }
    // one lumpy stone, each face shaded as if lit from one side, so a tumbling rock shows that it turns
    function stone() {
      const g = new IcosahedronGeometry(1, 0), p = g.getAttribute("position"), shade = [], v = new Vector3(), a = new Vector3(), b = new Vector3(), d = new Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        v.multiplyScalar(0.75 + (hash(`stone ${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.z.toFixed(2)}`) % 50) / 100);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); d.fromBufferAttribute(p, i + 2).sub(a);
        const lit = 0.3 + 0.7 * Math.max(0, b.cross(d).normalize().dot(v.set(0.5, 0.7, 0.5).normalize()));
        shade.push(lit, lit, lit, lit, lit, lit, lit, lit, lit);
      }
      g.setAttribute("color", new Float32BufferAttribute(shade, 3));
      return g;
    }
    // a rock where it is now, turned as far as it has tumbled
    function tumble(k, mat) {
      at3.set(...stage3(k.p));
      turn.setFromAxisAngle(way.set(...k.axis).normalize(), k.a + L.t * k.rate);
      return mat.compose(at3, turn, size3.set(...k.shape).multiplyScalar(k.size * SCALE));
    }
    // every tail in one mesh, a soft ribbon: bright down its middle, fading to nothing at its edges and its end
    const ACROSS = 3, EACH = (COMET.steps + 1) * ACROSS;
    function ribbons() {
      const count = L.comets.length * TAIL.length, col = [], index = [], tone = new Color();
      L.comets.forEach(c => TAIL.forEach(tail => {
        for (let k = 0; k <= COMET.steps; k++) {
          const fade = (1 - k / COMET.steps) ** 1.4 * tail.bright * (lit(c.id, c.note.body) ? 1 : 0.12);
          for (let j = 0; j < ACROSS; j++) { tone.set(tail.color).multiplyScalar(j === 1 ? fade : 0); col.push(tone.r, tone.g, tone.b); }
        }
      }));
      for (let r = 0; r < count; r++) for (let k = 0; k < COMET.steps; k++) for (let j = 0; j < ACROSS - 1; j++) {
        const a = r * EACH + k * ACROSS + j, b = a + ACROSS;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
      const geo = new BufferGeometry();
      geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(count * EACH * 3), 3));
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      geo.setIndex(index);
      const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      mesh.userData.backdrop = true; mesh.frustumCulled = false;
      return mesh;
    }
    // the tails where their notes are now, each ribbon turned flat to the viewer
    function stream() {
      const pos = tailMesh.geometry.getAttribute("position"), here = new Vector3(), next = new Vector3(), side = new Vector3(), eye = new Vector3();
      let v = 0;
      for (const c of L.comets) {
        const tails = tailsOf(L, c);
        for (const tail of TAIL) {
          const path = tails[tail.part];
          path.forEach((p, k) => {
            const a = path[Math.max(0, k - 1)], b = path[Math.min(path.length - 1, k + 1)];
            here.set(...stage3(p)); next.set(...stage3(b)).sub(eye.set(...stage3(a)));
            side.crossVectors(next, eye.copy(stage.camera.position).sub(here)).normalize().multiplyScalar(tail.wide(k / COMET.steps) * SCALE);
            for (let j = -1; j <= 1; j++, v++) pos.setXYZ(v, here.x + j * side.x, here.y + j * side.y, here.z + j * side.z);
          });
        }
      }
      pos.needsUpdate = true;
    }
    // the trails: one set of lines, each bright at its body and fading to nothing where it was
    function arcs(shades) {
      const col = [], tone = new Color(), last = TRAIL.points - 1;
      for (const { c } of shades) for (let k = 0; k < last; k++) for (const end of [k, k + 1]) { tone.set(c).multiplyScalar((1 - end / last) ** 1.6); col.push(tone.r, tone.g, tone.b); }
      const geo = new BufferGeometry();
      geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(col.length), 3));
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      const lines = new LineSegments(geo, new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      lines.userData.backdrop = true; lines.frustumCulled = false;
      return lines;
    }
    function trace() {
      const pos = wake.geometry.getAttribute("position");
      let v = 0;
      for (const t of trailsOf(L)) for (let k = 0; k + 1 < t.points.length; k++) { pos.setXYZ(v++, ...stage3(t.points[k])); pos.setXYZ(v++, ...stage3(t.points[k + 1])); }
      pos.needsUpdate = true;
    }
    // each trail as drawn: how far its start is from its body, how long it is, how bright at its start and near its end, and
    // where its far end is
    function trails() {
      const pos = wake.geometry.getAttribute("position"), col = wake.geometry.getAttribute("color"), each = (TRAIL.points - 1) * 2;
      return trailsOf(L).map((t, i) => {
        const at = k => new Vector3().fromBufferAttribute(pos, i * each + k), bright = k => Math.max(col.getX(i * each + k), col.getY(i * each + k), col.getZ(i * each + k));
        let long = 0;
        for (let k = 0; k < each; k += 2) long += at(k).distanceTo(at(k + 1));
        const b = L.byBody.get(t.body), here = new Vector3(...stage3(t.star === undefined ? bodyAt(L, b.id) : add(bodyAt(L, b.id), pairAt(L, b, t.star))));
        return { id: t.id, off: at(0).distanceTo(here), long, head: bright(0), end: bright(each - 3), at: at(each - 1).toArray() };
      });
    }
    // a wormhole: hoops along its middle, wide at the two mouths and pinched at the waist, with threads winding through them
    const SPOKES = (WORM.hoops * WORM.round + (WORM.hoops - 1) * WORM.threads) * 2;
    function tunnel(w) {
      const mine = (!focus || [w.from, w.to].some(id => (L.notes.find(n => n.id === id) || {}).body === focus)) && (!chosen || chosen === w.id);
      const col = [], tone = new Color();
      for (let i = 0; i < SPOKES; i++) { tone.set(WORMS[w.kind]).multiplyScalar(mine ? (chosen === w.id ? 1 : 0.16) : 0.04); col.push(tone.r, tone.g, tone.b); }
      const geo = new BufferGeometry();
      geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(SPOKES * 3), 3));
      geo.setAttribute("color", new Float32BufferAttribute(col, 3));
      const lines = new LineSegments(geo, new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
      lines.userData.backdrop = true; lines.frustumCulled = false;
      return lines;
    }
    // the tunnels from where their notes are now, turning as the sky moves on
    function bore() {
      const along = new Vector3(), side = new Vector3(), up = new Vector3(), UP = new Vector3(0, 1, 0);
      L.worms.forEach((w, i) => {
        const pos = wormLines[i].geometry.getAttribute("position"), path = wormPath(L, w).map(p => new Vector3(...stage3(p))), last = path.length - 1;
        const hoops = path.map((c, k) => {
          along.copy(path[Math.min(last, k + 1)]).sub(path[Math.max(0, k - 1)]).normalize();
          side.crossVectors(along, UP).normalize(); up.crossVectors(side, along);
          const r = WORM.mouth * SCALE * (WORM.waist + (1 - WORM.waist) * Math.abs((2 * k) / last - 1) ** 1.6);
          return Array.from({ length: WORM.round }, (_, j) => {
            const a = (j / WORM.round) * 2 * Math.PI + L.t * WORM.spin + (k / last) * WORM.wind * Math.PI;
            return c.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
          });
        });
        let v = 0;
        const put = (p, q) => { pos.setXYZ(v++, p.x, p.y, p.z); pos.setXYZ(v++, q.x, q.y, q.z); };
        for (const hoop of hoops) hoop.forEach((p, j) => put(p, hoop[(j + 1) % WORM.round]));
        for (let k = 0; k < last; k++) for (let j = 0; j < WORM.threads; j++) { const s = (j * WORM.round) / WORM.threads; put(hoops[k][s], hoops[k + 1][s]); }
        pos.needsUpdate = true;
      });
    }
    // the line each body is on, drawn again when a close pass changes one
    function orbits() {
      const shown = tracks ? tracks.visible : true;
      if (tracks) { scrap(model, tracks); moving = moving.filter(m => m.g.parent); }
      tracks = new Group(); tracks.userData.layer = "orbits"; tracks.visible = shown; drawnPasses = L.passes;
      const rings = new Set();   // bodies that share a ring share its line
      for (const b of L.bodies) {
        const ring = `${b.parent}|${b.type === "blackhole" ? b.id : Math.round(Math.hypot(...b.p) / 20)}`;
        if (rings.has(ring)) continue;
        rings.add(ring);
        const path = line(orbitPath(b), !focus || focus === b.id ? theme.muted : mix(theme.muted, theme.bg, 0.82), 0.18);
        tracks.add(path);
        if (b.parent) moving.push({ g: path, at: () => bodyAt(L, b.parent) });
      }
      model.add(tracks);
    }
    function draw() {
      if (model) scrap(stage.scene, model);
      model = new Group(); moving = []; labels = []; health.clear(); tracks = null;
      orbits();
      grid = net(); grid.userData.layer = "grid"; model.add(grid);
      const shades = [];   // each trail's colour, in the order trailsOf gives them
      const faded = (c, mine) => (mine ? c : mix(c, theme.bg, 0.82));
      for (const b of L.bodies) {
        const mine = !focus || focus === b.id, c = faded(colour(b.type === "star" ? (byId.get(b.target) || {}).cluster : topicOf(b)), mine), r = SIZE[b.type] * SCALE, seed = hash(b.id) % 97;
        const parts = [];
        if (b.type === "star") parts.push({ g: star(r, c, seed), at: () => bodyAt(L, b.id) });
        else if (b.type === "binary") b.target.forEach((id, i) => parts.push({ g: star(r, faded(colourOf(id), mine), seed + i, faded(colourOf(b.target[1 - i]), mine)), at: () => add(bodyAt(L, b.id), pairAt(L, b, i)), toward: () => add(bodyAt(L, b.id), pairAt(L, b, 1 - i)) }));
        else if (b.type === "planet") parts.push({ g: planet(r, c, seed), at: () => bodyAt(L, b.id), light: () => { const s = lightOf(b); return { id: s && s.id, at: s ? bodyAt(L, s.id) : [0, 0, 0] }; } });
        else if (b.type === "blackhole") parts.push({ g: lensedHole(r * (b.fixed ? CORE : 1), { strength: mine ? 1 : 0.25 }), at: () => bodyAt(L, b.id) });
        else { const g = new Group(); g.add(new Mesh(new TorusGeometry(r, r * 0.12, 8, 48), new MeshBasicMaterial({ color: faded(theme.warn, mine) }))); g.userData.facing = g.children[0]; parts.push({ g, at: () => bodyAt(L, b.id) }); }
        const hp = b.type === "blackhole" || b.type === "repulsor" ? null : healthOf(data, L.notes.filter(n => n.body === b.id).map(n => n.id));
        if (hp != null) {
          health.set(b.id, hp);
          const out = ((b.type === "binary" ? BIN_SEP / 2 : 0) + SIZE[b.type] + HEALTH.room) * SCALE;
          parts.push({ g: healthRing(b.id, hp, out, faded(HEALTH.colour(hp), mine), faded(theme.muted, mine)), at: () => bodyAt(L, b.id) });
        }
        for (const p of parts) { model.add(p.g); moving.push(p); }
        if (b.type === "binary") b.target.forEach(id => shades.push({ c: faded(colourOf(id), mine) }));
        else shades.push({ c: b.type === "blackhole" ? faded(theme.warn, mine) : c });
        const at = [0, 0, 0], where = () => bodyAt(L, b.id);
        if (labels.length < LABELS) labels.push({ at, where, text: clip(title(b), 22), dy: -36, run: () => pick(b.id), title: `Only ${title(b)}` });
      }
      // one mesh for all the held notes, moved every step; a note edited or named lately is the brighter
      sizes = L.notes.map(n => (SIZE.note + 2 * act(byId.get(n.id))) * SCALE);
      noteMesh = copies(new SphereGeometry(1, 12, 8), new MeshBasicMaterial({ color: "#ffffff" }), L.notes, (n, i, mat) => {
        shape(n, sizes[i], mat);
        return faded(mix(colourOf(n.id), "#ffffff", 0.4 * act(byId.get(n.id))), lit(n.id, n.body));
      });
      model.add(tag(noteMesh, L.notes.map(n => n.id)));
      if (L.cloud) {
        const g = nebula(L.cloud.r * SCALE, !focus || focus === "cloud"), where = () => L.cloud.p;
        g.userData.layer = "nebula"; model.add(g); moving.push({ g, at: where });
        labels.push({ at: [0, 0, 0], where, text: "Unlinked notes", dy: -36, stack: true, run: () => pick("cloud"), title: "Only Unlinked notes" });
      }
      fieldMesh = copies(new SphereGeometry(SIZE.free * SCALE, 8, 6), new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 }), L.field, (f, i, mat) => {
        mat.setPosition(...stage3(f.p));
        return faded(colourOf(f.id), lit(f.id, f.neb ? "cloud" : null));
      });
      model.add(tag(fieldMesh, L.field.map(f => f.id)));
      rockMesh = copies(stone(), new MeshBasicMaterial({ vertexColors: true }), L.belt, (k, i, mat) => { tumble(k, mat); return faded(ROCK, !focus); });
      rockMesh.frustumCulled = false;
      rockMesh.userData.layer = "belt"; model.add(tag(rockMesh, L.belt.map(k => k.id)));
      tailMesh = ribbons();
      tailMesh.userData.layer = "comets"; model.add(tag(tailMesh, L.comets.map(c => c.id), TAIL.length * EACH));
      moonMesh = copies(new SphereGeometry(1, 8, 6), new MeshBasicMaterial({ color: "#ffffff" }), moonsOf(L), (moon, i, mat) => {
        orb(moon, mat);
        return faded(MOONS.color, lit(moon.id, moon.body));
      });
      moonMesh.frustumCulled = false; moonMesh.userData.backdrop = true;
      model.add(tag(moonMesh, moonsOf(L).map(moon => moon.id)));
      wake = arcs(shades);
      wake.userData.layer = "trails"; model.add(wake);
      wormLines = L.worms.map(w => whole(tunnel(w), [w.from, w.to]));
      for (const w of wormLines) w.userData.layer = "wormholes";
      if (wormLines.length) model.add(...wormLines);
      for (const o of model.children) if (o.userData.layer) o.visible = !hidden.has(o.userData.layer);
      stage.scene.add(model);
      place();
      frame.labels(labels); frame.stat(stat());
      // zoomed in, the notes nearest the middle say their names
      frame.names([...L.notes, ...L.field].filter(n => lit(n.id, n.body || (n.neb ? "cloud" : null))).map(n => ({ id: n.id, title: clip(name(n.id), 28), at: () => stage3(n.body ? noteAt(L, n) : n.p), run: () => onOpen(n.id) })));
      explain();
      const only = focused();
      frame.chip(only ? `Only ${clip(only.title, 28)}` : null, () => pick(null));
      controls();
    }
    const orb = (moon, mat) => { const r = SIZE.moon * SCALE; return mat.makeScale(r, r, r).setPosition(...stage3(moon.p)); };
    // a body's health as a ring round it that faces the viewer: a faint whole circle, and an arc from the top, clockwise,
    // as long as the body is healthy
    function healthRing(id, hp, r, colour, faint) {
      const g = new Group(), part = (arc, c, opacity) => new Mesh(new TorusGeometry(r, r * HEALTH.thick, 6, 96, arc), new MeshBasicMaterial({ color: c, transparent: true, opacity }));
      const whole = part(2 * Math.PI, faint, 0.22), arc = part(Math.max(0.001, (hp / 100) * 2 * Math.PI), colour, 0.9);
      arc.rotation.z = Math.PI / 2 - arc.geometry.parameters.arc;
      for (const m of [whole, arc]) { m.userData.backdrop = true; g.add(m); }
      g.userData.facing = g; g.userData.ring = { id, health: hp, arc };
      return g;
    }
    // each health ring as drawn: how much of the circle its arc covers, its colour, and how squarely it faces the viewer
    function rings() {
      const way = new Vector3(), ahead = new Vector3(), q = new Quaternion();
      return moving.filter(p => p.g.userData.ring).map(p => {
        const { id, health: hp, arc } = p.g.userData.ring;
        return { id, health: hp, share: arc.geometry.parameters.arc / (2 * Math.PI), colour: "#" + arc.material.color.getHexString(), facing: way.set(0, 0, 1).applyQuaternion(p.g.getWorldQuaternion(q)).dot(ahead.set(0, 0, 1).applyQuaternion(stage.camera.quaternion)) };
      });
    }
    // a held note's shape where it is now: round, or drawn out towards the black hole it falls into, the nearer the longer
    function shape(n, s, mat) {
      at3.set(...stage3(noteAt(L, n)));
      if (!n.hold.falling) return mat.makeScale(s, s, s).setPosition(at3);
      way.set(...stage3(bodyAt(L, n.body))).sub(at3);
      const big = L.byBody.get(n.body).fixed ? CORE : 1, near = SIZE.blackhole * big * CLOSE[0] * SCALE, far = SIZE.blackhole * big * CLOSE[1] * SCALE;
      const k = 1 + STRETCH * Math.min(1, Math.max(0, (far - way.length()) / (far - near)));
      return mat.compose(at3, turn.setFromUnitVectors(ALONG, way.normalize()), size3.set(s * k, s / Math.sqrt(k), s / Math.sqrt(k)));
    }
    // everything to where it is now
    function place() {
      for (const p of moving) {
        p.g.position.set(...stage3(p.at()));
        if (p.toward) p.g.userData.sun.lit.lookAt(...stage3(p.toward()));
        if (p.light) p.g.userData.dark.lookAt(...stage3(p.light().at));
      }
      L.notes.forEach((n, i) => noteMesh.setMatrixAt(i, shape(n, sizes[i], m)));
      noteMesh.instanceMatrix.needsUpdate = true;
      L.field.forEach((f, i) => { if (f.neb) fieldMesh.setMatrixAt(i, m.makeTranslation(...stage3(f.p))); });
      fieldMesh.instanceMatrix.needsUpdate = true;
      L.belt.forEach((k, i) => rockMesh.setMatrixAt(i, tumble(k, m)));
      rockMesh.instanceMatrix.needsUpdate = true;
      stream();
      moonsOf(L).forEach((moon, i) => moonMesh.setMatrixAt(i, orb(moon, m)));
      moonMesh.instanceMatrix.needsUpdate = true;
      bore();
      trace();
      for (const l of labels) stage3(l.where()).forEach((v, i) => { l.at[i] = v; });
      letDown();
    }
    // what each star shows now: how far its surface and corona have turned, how squarely the corona faces the viewer, and
    // for one of a pair how squarely its lit side faces the other (1 = exactly)
    function suns() {
      const way = new Vector3(), to = new Vector3(), q = new Quaternion();
      return moving.filter(p => p.g.userData.sun).map(p => {
        const { surface, crown, lit, swirl } = p.g.userData.sun;
        const corona = way.set(0, 0, 1).applyQuaternion(crown.getWorldQuaternion(q)).dot(to.set(0, 0, 1).applyQuaternion(stage.camera.quaternion));
        const seen = lit ? way.set(0, 0, 1).applyQuaternion(lit.getWorldQuaternion(q)).dot(to.set(...stage3(p.toward())).sub(p.g.position).normalize()) : null;
        return { turned: surface.rotation.y, swirl, corona, lit: seen };
      });
    }
    // what each planet shows now: its light, how squarely its day side faces it (1 = exactly), and how dark the far and near sides are
    function worlds() {
      const way = new Vector3(), to = new Vector3(), q = new Quaternion();
      return moving.filter(p => p.light).map(p => {
        const { dark } = p.g.userData, light = p.light(), at = dark.geometry.getAttribute("position"), col = dark.geometry.getAttribute("color");
        const day = way.set(0, 0, 1).applyQuaternion(dark.getWorldQuaternion(q)).dot(to.set(...stage3(light.at)).sub(p.g.position).normalize());
        let near = 0, far = 0;
        for (let i = 1; i < at.count; i++) { if (at.getZ(i) > at.getZ(near)) near = i; if (at.getZ(i) < at.getZ(far)) far = i; }
        return { star: light.id, day, night: col.getW(far), noon: col.getW(near) };
      });
    }
    const spotOf = (g, r) => { const q = project(stage, g.getWorldPosition(new Vector3()).toArray()); return q && { x: q.x, y: q.y, r: r * g.getWorldScale(new Vector3()).x * q.px, width: stage.canvas.clientWidth }; };
    // where each black hole is drawn now: the middle of its dark circle and that circle's radius on the canvas
    function holes() {
      return moving.filter(p => p.g.userData.shadow).map(p => ({ screen: spotOf(p.g, p.g.userData.shadow) }));
    }
    // each held note as drawn: how much longer than wide, how squarely its length points at its body, how far it is from it
    function falls() {
      const pos = new Vector3(), long = new Vector3(), side = new Vector3(), up = new Vector3(), to = new Vector3();
      return L.notes.map((n, i) => {
        noteMesh.getMatrixAt(i, m); m.extractBasis(long, side, up); pos.setFromMatrixPosition(m);
        to.set(...stage3(bodyAt(L, n.body))).sub(pos);
        const far = to.length();
        return { id: n.id, falling: !!n.hold.falling, stretch: long.length() / side.length(), toward: long.normalize().dot(to.normalize()), far };
      });
    }
    // the cloud as drawn: its layers, how far apart they are along the line of sight, how many of its notes lie inside it,
    // and how far it has come from where it started
    function gas() {
      const g = moving.map(p => p.g).find(x => x.userData.gas);
      if (!g) return null;
      const ahead = new Vector3(0, 0, 1).applyQuaternion(stage.camera.quaternion), at = new Vector3(), radius = g.userData.gas;
      const deep = g.children.map(c => c.getWorldPosition(at).dot(ahead));
      let notes = 0, inside = 0;
      L.field.forEach((f, i) => {
        if (!f.neb) return;
        fieldMesh.getMatrixAt(i, m); at.setFromMatrixPosition(m);
        notes++; if (at.distanceTo(g.position) <= radius) inside++;
      });
      start = start || g.position.clone();
      return { layers: g.children.length, radius, depth: Math.max(...deep) - Math.min(...deep), notes, inside, moved: g.position.distanceTo(start) };
    }
    // the rocks as drawn: how many, how many sizes, whether any is longer than wide, and how far the first has moved and turned
    function rocks() {
      const at = new Vector3(), q = new Quaternion(), s = new Vector3(), each = L.belt.map((k, i) => {
        rockMesh.getMatrixAt(i, m); m.decompose(at, q, s);
        return { at: at.clone(), q: q.clone(), s: s.clone() };
      });
      const one = each[0];
      begun = begun || one;
      return { count: rockMesh.count, sizes: new Set(each.map(e => e.s.x.toFixed(3))).size, uneven: each.some(e => e.s.x > e.s.y * 1.1),
        moved: one.at.distanceTo(begun.at), turned: one.q.angleTo(begun.q) };
    }
    // each comet as drawn: how long its tails are, how squarely the gas one points away from what the note circles, how far
    // the dust one bends, where it starts and how far that is from the note
    function comets() {
      const pos = tailMesh.geometry.getAttribute("position"), note = new Vector3();
      const mid = (ribbon, k) => new Vector3().fromBufferAttribute(pos, ribbon * EACH + k * ACROSS + 1);
      return L.comets.map((c, i) => {
        const half = COMET.steps / 2, from = mid(2 * i, 0), gas = mid(2 * i, COMET.steps).sub(from);
        const start = mid(2 * i + 1, 0), chord = mid(2 * i + 1, COMET.steps).sub(start), bow = mid(2 * i + 1, half).sub(start);
        noteMesh.getMatrixAt(L.notes.indexOf(c.note), m); note.setFromMatrixPosition(m);
        return { id: c.id, gas: gas.length(), dust: chord.length(), away: gas.clone().normalize().dot(new Vector3(...c.note.p).normalize()),
          bend: bow.cross(chord).length() / chord.lengthSq(), at: from.toArray(), off: from.distanceTo(note) };
      });
    }
    // each wormhole as drawn: how far its mouths are from its two notes, how high it arches over a straight line, and where
    // its first mouth is
    function worms() {
      return L.worms.map((w, i) => {
        const pos = wormLines[i].geometry.getAttribute("position");
        const hoop = k => Array.from({ length: WORM.round }, (_, j) => new Vector3().fromBufferAttribute(pos, (k * WORM.round + j) * 2))
          .reduce((s, p) => s.add(p), new Vector3()).divideScalar(WORM.round);
        const a = hoop(0), b = hoop(WORM.hoops - 1), mid = hoop((WORM.hoops - 1) / 2);
        const off = Math.max(a.distanceTo(new Vector3(...stage3(w.a()))), b.distanceTo(new Vector3(...stage3(w.b()))));
        return { id: w.id, from: w.from, to: w.to, off, rise: mid.y - (a.y + b.y) / 2, at: a.toArray() };
      });
    }
    // the deepest point of the grid as drawn: where it is, and how far under the level
    function dip() {
      const p = grid.geometry.getAttribute("position");
      let low = 0;
      for (let i = 1; i < p.count; i++) if (p.getY(i) < p.getY(low)) low = i;
      return { x: p.getX(low), z: p.getZ(low), drop: L.floor * SCALE - p.getY(low) };
    }
    // the notes added or changed since the last visit that this sky draws
    const visited = () => { const ids = new Set((given.since && given.since.ids) || []); return [...L.notes, ...L.field].filter(n => ids.has(n.id)); };
    // the one rule for what stays lit while the sky is narrowed: a note by its id and whatever holds it
    const lit = (id, body) => !focus || (focus === "since" ? ((given.since && given.since.ids) || []).includes(id) : focus === body);
    // what the view is narrowed to: a body, the cloud or what is new, as { title, count }
    function focused() {
      if (focus === "since") { const n = visited().length; return n ? { title: "Since your last visit", count: n } : null; }
      if (focus === "cloud") return L.cloud && { title: "Unlinked notes", count: L.field.filter(f => f.neb).length };
      const b = focus && L.byBody.get(focus);
      return b ? { title: title(b), count: heldBy(b.id) } : null;
    }
    function controls() {
      const b = focus && L.byBody.get(focus), only = focused(), buttons = [], w = offer();
      if (w) {
        frame.controls({ lines: [`Link ${name(w.from)} to ${name(w.to)}?`, w.why || "Suggested by the analysis"], buttons: [
          { label: "Add link", main: true, title: "Add this link", run: () => settle("add-link") },
          { label: "Decline", title: "Skip this link", run: () => settle("decline-link") },
          { label: `Open ${clip(name(w.from), 18)}`, title: `Open ${name(w.from)}`, run: () => onOpen(w.from), wide: true },
          { label: `Open ${clip(name(w.to), 18)}`, title: `Open ${name(w.to)}`, run: () => onOpen(w.to), wide: true },
          { label: "Close", title: "Close the suggestion", run: () => choose(null) },
        ] });
        return;
      }
      if (b && b.type === "star") buttons.push({ label: `Open ${clip(name(b.target), 18)}`, title: `Open ${name(b.target)}`, run: () => onOpen(b.target), wide: true });
      if (adding) {
        const placing = adding !== "choose", cancel = { label: "Cancel", title: "Cancel", run: () => { adding = null; controls(); } };
        frame.controls(placing ? { lines: [`Tap the sky to place ${title(adding)}`], buttons: [cancel] } : {
          lines: ["Choose what to add"],
          buttons: [...offers(data, L.asked).map(o => ({ label: `${KIND[o.type]}: ${clip(title(o), 24)}`, title: `Add a ${KIND[o.type].toLowerCase()} for ${title(o)}`, run: () => { adding = o; controls(); }, wide: true })), cancel],
        });
        return;
      }
      if (populating) {
        const list = proposed(), shown = list.slice(0, 5).map(p => `${p.kind || KIND[p.type]}: ${clip(p.name || String(p.target), 28)}${p.count ? ` · ${plural(p.count, "note")}` : ""}`);
        frame.controls({ lines: [plural(list.length, "body", "bodies") + " proposed", ...shown, ...(list.length > shown.length ? [`and ${list.length - shown.length} more`] : [])], buttons: [
          { label: "Add all", main: true, title: "Add every proposed body", run: populate, off: !list.length }, { label: "Cancel", title: "Cancel", run: () => { populating = false; controls(); } }] });
        return;
      }
      if (b) buttons.push({ label: "Remove", title: "Remove this body", run: () => remove(b.id) });
      else if (!only) {
        if (offers(data, L.asked).length) buttons.push({ label: "Add body", title: "Add a body", run: () => { adding = "choose"; last = null; controls(); } });
        if (proposed().length) buttons.push({ label: "Populate", title: "Add bodies for the maps and tags that have none", run: () => { populating = true; last = null; controls(); } });
        if (L.bodies.length > 1) buttons.push({ label: "Arrange", title: "Put every body back on its own orbit", run: arrangeAll });
      }
      if (!b && !only) {
        const have = layersPresent();
        if (have.length) buttons.push({ label: layersOpen.open ? "Done" : "Layers", title: layersOpen.open ? "Close the layer list" : "Choose what the sky draws", run: () => { layersOpen.open = !layersOpen.open; controls(); } });
        if (layersOpen.open) for (const [key, name] of have) buttons.push({ label: `${name} ${hidden.has(key) ? "off" : "on"}`, title: hidden.has(key) ? `Show the ${name.toLowerCase()}` : `Hide the ${name.toLowerCase()}`, run: () => { hidden.has(key) ? hidden.delete(key) : hidden.add(key); for (const o of model.children) if (o.userData.layer === key) o.visible = !hidden.has(key); controls(); invalidate(); } });
      }
      if (last) buttons.unshift({ label: "Undo", title: "Put it back", run: () => { const { undo } = last; last = null; undo(); } });
      const about = only ? `${only.title}: ${plural(only.count, "note")}` : "Pick a note to open it, a body to see only its notes, or drag a body to move it";
      frame.controls({ lines: [last ? last.said : about], buttons });
    }
    // the layers this sky has something to draw for
    const layersPresent = () => [["grid", "Grid"], ["orbits", "Orbits"], ["trails", "Trails"], ["comets", "Comets"], ["belt", "Belt"], ["nebula", "Nebula"], ["wormholes", "Wormholes"]]
      .filter(([k]) => (model || { children: [] }).children.some(o => o.userData.layer === k));
    function pick(id) { focus = id === focus ? null : id; last = adding = null; populating = false; draw(); invalidate(); }
    // what the host proposes that the sky has no body for yet
    const proposed = () => (given.proposals || []).filter(p => !L.asked.some(b => b.type === p.type && JSON.stringify(b.target) === JSON.stringify(p.target)));
    // every proposed body at once, one Undo for the lot
    function populate() {
      const made = proposed().map((p, i) => ({ id: "b" + Date.now().toString(36) + i, type: p.type, target: p.target })), ids = new Set(made.map(b => b.id));
      populating = false;
      last = { said: `Added ${plural(made.length, "body", "bodies")}`, undo: () => { show(reshape(L, data, { ...given, bodies: L.asked.filter(b => !ids.has(b.id)) })); ids.forEach(id => onAction("remove-body", { id })); } };
      show(reshape(L, data, { ...given, bodies: [...L.asked, ...made] }));
      made.forEach(body => onAction("add-body", { body }));
    }
    // every body back on the orbit the layout gives it, a saved orbit forgotten
    function arrangeAll() {
      const was = L.asked, moved = was.filter(b => b.orbit);
      last = { said: "Arranged the sky", undo: () => { show(reshape(L, data, { ...given, bodies: was })); moved.forEach(b => onAction("move-body", { id: b.id, orbit: b.orbit })); } };
      show(reshape({ asked: [], byBody: new Map(), notes: [], t: L.t }, data, { ...given, bodies: was.map(({ orbit, ...rest }) => rest) }));
      moved.forEach(b => onAction("move-body", { id: b.id, orbit: null }));
    }
    // the sky with other bodies in it, drawn
    function show(next) {
      L = next; given.bodies = L.asked;
      if (!focused()) focus = null;
      rework(); if (!offer()) chosen = null;
      draw(); invalidate();
    }
    function remove(id) {
      const before = L, body = L.asked.find(b => b.id === id), said = `Removed ${title(body)}`;
      const undo = () => {
        // back where it was, the others where they have got to
        const back = reshape(L, data, { ...given, bodies: before.asked });
        Object.assign(back.byBody.get(id), stateOf(before.byBody.get(id))); drift(back);
        show(back); onAction("add-body", { body });
      };
      focus = null; last = { said, undo };
      show(reshape(L, data, { ...given, bodies: L.asked.filter(b => b.id !== id) }));
      onAction("remove-body", { id });
    }
    function join(offered, at) {
      const grown = addBody(L, data, given, offered, at), id = grown.body.id;
      const undo = () => { show(reshape(L, data, { ...given, bodies: L.asked.filter(b => b.id !== id) })); onAction("remove-body", { id }); };
      adding = null; last = { said: `Added ${title(offered)}`, undo };
      show(grown.L);
      onAction("add-body", { body: grown.body });
    }
    // a press while a body waits for its place puts it on the level of the core
    function press(ray) {
      if (!adding || adding === "choose") return false;
      const at = meets(ray, 0);
      if (at) join(adding, at);
      return true;
    }
    // where a line of sight meets the level a body is at, in sky units (null: it runs along it, or away)
    function meets(ray, level) {
      const far = (level * SCALE - ray.from[1]) / ray.way[1];
      return Math.abs(ray.way[1]) > 0.02 && far > 0 ? ray.from.map((v, i) => (v + ray.way[i] * far) / SCALE) : null;
    }
    // the orbit saved with a body, here and for the host
    function keep(id, orbit) {
      L.asked = given.bodies = L.asked.map(b => (b.id !== id ? b : orbit ? { ...b, orbit } : (({ orbit: gone, ...rest }) => rest)(b)));
      // the camera stays put, so a body is left where it was dropped
      draw(); stage.stay(); invalidate();
      onAction("move-body", { id, orbit });
    }
    // a body is dragged across its own level, held where it was taken hold of
    function grab(key, ray) {
      if (key.kind !== "body" || adding) return null;
      const b = L.byBody.get(key.id), at = bodyAt(L, b.id), from = meets(ray, at[1]);
      if (!from || b.fixed) return null;
      const off = at.map((v, i) => v - from[i]), before = stateOf(b);
      let orbit = null;
      return {
        move(next) {
          const to = meets(next, at[1]);
          if (!to) return;
          Object.assign(b, before); held = b.id;
          orbit = moveBody(L, b.id, to.map((v, i) => (i === 1 ? at[1] : v + off[i])));
        },
        drop() {
          held = null;
          if (!orbit) return;
          const saved = L.asked.find(x => x.id === b.id).orbit || null;
          last = { said: `Moved ${title(b)}`, undo: () => { Object.assign(L.byBody.get(b.id), before); drift(L); keep(b.id, saved); } };
          chosen = null;
          keep(b.id, orbit);
        },
        cancel() { if (held) { Object.assign(b, before); drift(L); } held = null; },
      };
    }
    const offer = () => L.worms.find(w => w.id === chosen) || null;
    function choose(id) { last = adding = null; populating = false; chosen = id === chosen ? null : id; if (chosen) frame.card(false); draw(); invalidate(); }
    // what the host remembers as declined, and what was dealt with here since it last said
    const rework = () => { L.worms = wormsOf(data, L, [...(given.declined || []), ...dealt]); };
    // the chosen suggestion goes to the host, its tunnel closes and the next one is offered
    function settle(action) {
      const i = L.worms.findIndex(w => w.id === chosen), { from, to } = L.worms[i];
      dealt.push({ from, to }); rework();
      chosen = L.worms.length ? L.worms[Math.min(i, L.worms.length - 1)].id : null;
      draw(); invalidate();
      onAction(action, { from, to });
    }

    const falling = () => L.notes.filter(n => n.hold.falling);
    // a black hole's filter is the host's: its notes are only called stale when staleness is what it filters on
    const allStale = () => L.bodies.every(b => b.type !== "blackhole" || staleHole(b));
    // the key and the insights say what is in the sky now, so they are made again whenever the bodies change
    function explain() {
      const stale = falling(), biggest = L.bodies.slice().sort((p, q) => heldBy(q.id) - heldBy(p.id))[0];
      const insights = [], first = given.first, seen = visited().length;
      if (first) insights.push({ text: `First job: ${first.title}. ${first.why}`, label: first.label || "Do it", run: () => onAction("first-job", { key: first.key }) });
      if (seen) insights.push({ text: `${plural(seen, "note")} added or changed since your last visit on ${dayLabel(given.since.day)}.`, label: "Only these", run: () => pick("since") });
      if (stale.length) insights.push({ text: `${plural(stale.length, allStale() ? "stale note" : "note")} ${stale.length === 1 ? "is" : "are"} falling into the black hole.`, label: "Open one", run: () => onOpen(stale[0].id) });
      if (biggest && heldBy(biggest.id)) insights.push({ text: `${title(biggest)} holds the most: ${plural(heldBy(biggest.id), "note")}.`, label: "Only these", run: () => pick(biggest.id) });
      const weak = L.bodies.filter(b => health.get(b.id) < 70).sort((p, q) => health.get(p.id) - health.get(q.id))[0];
      if (weak) insights.push({ text: `${title(weak)} has the weakest ring: ${health.get(weak.id)}% healthy, counting its notes that are on a map, linked and current.`, label: "Only these", run: () => pick(weak.id) });
      const alone = L.field.filter(f => f.neb);
      if (alone.length) insights.push({ text: `${plural(alone.length, "note")} ${alone.length === 1 ? "has" : "have"} no links and ${alone.length === 1 ? "drifts" : "drift"} in the cloud.`, label: "Only these", run: () => pick("cloud") });
      if (L.field.length) insights.push({ text: `${plural(L.field.length, "note")} drift free: no body holds ${L.field.length === 1 ? "it" : "them"}. Link one from a map to give it an orbit.`, label: "Open one", run: () => onOpen(L.field[0].id) });
      if (L.comets.length) {
        const named = L.notes.filter(n => !n.hold.falling && byId.get(n.id).recent > 0).length, some = named > L.comets.length;
        insights.push({ text: `${plural(named, "note")} ${named === 1 ? "is" : "are"} named in recent daily notes${some ? `; the ${L.comets.length} named most have tails` : ` and ${named === 1 ? "has" : "have"} tails`}.`, label: "Most named", run: () => onOpen(L.comets[0].id) });
      }
      if (L.worms.length) insights.push({ text: `${plural(L.worms.length, "suggested link")} ${L.worms.length === 1 ? "is" : "are"} open as ${L.worms.length === 1 ? "a tunnel" : "tunnels"} between notes.`, label: "Show one", run: () => { frame.card(false); chosen = null; choose(L.worms[0].id); } });
      if (L.belt.length) insights.push({ text: `${plural(L.belt.length, "note")} ${L.belt.length === 1 ? "is" : "are"} linked to but not written yet.`, label: "Most linked", run: () => onOpen(L.belt.reduce((p, q) => (q.refs > p.refs ? q : p)).id) });
      const has = type => L.bodies.some(b => b.type === type);
      frame.explain({
        plain: `Picture a night sky. A star is one of your maps, and the notes it leads to circle it. ${allStale() ? "Stale notes" : "Notes its filter finds"} fall into a black hole.`,
        about: "A note circles the body nearest to it by links. A long, swooping orbit is a note named in a recent daily note or one long untouched; a round one is in between. An orbit running the other way is a note that links to the star's map with no link back.",
        legend: [
          has("star") && { color: theme.palette[0], text: "star = a map, colour = topic" },
          has("planet") && { color: theme.palette[1], text: "planet = what a search finds" },
          has("binary") && { color: theme.palette[2], text: "two stars = two notes compared" },
          has("blackhole") && { color: FIRE, text: `black hole = ${allStale() ? "notes " + staleWords(data) : "notes its filter finds"}` },
          has("repulsor") && { color: theme.warn, text: "ring = pushes notes away" },
          { color: theme.fg, text: "dot = a note, brighter if edited or named lately" },
          L.cloud && { color: GAS[0], text: "cloud = notes with no links" },
          L.belt.length && { color: ROCK, text: "rock = a note linked to but not written, bigger the more notes link to it" },
          L.comets.length && { color: TAIL[0].color, text: "tail = a note recent daily notes name, longer the more often" },
          L.worms.length && { color: WORMS.gap, text: "tunnel = a suggested link, press it to add or decline" },
          health.size && { color: HEALTH.colour(100), text: "ring = notes on a map, linked and current: green 70%+, yellow 40%+, red below" },
          L.mooned.length && { color: MOONS.color, text: "moon = an open task of a note, six at most" },
          { color: WAKE, text: "bright arc = where a body has just been" },
          { color: NET, text: "grid = gravity, deeper where the pull is stronger" },
        ].filter(Boolean),
        insights,
      });
    }
    stage.sky({ top: "#02030a", haze: "#070b18", stars: true, allRound: true });
    draw();
    return {
      targets: targets = () => [
        ...L.worms.map(w => ({ at: stage3(wormPath(L, w, 2)[1]), r: WORM.mouth * SCALE, key: { kind: "worm", id: w.id, notes: [w.from, w.to], tip: `Suggested link: ${name(w.from)} and ${name(w.to)}` } })),
        ...moving.length ? L.bodies.flatMap(b => (b.type === "binary" ? [0, 1].map(i => add(bodyAt(L, b.id), pairAt(L, b, i))) : [bodyAt(L, b.id)])
          .map(at => ({ at: stage3(at), r: SIZE[b.type] * SCALE, key: { kind: "body", id: b.id, tip: `${title(b)} · holds ${plural(heldBy(b.id), "note")}${health.has(b.id) ? ` · ${health.get(b.id)}% healthy` : ""}` } }))) : [],
        ...moonsOf(L).map(moon => ({ under: true, at: stage3(moon.p), r: SIZE.moon * SCALE * 1.6, key: { kind: "moon", id: moon.id, tip: `${name(moon.id)}${tasksOf(moon.id)}` } })),
        ...L.notes.map(n => ({ at: stage3(noteAt(L, n)), r: SIZE.note * SCALE * 1.4, key: { kind: "note", id: n.id, tip: name(n.id) + tasksOf(n.id) } })),
        ...L.field.map(f => ({ at: stage3(f.p), r: SIZE.free * SCALE * 1.4, key: { kind: "note", id: f.id, tip: `${name(f.id)} · nothing holds it${tasksOf(f.id)}` } })),
        ...L.belt.map(k => ({ at: stage3(k.p), r: k.size * SCALE * 1.2, key: { kind: "note", id: k.id, tip: `${k.name} · not written yet · ${plural(k.refs, "note")} link${k.refs === 1 ? "s" : ""} to it` } }))],
      click(key) { if (key.kind === "note" || key.kind === "moon") onOpen(key.id); else if (key.kind === "body") pick(key.id); else if (key.kind === "worm") choose(key.id); },
      hover(key) { over = !!key; },   // the sky holds still under the pointer, so what it rests on can be pressed
      grab, press,
      update(next) {
        // the host handing back the bodies it was just told of changes nothing: the sky is not started over
        const fresh = next.bodies && JSON.stringify(next.bodies) !== JSON.stringify(given.bodies), again = fresh || next.kept;
        given = { ...given, ...next }; if (next.declined) dealt = [];
        if (again) { L = reshape(L, data, given); last = adding = null; if (!focused()) focus = null; }
        if (next.declined || again) { rework(); if (!offer()) chosen = null; draw(); }
        else if ("first" in next || "since" in next) explain(); },
      frame() {
        for (const p of moving) {
          if (p.g.userData.facing) p.g.userData.facing.quaternion.copy(stage.camera.quaternion);
          const sun = p.g.userData.sun;
          if (sun) sun.crown.quaternion.copy(stage.camera.quaternion).multiply(spin.setFromAxisAngle(AHEAD, sun.swirl));
        }
        place();
      },
      stat,
      // the camera leaves room for where things will go, not only where they are: each body's orbit and the cloud's trip
      keep: () => keptIn(L).map(stage3),
      today: () => { const n = falling()[0]; return n ? { text: `${name(n.id)} is ${staleHole(L.byBody.get(n.body)) ? "stale and " : ""}falling into the black hole.`, label: "Open note", run: () => onOpen(n.id) } : null; },
      api: {
        // each thing that can be pressed, and whether a press on or just inside it gets it
        reach: () => {
          const items = targets(), got = new Map();
          for (const it of items) {
            const p = project(stage, it.at), name = it.key.kind + " " + it.key.id;
            if (!got.has(name)) got.set(name, { kind: it.key.kind, id: it.key.id, reached: false });
            if (!p) continue;
            const r = it.r * p.px, spots = [[0, 0], ...[0.45, 0.85].flatMap(k => Array.from({ length: 12 }, (_, i) => [Math.cos((i / 6) * Math.PI) * r * k, Math.sin((i / 6) * Math.PI) * r * k]))];
            const own = ([x, y]) => { const k = nearest(stage, items, p.x + x, p.y + y); return !!k && k.kind === it.key.kind && k.id === it.key.id; };
            const inside = ([x, y]) => p.x + x >= 0 && p.x + x <= stage.canvas.clientWidth && p.y + y >= 0 && p.y + y <= stage.canvas.clientHeight;
            if (spots.some(s => inside(s) && own(s))) got.get(name).reached = true;
          }
          return [...got.values()];
        },
        // where each body and the cloud are on the canvas, how far each reaches, and the room the controls leave
        spots: () => {
          const room = frame.room(stage), width = stage.canvas.clientWidth;
          const at = (id, p, r) => { const q = project(stage, stage3(p)); return q && { id, x: q.x, y: q.y, r: r * SCALE * q.px }; };
          return { width, ...room, spots: [...L.bodies.map(b => at(b.id, bodyAt(L, b.id), BODY_R[b.type] || 0)), L.cloud && at("cloud", L.cloud.p, L.cloud.r / 2)].filter(Boolean), count: L.bodies.length + (L.cloud ? 1 : 0) };
        },
        layers: () => layersPresent().map(([k]) => [k, model.children.filter(o => o.userData.layer === k).every(o => o.visible)]), rings, moons: () => (moonMesh ? moonMesh.count : 0), layout: () => L, paths: () => tracks.children.map(l => Array.from(l.geometry.getAttribute("position").array.slice(0, 6))), focus: () => focus, pick, dip, suns, worlds, holes, falls, gas, rocks, comets, worms, trails, chosen: () => { const w = offer(); return w && { id: w.id, from: w.from, to: w.to, why: w.why || "Suggested by the analysis" }; }, step: frames => { step(L, frames); if (L.passes !== drawnPasses) orbits(); invalidate(); } },
      tick(t, dt) {
        if (!dt || over || held) return;
        step(L, dt * PACE);
        if (L.passes !== drawnPasses) orbits();
        for (const { g } of moving) {
          g.userData.tick?.(dt);
          const sun = g.userData.sun;
          if (sun) { sun.surface.rotation.y += dt * SPIN; sun.swirl += dt * SWIRL; }
        }
      },
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
