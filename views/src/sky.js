// The Cosmos sky: who holds whom, and where everything starts. Every position comes from what a thing is (never from
// chance or the order it was made in), so a vault's sky is the same on every computer.
//
// Who holds whom: Every body offers the notes it would hold at a distance (a black hole 0, a planet's or a
// pair's notes 1, a star's rings 1 to 3) and each note goes to the nearest offer; at equal distance to the more specific
// body (RANK), then by target and id, so the order bodies were placed in never matters.
//   bodies[]  { id, type: star | planet | binary | blackhole | repulsor, target, matches? }
//             a star's target is a note id, a binary's two of them, a planet's a search; a black hole's filter is the
//             host's rule, so the host lists the note ids that match it
import { special, staleOf, hash, topicMaps } from "./notes.js";
import { onOrbit, tiltOf } from "./gravity.js";

const RANK = { blackhole: 0, binary: 1, planet: 2, star: 3 };
export const RINGS = 3;

// "tag:x" (and x/…), "folder:x", "topic:x", "map:x", or words found in a name or tag
export function matcher(data, query) {
  const q = String(query || "").trim();
  if (!q) return () => false;
  const m = q.match(/^(\w+):\s*(.+)$/), v = (m ? m[2] : q).toLowerCase(), kind = m && m[1];
  if (kind === "tag") return n => (n.tags || []).some(t => t === v || t.startsWith(v + "/"));
  if (kind === "folder") return n => (n.folder || "").toLowerCase().startsWith(v);
  if (kind === "topic" || kind === "cluster") {
    const ids = new Set((data.clusters || []).filter(c => `${c.name} ${c.label}`.toLowerCase().includes(v)).map(c => c.id));
    return n => String(n.cluster) === v || ids.has(n.cluster);
  }
  if (kind === "map" || kind === "moc") {
    const map = data.nodes.find(n => n.moc && n.name.toLowerCase().includes(v));
    const listed = new Set(map ? data.links.filter(l => l.kind === "moc" && l.source === map.id).map(l => l.target) : []);
    return n => listed.has(n.id);
  }
  return n => n.name.toLowerCase().includes(v) || (n.tags || []).some(t => t.includes(v));
}

// What each note is next to: linked either way, and what a map lists. `written` has "a>b" for each written direction.
export function neighbours(data) {
  const next = new Map(), written = new Set();
  const join = (a, b) => (next.get(a) || next.set(a, new Set()).get(a)).add(b);
  for (const l of data.links) {
    if (l.kind === "link") { join(l.source, l.target); join(l.target, l.source); } else if (l.kind === "moc") join(l.source, l.target); else continue;
    written.add(`${l.source}>${l.target}`);
  }
  return { near: id => next.get(id) || new Set(), written };
}

// note id -> { body, d, ring?, retro?, between?, anchor?, falling? }
export function holds(data, bodies, { kept = [] } = {}) {
  const notes = data.nodes.filter(n => !special(n) || n.moc), free = new Set(kept);
  const { near, written } = neighbours(data);
  const anchors = new Set(bodies.flatMap(b => (b.type === "star" || b.type === "binary" ? [].concat(b.target || []) : [])));
  const best = new Map(), key = b => [].concat(b.target || "").join("|");
  const claim = (id, body, d, info) => {
    if (anchors.has(id)) return;
    const was = best.get(id);
    if (!was || (d - was.d || RANK[body.type] - RANK[was.type] || key(body).localeCompare(was.key) || String(body.id).localeCompare(String(was.body))) < 0)
      best.set(id, { body: body.id, d, type: body.type, key: key(body), ...info });
  };
  for (const b of bodies) {
    if (b.type === "star" && b.target) {
      const dist = new Map([[b.target, 0]]), queue = [b.target];
      for (let i = 0; i < queue.length; i++) {
        const v = queue[i], d = dist.get(v);
        if (d < RINGS) for (const m of near(v)) if (!dist.has(m)) { dist.set(m, d + 1); queue.push(m); }
      }
      // one link out and not linked from the star: it runs backwards
      for (const n of notes) { const d = dist.get(n.id); if (d) claim(n.id, b, d, { ring: d, retro: d === 1 && !written.has(`${b.target}>${n.id}`) }); }
    } else if (b.type === "planet") {
      for (const n of notes.filter(matcher(data, b.target))) claim(n.id, b, 1, {});
    } else if (b.type === "binary" && Array.isArray(b.target)) {
      const [one, two] = b.target.map(near);
      for (const n of notes) { const a = one.has(n.id), c = two.has(n.id); if (a || c) claim(n.id, b, 1, a && c ? { between: true } : { between: false, anchor: a ? 0 : 1 }); }
    } else if (b.type === "blackhole") {
      const match = new Set(b.matches || []);
      for (const n of notes) if (!n.moc && match.has(n.id) && !free.has(n.id)) claim(n.id, b, 0, { falling: true });
    }
  }
  for (const h of best.values()) { delete h.type; delete h.key; }
  return best;
}

