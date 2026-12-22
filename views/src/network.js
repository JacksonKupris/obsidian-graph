// The vault's written links as a network, one copy for every view that needs one (Load paths, Normal modes): which notes the
// largest connected set of links joins, and where a short spring layout puts them. Pure, so tests check it.
import { special, importanceOf, hash } from "./notes.js";

// Which of the vault's own notes each one is joined to by a written link, either way: own (id -> node) and adj (id -> Set of ids).
// People and ghosts are never in it; with `hubs`, the vault's maps (`moc`) are, with the links to their members.
export function adjacency(nodes, links, { hubs = false } = {}) {
  const own = new Map(nodes.filter(n => !special(n) || (hubs && n.moc)).map(n => [n.id, n])), tube = hubs ? k => k === "link" || k === "moc" : k => k === "link";
  const adj = new Map([...own.keys()].map(id => [id, new Set()]));
  for (const l of links) if (tube(l.kind) && l.source !== l.target && adj.has(l.source) && adj.has(l.target)) { adj.get(l.source).add(l.target); adj.get(l.target).add(l.source); }
  return { own, adj };
}

// The vault's own notes that the largest connected set of written links joins, at most `max` of the most important ones,
// most important first. bars are pairs of indexes into ids; own maps an id to its node; imp scores a node 0 to 1.
// With `hubs` (a number), the vault's hub notes (its maps, `moc`) join in with the links to their members, the `hubs`
// with most members first in `ids`; without it they stay out, as people and ghosts always do.
export function joinedNotes(nodes, links, { max = 120, hubs = 0 } = {}) {
  const imp = importanceOf(nodes), { own, adj } = adjacency(nodes, links, { hubs: !!hubs });
  const seen = new Set(); let best = [];
  for (const id of [...adj.keys()].sort()) {
    if (seen.has(id) || !adj.get(id).size) continue;
    const comp = [id]; seen.add(id);
    for (let i = 0; i < comp.length; i++) for (const nb of adj.get(comp[i])) if (!seen.has(nb)) { seen.add(nb); comp.push(nb); }
    if (comp.length > best.length) best = comp;
  }
  const byImp = (a, b) => imp(own.get(b)) - imp(own.get(a)) || (a < b ? -1 : 1), isHub = id => !!own.get(id).moc;
  const first = best.filter(isHub).sort((a, b) => adj.get(b).size - adj.get(a).size || (a < b ? -1 : 1)).slice(0, hubs);
  const plain = best.filter(id => !isHub(id)).sort(byImp), bridge = new Set();   // bridge: notes kept because a hub is joined only through them
  const chosen = () => [...first, ...plain.filter(id => bridge.has(id)), ...plain.filter(id => !bridge.has(id))].slice(0, max);
  for (let round = 0; round < 5 && first.length > 1; round++) { const more = bridges(chosen(), first, adj, byImp).filter(id => !isHub(id) && !bridge.has(id)); if (!more.length) break; more.forEach(id => bridge.add(id)); }
  const ids = chosen(), at = new Map(ids.map((id, i) => [id, i]));
  const bars = [];
  for (const id of ids) for (const nb of adj.get(id)) if (at.has(nb) && at.get(id) < at.get(nb)) bars.push([at.get(id), at.get(nb)]);
  return { ids, bars, own, imp };
}

// The notes that would join each of `hubs` to the first one, for those that `ids` leaves cut off: the shortest way there, over
// the more important notes where two are as short. A hub drawn alone would say nothing links it, which is not so.
function bridges(ids, hubs, adj, byImp) {
  const inside = new Set(ids), joined = new Set([hubs[0]]), out = [];
  const spread = from => { const q = [from]; for (const id of q) for (const nb of adj.get(id)) if (inside.has(nb) && !joined.has(nb)) { joined.add(nb); q.push(nb); } };
  spread(hubs[0]);
  for (const h of hubs) {
    if (joined.has(h)) continue;
    const from = new Map([[h, null]]), q = [h]; let end = null;
    for (let i = 0; i < q.length && end === null; i++) for (const nb of [...adj.get(q[i])].sort(byImp)) { if (from.has(nb)) continue; from.set(nb, q[i]); q.push(nb); if (joined.has(nb)) { end = nb; break; } }
    for (let id = end; id !== null; id = from.get(id)) { if (!inside.has(id)) { inside.add(id); out.push(id); } joined.add(id); }
    spread(h);
  }
  return out;
}

// Points spread over a round dish of radius `reach`: each keeps its direction and its order from the middle, so what was near stays
// near, then those closer than `gap` push apart. (A spring layout alone packs a busy vault into a knot with empty space round it.)
export function spread(points, { reach = 20, gap = 0.95 } = {}) {
  const n = points.length, cx = points.reduce((s, p) => s + p[0], 0) / n, cy = points.reduce((s, p) => s + p[1], 0) / n, off = points.map(p => [p[0] - cx, p[1] - cy]);
  const order = off.map((p, i) => i).sort((a, b) => Math.hypot(...off[a]) - Math.hypot(...off[b]) || a - b), out = [], room = gap * reach * Math.sqrt(Math.PI / n);
  order.forEach((i, k) => { const a = Math.atan2(off[i][1], off[i][0]), r = reach * Math.sqrt((k + 0.5) / n); out[i] = [Math.cos(a) * r, Math.sin(a) * r]; });
  for (let step = 0; step < 120; step++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      let dx = out[i][0] - out[j][0], dy = out[i][1] - out[j][1], d = Math.hypot(dx, dy); if (d >= room) continue;
      if (d < 1e-6) { dx = Math.cos(i); dy = Math.sin(i); d = 1; }
      const f = (room - d) / d * 0.25; out[i][0] += dx * f; out[i][1] += dy * f; out[j][0] -= dx * f; out[j][1] -= dy * f;
    }
    for (const p of out) { const r = Math.hypot(...p); if (r > reach) { p[0] *= reach / r; p[1] *= reach / r; } }
  }
  return out;
}

// A short spring layout on a plane: [x, z] for each id, started from a ring that the id's hash fixes (the same vault gives
// the same places), the more important notes nearer the middle.
export function springLayout(ids, bars, { radius = 14, rest = 3 } = {}) {
  const n = ids.length, P = ids.map((id, i) => { const a = (hash(id) % 6283) / 1000, r = radius * Math.sqrt((i + 1) / n); return [Math.cos(a) * r, Math.sin(a) * r]; });
  for (let step = 0; step < 80; step++) {
    const F = P.map(() => [0, 0]), cool = 0.5 * (1 - step / 80);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], f = 6 / (dx * dx + dy * dy + 0.01); F[i][0] += dx * f; F[i][1] += dy * f; F[j][0] -= dx * f; F[j][1] -= dy * f; }
    for (const [i, j] of bars) { const dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1], d = Math.hypot(dx, dy) || 1e-6, f = (d - rest) * 0.08; F[i][0] += dx * f; F[i][1] += dy * f; F[j][0] -= dx * f; F[j][1] -= dy * f; }
    for (let i = 0; i < n; i++) { const m = Math.hypot(...F[i]) || 1, s = Math.min(m, cool * 4) / m; P[i][0] += F[i][0] * s; P[i][1] += F[i][1] * s; }
  }
  return P;
}