// How healthy a body is, 0 to 100, from the notes it holds (their ids): a third each for being on their topic's map (half
// where the topic has none), being next to two or more others, and not being stale. null when it holds none.
export function healthOf(data, ids) {
  if (!ids.length) return null;
  const byId = new Map(data.nodes.map(n => [n.id, n])), maps = topicMaps(data), stale = staleOf(data);
  const next = new Map(ids.map(id => [id, new Set()])), listed = new Set();
  for (const l of data.links) {
    if (l.kind !== "link" && l.kind !== "moc") continue;
    if (next.has(l.source)) next.get(l.source).add(l.target);
    if (next.has(l.target)) next.get(l.target).add(l.source);
    if (l.kind === "moc") listed.add(`${l.source}>${l.target}`);
  }
  const sum = ids.reduce((total, id) => {
    const n = byId.get(id), map = maps.get(n.cluster);
    return total + (map ? Number(listed.has(`${map.id}>${id}`)) : 0.5) + Number(next.get(id).size >= 2) + Number(!stale(n));
  }, 0);
  return Math.round((100 * sum) / (3 * ids.length));
}

// ---- where things start
export const GM_UNIT = 30;      // a 100-unit orbit around a star takes about 19 s at 60 frames a second
const BODY_GM = { star: 1, planet: 0.3, binary: 0.8, blackhole: 3, repulsor: 0 };
export const gmOf = b => GM_UNIT * (BODY_GM[b.type] || 0) * (b.mass || 1);
export const GM_CORE = 260;     // the core the bodies go round
export const holdOf = parent => (parent ? Math.max(gmOf(parent), 12) : GM_CORE);   // the pull on what circles it
export const RING0 = 360, RING_RATIO = Math.pow((1 + Math.sqrt(5)) / 2, 2 / 3);   // golden-ratio spacing of periods
export const BIN_SEP = 156;     // how far apart the two stars of a pair sit
export const BODY_R = { star: 26, binary: 20, planet: 15, blackhole: 20, repulsor: 14 };   // how big each is, in the sky's units
const CLEAR = 1.8, LONGEST = 0.6;   // a held note stays this many radii from its body's middle; the longest ellipse
const FIRST_MAPS = 6;
export const CORE = 2.4;   // the black hole in the middle: how much bigger than one that goes round

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// the maps that list notes, biggest first
function bigMaps(data) {
  const listed = new Map();
  for (const l of data.links) if (l.kind === "moc") listed.set(l.source, (listed.get(l.source) || 0) + 1);
  return data.nodes.filter(n => n.moc && listed.get(n.id)).sort((a, b) => listed.get(b.id) - listed.get(a.id) || byText(a.id, b.id)).map(n => n.id);
}
const longUntouched = data => data.nodes.filter(staleOf(data)).map(n => n.id).sort(byText);

// A vault's first sky: a star on each of its biggest maps and a black hole for the notes long untouched.
export function firstSky(data) {
  const stars = bigMaps(data).slice(0, FIRST_MAPS).map(id => ({ id: "star:" + id, type: "star", target: id }));
  const old = longUntouched(data);
  return old.length ? [...stars, { id: "hole", type: "blackhole", target: "stale", matches: old }] : stars;
}

const PROJECT = "project/";
// What could be added: for each kind, one body that would hold something and is not in the sky yet. A star or a pair
// takes the biggest maps without a star, a planet the project tag on the most notes, a black hole the notes long untouched.
export function offers(data, bodies) {
  const starred = new Set(bodies.flatMap(b => (b.type === "star" || b.type === "binary" ? [].concat(b.target) : [])));
  const maps = bigMaps(data).filter(id => !starred.has(id));
  const circled = new Set(bodies.filter(b => b.type === "planet").map(b => b.target)), tags = new Map();
  for (const n of data.nodes) for (const t of n.tags || []) if (t.startsWith(PROJECT) && !circled.has("tag:" + t)) tags.set(t, (tags.get(t) || 0) + 1);
  const tag = [...tags].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))[0];
  const old = bodies.some(b => b.type === "blackhole" && b.target === "stale") ? [] : longUntouched(data);
  const taken = new Set(bodies.map(b => b.id));
  return [
    maps.length && { type: "star", target: maps[0] },
    tag && { type: "planet", target: "tag:" + tag[0] },
    maps.length > 1 && { type: "binary", target: maps.slice(0, 2) },
    old.length && { type: "blackhole", target: "stale", matches: old },
  ].filter(Boolean).map(b => {
    const base = b.type + ":" + [].concat(b.target).join("+");
    let id = base;
    for (let i = 2; taken.has(id); i++) id = base + " " + i;
    return { id, ...b };
  });
}

// The black hole of stale notes stands in the middle (fixed).
// body id -> { parent, gm (what holds it), p and v (from its parent), at (from the core) }. Stars and pairs share
// co-orbital rings, three to a ring and a third of a turn apart, each ring tilted its own way; black holes dive between
// the rings; a planet goes round the star or pair that shares most of its notes.
export function arrange(data, bodies) {
  const { near } = neighbours(data), out = new Map();
  const order = type => bodies.filter(b => [].concat(type).includes(b.type)).sort((a, b) => gmOf(b) - gmOf(a) || byText(String(a.id), String(b.id)));
  const put = (b, parent, a, e, angle, tilt, dir = 1) => {
    // a body the person moved starts on the orbit saved with it, as long as what it circled is still in the sky
    const saved = b.orbit && (!b.orbit.parent || out.has(b.orbit.parent)) ? b.orbit : null;
    if (saved) parent = saved.parent ? bodies.find(x => x.id === saved.parent) : null;
    const gm = holdOf(parent), o = saved || onOrbit({ gm, a, e, angle, tilt, dir });
    const from = parent ? out.get(parent.id).at : [0, 0, 0];
    out.set(b.id, { parent: parent ? parent.id : null, gm, p: o.p, v: o.v, at: o.p.map((v, i) => v + from[i]) });
  };
  const core = order("blackhole").find(b => b.target == null || b.target === "stale");
  if (core) out.set(core.id, { parent: null, gm: GM_CORE, p: [0, 0, 0], v: [0, 0, 0], at: [0, 0, 0], fixed: true });
  const suns = order(["star", "binary"]);
  suns.forEach((b, i) => { const k = Math.floor(i / 3); put(b, null, RING0 * Math.pow(RING_RATIO, k), 0.04, ((i % 3) * 2 * Math.PI) / 3 + (k * Math.PI) / 3, tiltOf("ring " + k)); });
  const outer = RING0 * Math.pow(RING_RATIO, Math.max(0, Math.ceil(suns.length / 3) - 1));
  // a black hole starts where on its ellipse it is furthest from everything already placed
  order("blackhole").filter(b => b !== core).forEach((b, i) => {
    const a = (RING0 + outer) / 2 + 90 + 70 * i, tilt = tiltOf("hole " + b.target);
    const room = angle => { const { p } = onOrbit({ gm: GM_CORE, a, e: 0.5, angle, tilt }); return Math.min(Infinity, ...[...out.values()].map(o => Math.hypot(...p.map((v, k) => v - o.at[k])))); };
    const angles = Array.from({ length: 24 }, (_, k) => 2.3 + i * 2.4 + (k * Math.PI) / 12);
    put(b, null, a, 0.5, angles.reduce((best, x) => (room(x) > room(best) ? x : best)), tilt);
  });
  order("repulsor").forEach((b, i) => put(b, null, outer * 1.4 + 60 * i, 0.15, 4 + i * 2, tiltOf("push " + b.target), -1));
  const moons = new Map();
  order("planet").forEach((b, i) => {
    const mine = data.nodes.filter(matcher(data, b.target)).map(n => n.id);
    let parent = null, most = 0;
    for (const s of suns) {
      const own = new Set([].concat(s.target || []).flatMap(t => [...near(t)])), k = mine.filter(id => own.has(id)).length;
      if (k > most) { most = k; parent = s; }
    }
    const j = (moons.get(parent) || 0) + 1; moons.set(parent, j);
    put(b, parent, parent ? 205 + 45 * (j - 1) : outer * 1.18 + 50 * j, parent ? 0.08 : 0.1, i * 2.4, tiltOf("planet " + b.target));
  });
  return out;
}

// A held note's starting orbit around its captor: { gm, p, v }. A note named in a recent daily note plunges in like a comet, one long
// untouched drifts onto a long ellipse, a current one stays round; the notes of one body lie close to one plane.
export function noteStart(data, note, hold, body, big = 1) {
  const h = hash(note.id), limit = (data.quality && data.quality.stale_days) || 180;
  const comet = note.recent > 0 && !hold.falling && !hold.between;
  const clear = CLEAR * BODY_R[body.type];
  const reach = hold.falling ? clear + (h % 6) * 7 : hold.between ? BIN_SEP * 2.6 + 6 + (h % 18)
    : body.type === "star" ? 30 + (hold.ring || 1) * 55 : body.type === "binary" ? 42 : 40 + (h % 3) * 8;
  // close to a body every ellipse is rounder in the same proportion, so the longer one stays the longer
  const long = comet ? LONGEST : hold.falling || hold.between ? 0 : Math.min(0.55, Math.max(0, ((note.age || 0) - 30) / (limit * 2)));
  const e = long * Math.min(1, (1 - clear / reach) / LONGEST);
  const [lean, bearing] = tiltOf([].concat(body.target || body.id).join("|"));
  const gm = hold.between ? 2 * gmOf(body) : gmOf(body);
  return { gm, ...onOrbit({ gm, a: reach * big, e, angle: (h % 6283) / 1000, tilt: [lean * 0.75 + tiltOf(note.id)[0] * 0.25, bearing], dir: hold.retro ? -1 : 1 }) };
}
