// Town plans copied from real towns. Each takes the districts' sizes and says where every building stands and which way it
// faces, with the streets, water and green squares between them. Pure (no GPU): the City draws it, tests check it.
//   townPlan(id, [{ n, hall }]) → { blocks: [{ lots [{ x, z, a }] (best first), hall { x, z, a } | null, poly [[x, z]],
//     centre [x, z], nameAt [x, 0, z] }], roads [{ pts [[x, z]], w, d (district, -1 shared) }], water [{ poly, d }],
//     greens [{ poly, d }], monument [[x, y, z, wide, tall, deep, colour]] (the plan's own landmark), centre [x, z],
//     bounds { x: [lo, hi], z: [lo, hi] } }
//   `a` is the turn about the upright axis: a building's front (its local +z) faces (sin a, cos a).

export const PITCH = 2.4;   // from one building to the next
const APRON = 1.3;          // clear ground at a district's front, for its name
const TAU = Math.PI * 2;
// a name down the middle of a district built round (x, z): the first spot beyond its own buildings on that line, so it
// never drifts to a neighbour when the front of the district is still empty
const CLEAR = 2.6;   // from a name to the middle of a building
const nameSpot = (x, own) => {
  const built = own.filter(Boolean), near = built.filter(l => Math.abs(l.x - x) < CLEAR);
  return [x, 0, near.length ? Math.max(...near.map(l => l.z + Math.sqrt(CLEAR ** 2 - (l.x - x) ** 2))) : Math.max(...built.map(l => l.z)) + CLEAR];
};

// ---------- the ground, as plain geometry ----------
export const turn = (x, z, a, lx, lz) => [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)];
export const corners = (x, z, w, a = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => turn(x, z, a, (i * w) / 2, (j * w) / 2));
export function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
export const polyArea = poly => Math.abs(poly.reduce((s, [x, z], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * z; }, 0)) / 2;
// how far a point is from a line of points
export function offLine(pts, x, z) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return best;
}
// walking a line of points: its length, and the place and heading (a unit step) a distance along it
export function along(pts) {
  const steps = pts.slice(1).map(([x, z], i) => { const [ax, az] = pts[i]; return { ax, az, dx: x - ax, dz: z - az, run: Math.hypot(x - ax, z - az) }; }).filter(s => s.run > 1e-9);
  const length = steps.reduce((sum, s) => sum + s.run, 0);
  return {
    length,
    at(distance) {
      let left = Math.max(0, Math.min(length, distance)), i = 0;
      while (i < steps.length - 1 && left > steps[i].run) left -= steps[i++].run;
      const s = steps[i] || { ax: pts[0][0], az: pts[0][1], dx: 1, dz: 0, run: 1 }, u = Math.min(1, left / s.run);
      return { x: s.ax + s.dx * u, z: s.az + s.dz * u, dx: s.dx / s.run, dz: s.dz / s.run };
    },
  };
}
const ring = (x, z, r, n = 36, wobble = () => 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = r + wobble(i); return [x + k * Math.sin(a), z + k * Math.cos(a)]; });
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const closed = pts => [...pts, pts[0]];

// ---------- rings: round a central square (Paris), or curved rows with canals between them (Amsterdam) ----------
// `cycle` is what repeats going outwards: [kind, width]; a "row" holds buildings facing in (-1) or out (1).
function rings(ask, { from, span, inner, cycle, avenue }) {
  const polar = (r, p) => [r * Math.sin(p), r * Math.cos(p)];
  const arc = (r, p0, p1) => { const n = Math.max(2, Math.ceil((p1 - p0) / 0.09)); return Array.from({ length: n + 1 }, (_, i) => polar(r, p0 + ((p1 - p0) * i) / n)); };
  const sector = (r0, r1, p0, p1) => [...arc(r0, p0, p1), ...arc(r1, p0, p1).reverse()];
  // a district's share of the circle follows its size; a small one still gets room for a few buildings across
  const total = ask.reduce((s, d) => s + d.n + 1, 0), weights = ask.map(d => Math.max(d.n + 1, (total / ask.length) * 0.4)), sum = weights.reduce((a, b) => a + b, 0);
  const blocks = [], roads = [], water = [], edges = [];
  let at = from;
  ask.forEach((ask1, d) => {
    const share = (span * weights[d]) / sum, p0 = at, p1 = at + share, pm = (p0 + p1) / 2; at = p1;
    const need = ask1.n + (ask1.hall ? 1 : 0), placed = [];
    let r = inner, outer = inner;
    for (let k = 0; placed.length < need; k++) {
      const [kind, w, face] = cycle[k % cycle.length];
      if (kind === "row") {
        // along the row's middle, clear of the avenues at both sides even at its inner corners
        const mid = r + w / 2, margin = (avenue / 2 + 1.15) / (mid - 1.2), step = PITCH / (mid - 1), room = share - 2 * margin;
        const fit = room < 0 ? 0 : Math.floor(room / step) + 1, take = Math.min(fit, need - placed.length);
        // from the middle of the wedge outwards, so the best buildings stand in the middle of the row
        const slots = Array.from({ length: take }, (_, i) => pm + (i - (take - 1) / 2) * step).sort((a, b) => Math.abs(a - pm) - Math.abs(b - pm) || a - b);
        for (const p of slots) { const [x, z] = polar(mid, p); placed.push({ x, z, a: face > 0 ? p : p + Math.PI }); }
        if (take) outer = r + w;
      } else if (kind === "road") roads.push({ pts: arc(r + w / 2, p0, p1), w, d, r });
      else water.push({ poly: sector(r, r + w, p0, p1), d, r });
      r += w;
    }
    // the street that closes the district behind its last row
    const road = cycle.find(c => c[0] === "road")[1], edge = outer + road + 0.1;
    roads.push({ pts: arc(outer + road / 2, p0, p1), w: road, d, r: outer });
    const [hx, hz] = polar(edge + APRON, pm), [cx, cz] = polar((inner + edge) / 2, pm);
    blocks.push({ hall: ask1.hall ? placed[0] : null, lots: placed.slice(ask1.hall ? 1 : 0), poly: sector(inner, edge + APRON + 0.2, p0, p1), centre: [cx, cz], nameAt: [hx, 0, hz], edge });
    edges.push([p0, p1, edge]);
  });
  // streets and water stop where their district does
  const within = list => list.filter(s => s.r < blocks[s.d].edge - 0.2).map(({ r, ...s }) => s);
  // an avenue between each pair of neighbours, out to the longer of the two; it bridges any canal
  const full = span >= TAU - 1e-6, lines = full ? edges.length : edges.length + 1;
  const avenues = Array.from({ length: edges.length ? lines : 0 }, (_, i) => {
    const before = edges[(i - 1 + edges.length) % edges.length], after = edges[i % edges.length];
    const reach = Math.max(full || i > 0 ? before[2] : 0, full || i < edges.length ? after[2] : 0), p = i < edges.length ? after[0] : before[1];
    return { pts: [polar(inner - 0.6, p), polar(reach, p)], w: avenue, d: -1 };
  });
  return {
    blocks: blocks.map(({ edge, ...b }) => b), roads: [...within(roads), ...avenues, { pts: closed(ring(0, 0, inner - 0.6, 48)), w: 1.2, d: -1 }],
    water: within(water), greens: [{ poly: ring(0, 0, inner - 1.6, 36), d: -1 }], centre: [0, 0],
    // the arch in the square, where the circle is whole
    monument: span >= TAU - 1e-6 ? [[-1, 1.1, 0, 0.8, 2.2, 1.2, "#e6dcc3"], [1, 1.1, 0, 0.8, 2.2, 1.2, "#e6dcc3"], [0, 2.6, 0, 2.9, 0.8, 1.3, "#e6dcc3"]] : [],
  };
}
const radial = ask => rings(ask, { from: 0, span: TAU, inner: 8, avenue: 1.8, cycle: [["road", 1.2], ["row", 2.4, -1], ["row", 2.4, 1]] });
const canals = ask => rings(ask, { from: Math.PI * 0.28, span: Math.PI * 1.44, inner: 9, avenue: 1.6, cycle: [["water", 1.8], ["road", 1], ["row", 2.4, -1], ["row", 2.4, 1], ["road", 1]] });

// ---------- wards: each district built round its own green square, the wards set in a grid of streets (Savannah) ----------
function ward({ n, hall }) {
  const GREEN = 2.2, STREET = 1.1, lots = [], streets = [GREEN + STREET / 2];
  let h = GREEN + STREET, rows = 0;
  while (lots.length < n) {
    const mid = h + PITCH / 2, reach = mid - PITCH, count = reach < 0 ? 0 : Math.floor((reach * 2) / PITCH) + 1, outward = rows % 2 === 1;
    // back, left, right, front: the side nearest the name fills last
    for (const [side, a] of [[[0, -1], 0], [[-1, 0], Math.PI / 2], [[1, 0], -Math.PI / 2], [[0, 1], Math.PI]]) for (let i = 0; i < count && lots.length < n; i++) {
      // from the middle of the side outwards, so a part-filled side faces the square squarely
      const t = (count % 2 ? Math.ceil(i / 2) * (i % 2 ? 1 : -1) : (Math.floor(i / 2) + 0.5) * (i % 2 ? -1 : 1)) * PITCH;
      lots.push({ x: side[0] ? side[0] * mid : t, z: side[1] ? side[1] * mid : t, a: outward ? a + Math.PI : a });
    }
    h += PITCH; rows++;
    if (rows % 2 === 0 && lots.length < n) { streets.push(h + STREET / 2); h += STREET; }
  }
  streets.push(h + STREET / 2);
  const half = h + STREET + 0.1;
  return { lots, hall: hall ? { x: 0, z: 0, a: 0 } : null, green: GREEN, streets, half, front: half + APRON };
}
function wards(ask) {
  const made = ask.map(ward), wide = w => w.half * 2, deep = w => w.half + w.front;
  const target = Math.max(Math.sqrt(made.reduce((s, w) => s + wide(w) * deep(w), 0) * 1.5), ...made.map(wide));
  const rows = [];
  made.forEach((w, d) => {
    const row = rows[rows.length - 1];
    if (row && row.width + wide(w) <= target) { row.list.push([w, d]); row.width += wide(w); row.deep = Math.max(row.deep, deep(w)); }
    else rows.push({ list: [[w, d]], width: wide(w), deep: deep(w) });
  });
  const blocks = [], roads = [], greens = [];
  let back = 0;
  for (const row of rows) {
    let left = -row.width / 2;
    for (const [w, d] of row.list) {
      const x = left + w.half, z = back + (row.deep - deep(w)) / 2 + w.half; left += wide(w);
      const move = l => l && { x: l.x + x, z: l.z + z, a: l.a };
      blocks[d] = { lots: w.lots.map(move), hall: move(w.hall), poly: rect(x - w.half, z - w.half, x + w.half, z + w.front), centre: [x, z], nameAt: nameSpot(x, [...w.lots.map(move), move(w.hall)]) };
      greens.push({ poly: rect(x - w.green, z - w.green, x + w.green, z + w.green), d });
      for (const s of w.streets) roads.push({ pts: closed(rect(x - s, z - s, x + s, z + s)), w: 1.1, d });
    }
    back += row.deep;
  }
  return { blocks, roads, water: [], greens, centre: [0, back / 2] };
}

// circles packed together, in the order given: the first at the middle, each next one as close in as it fits against
// those already there; `squash` above 1 keeps the cluster wider than deep
function pack(radii, gap, squash = 1) {
  const at = [];
  radii.forEach((r, d) => {
    let best = d ? null : [0, 0];
    for (const [other, [ox, oz]] of at.entries()) for (let k = 0; d && k < 48; k++) {
      const a = (k / 48) * TAU, away = radii[other] + r + gap, x = ox + away * Math.sin(a), z = oz + away * Math.cos(a), score = x * x + z * z * squash;
      if ((!best || score < best[2]) && at.every(([px, pz], j) => Math.hypot(x - px, z - pz) >= radii[j] + r + gap - 0.01)) best = [x, z, score];
    }
    at.push([best[0], best[1]]);
  });
  return at;
}

// ---------- old town: three ridge streets winding out from the main square, the quarters strung along them (Siena) ----------
function oldtown(ask) {
  const SQUARE = 5.5, NAME = 1.8, GAP = 6, END = 2.4, APART = 2.56, STREET = 1.1, BACK = 1.9, WAVE = 36;
  const total = ask.reduce((s, d) => s + d.n + 1, 0), pairs = Math.max(1, Math.min(3, Math.round(Math.sqrt(total) / 8)));
  // rows either side of a ridge street, in pairs with a back lane between one pair and the next
  const offsets = [], backs = [];
  for (let k = 0, o = STREET / 2 + 1.1; k < pairs; k++) {
    offsets.push(o, o + 2.65);
    if (k + 1 < pairs) backs.push(o + 2.65 + BACK);
    o += 2.65 + BACK * 2;
  }
  const half = offsets[offsets.length - 1] + 1.5, bend = (WAVE * WAVE) / (4 * Math.PI * Math.PI * half * 2);
  // an arm: a distance s out from the square along a wavy line, and o to its left
  const arm = heading => {
    const out = [Math.sin(heading), Math.cos(heading)], side = [out[1], -out[0]];
    const at = (s, o = 0) => {
      const p = ((s - SQUARE) / WAVE) * TAU, w = bend * Math.sin(p), slope = (bend * TAU * Math.cos(p)) / WAVE, run = Math.hypot(1, slope);
      const nx = (side[0] - out[0] * slope) / run, nz = (side[1] - out[1] * slope) / run;
      return [out[0] * s + side[0] * w + nx * o, out[1] * s + side[1] * w + nz * o];
    };
    return { at, end: SQUARE, line: [], lots: [] };
  };
  const arms = [Math.PI, Math.PI / 3, -Math.PI / 3].map(arm);
  const trace = (a, to) => { const pts = []; for (let s = SQUARE - 1; s < to; s += 0.6) pts.push(a.at(s)); pts.push(a.at(to)); return pts; };
  for (const a of arms) a.guide = trace(a, SQUARE + total * 3 + 40);
  const blocks = [], roads = [], greens = [], lanes = [], all = [];
  const farFrom = (x, z) => all.every(l => Math.hypot(l.x - x, l.z - z) >= APART);
  ask.forEach(({ n, hall }, d) => {
    const a = arms.reduce((best, next) => (next.end < best.end - 0.01 ? next : best)), others = arms.filter(o => o !== a);
    const from = a.end + GAP, need = n + (hall ? 1 : 0), lots = [];
    // a cross lane in the gap before the quarter, bending as it leaves the street, as far as the houses let it
    for (const way of [-1, 1]) {
      const pts = [a.at(a.end + 2)];
      for (let o = 0.7; o <= half; o += 0.7) {
        const [x, z] = a.at(a.end + 2 + 0.7 * Math.sin(o / 2.5), way * o);
        if (!farFrom(x, z) || others.some(b => offLine(b.guide, x, z) < half)) break;
        pts.push([x, z]);
      }
      if (pts.length > 2) { lanes.push(pts); roads.push({ pts, w: 0.9, d }); }
    }
    let to = from;
    for (let s = from; lots.length < need && s < from + need * 3 + 200; s += 0.15) for (const [row, o] of offsets.entries()) for (const way of [-1, 1]) {
      if (lots.length >= need) break;
      const [x, z] = a.at(s, way * o), [fx, fz] = a.at(s);
      if (!farFrom(x, z) || offLine(a.guide, x, z) < STREET / 2 + 0.9 || lanes.some(l => offLine(l, x, z) < 1.4)) continue;
      if (Math.hypot(x, z) < SQUARE + 1.8 || backs.some(b => Math.abs(offLine(a.guide, x, z) - b) < 1.4)) continue;
      if (others.some(b => offLine(b.guide, x, z) - offLine(a.guide, x, z) < 2.8)) continue;
      const lot = { x, z, a: Math.atan2(fx - x, fz - z), s, row };
      lots.push(lot); all.push(lot); to = s;
    }
    a.end = to;
    // this quarter's ground, as wide as the arm but never past half way to another arm
    const reach = (s, way) => { let o = 0; while (o + 0.4 <= half) { const [x, z] = a.at(s, way * (o + 0.4)); if (others.some(b => offLine(b.guide, x, z) < o + 0.4)) break; o += 0.4; } return a.at(s, way * o); };
    const marks = []; for (let s = from - END; s < to + END; s += 0.8) marks.push(s); marks.push(to + END);
    const poly = [...marks.map(s => reach(s, 1)), ...[...marks].reverse().map(s => reach(s, -1))];
    for (const o of backs) for (const way of [-1, 1]) {
      const pts = marks.filter(s => s >= from - 1 && s <= to + 1).map(s => a.at(s, way * o)).filter(([x, z]) => others.every(b => offLine(b.guide, x, z) > o + 1));
      if (pts.length > 2) roads.push({ pts, w: 0.9, d });
    }
    // the hall nearest the square; then the front rows, and the middle of each, for the buildings most relied on
    const mid = (from + to) / 2, [first, ...rest] = lots, ordered = (hall ? rest : lots).sort((p, q) => p.row - q.row || Math.abs(p.s - mid) - Math.abs(q.s - mid));
    const bare = l => l && { x: l.x, z: l.z, a: l.a };
    blocks[d] = { lots: ordered.map(bare), hall: hall ? bare(first) : null, poly, centre: a.at(mid), nameAt: (([x, z]) => [x, 0, z])(a.at(from - NAME)) };
  });
  const streets = arms.filter(a => a.end > SQUARE).map(a => ({ pts: trace(a, a.end + END), w: STREET, d: -1 }));
  // the paved square, shell shaped in the real town, with its tall brick tower at the front
  const paving = [[1.4, 2.8], [4.2, 2.8]].map(([r, w]) => ({ pts: closed(ring(0, 0, r, 36)), w, d: -1 }));
  const monument = [[0, 4.5, 3.6, 0.9, 9, 0.9, "#b0603a"], [0, 9.4, 3.6, 1.3, 0.9, 1.3, "#e8e4da"], [0, 10.3, 3.6, 0.7, 0.9, 0.7, "#b0603a"]];
  return { blocks, roads: [...streets, ...paving, ...roads], water: [], greens, monument, centre: [0, 0] };
}

// ---------- spiral: districts follow one another outwards from a castle, a moat beside them (Edo) ----------
function spiral(ask) {
  const TURN = 8, START = 11.5, GAP = 5, radius = t => START + (TURN * t) / TAU;
  const polar = (t, o = 0) => { const r = radius(t) + o; return [r * Math.sin(t), r * Math.cos(t)]; };
  const along = (t0, t1, o) => { const n = Math.max(2, Math.ceil((t1 - t0) / 0.09)); return Array.from({ length: n + 1 }, (_, i) => polar(t0 + ((t1 - t0) * i) / n, o)); };
  const band = (t0, t1, near, away) => [...along(t0, t1, near), ...along(t0, t1, away).reverse()];
  const blocks = [], roads = [], water = [];
  let t = 0;
  ask.forEach(({ n, hall }, d) => {
    const t0 = t, name = t0 + (GAP - 2.2) / radius(t0), lots = [], need = n + (hall ? 1 : 0), step = a => 2.45 / (radius(a) - 2.2);
    t += GAP / radius(t);
    // two rows back to back, a pair at a time along the spiral
    let last = t;
    while (lots.length < need) {
      for (const side of [-1, 1]) if (lots.length < need) { const [x, z] = polar(t, side * 1.2); lots.push({ x, z, a: side > 0 ? t : t + Math.PI }); }
      last = t; t += step(t);
    }
    t = last + 1.65 / (radius(last) - 2.2);
    const [x, z] = polar(name);
    blocks.push({ hall: hall ? lots[0] : null, lots: lots.slice(hall ? 1 : 0), poly: band(t0, t, -3.35, 3.35), centre: polar((t0 + t) / 2), nameAt: [x, 0, z] });
    for (const o of [-2.85, 2.85]) roads.push({ pts: along(t0, t, o), w: 0.9, d });
    roads.push({ pts: [polar(t0 + 0.5 / radius(t0), -2.85), polar(t0 + 0.5 / radius(t0), 2.85)], w: 0.9, d });
    water.push({ poly: band(t0, t, 3.4, 4.6), d });
  });
  // the castle: a stepped keep inside the first moat
  const monument = [[5, "#8d8a83"], [3.8, "#e8e4da"], [3, "#3f4a56"], [2.4, "#e8e4da"], [1.8, "#3f4a56"], [1.2, "#e8e4da"], [0.7, "#facc15"]].map(([w, c], i) => [0, 0.45 + i * 0.8, 0, w, i % 2 || !i ? 0.9 : 0.7, w, c]);
  const moat = [...closed(ring(0, 0, 6.8, 36)), ...closed(ring(0, 0, 5.4, 36)).reverse()];
  return { blocks, roads: [...roads, { pts: closed(ring(0, 0, 4.6, 36)), w: 0.9, d: -1 }], water: [...water, { poly: moat, d: -1 }], greens: [{ poly: ring(0, 0, 4, 28), d: -1 }], monument, centre: [0, 0] };
}

// ---------- rings of rings: each district a ring of houses with its hall in the middle, the districts ringed in turn (Ba-ila) ----------
function compound({ n, hall }) {
  const lots = [], lanes = [2];
  let r = 3.5, rows = 0, last = r;
  while (lots.length < n) {
    // a gap towards the village's middle, for the way in
    const gate = Math.asin(Math.min(0.95, 1.75 / (r - 0.9))), step = (PITCH + 0.05) / (r - 0.9), room = TAU - gate * 2, fit = Math.max(1, Math.floor(room / step)), take = Math.min(fit, n - lots.length);
    // from the back of the ring round both ways, so the best houses face the way in
    const slots = Array.from({ length: fit }, (_, i) => gate + (room / fit) * (i + 0.5)).sort((a, b) => Math.abs(a - Math.PI) - Math.abs(b - Math.PI) || a - b).slice(0, take);
    for (const p of slots) lots.push({ p, r, a: rows % 2 ? p : p + Math.PI });
    last = r; r += PITCH; rows++;
    if (rows % 2 === 0 && lots.length < n) { lanes.push(r - PITCH + 1.7); r += 1; }
  }
  return { lots, hall: !!hall, lanes, r: last + 2.45 };
}
function villageRings(ask) {
  // as in the real villages, the chief's ring (the biggest district) and its neighbours stand inside the great ring and
  // the rest make the ring: as many inside as gives the smallest village
  const made = ask.map(compound), GATE = 0.5;
  const width = (c, R) => 2 * Math.asin(Math.min(1, (c.r + 0.15) / R));
  const arrange = k => {
    const inner = made.slice(0, k), rest = made.slice(k), at = pack(inner.map(c => c.r), 0.4);
    const mid = i => (at.reduce((m, p) => Math.min(m, p[i]), 0) + at.reduce((m, p) => Math.max(m, p[i]), 0)) / 2, mx = mid(0), mz = mid(1);
    const spots = at.map(([x, z]) => [x - mx, z - mz]), core = spots.reduce((m, [x, z], i) => Math.max(m, Math.hypot(x, z) + inner[i].r), 0);
    const outer = rest.reduce((m, c) => Math.max(m, c.r), 0);
    let R = core + outer + 2.8;
    while (rest.reduce((s, c) => s + width(c, R), 0) > TAU - GATE) R += 0.5;
    return { k, spots, outer, R, extent: R + outer };
  };
  // at least half the districts stay in the ring, so there is a ring to see
  let best = arrange(Math.min(1, made.length));
  for (let k = 2; k <= Math.floor(made.length / 2); k++) { const next = arrange(k); if (next.extent < best.extent - 0.01) best = next; }
  const { k, spots, outer, R } = best, rest = made.slice(k);
  // the next biggest at the back, then to its left and right in turn; spare room is shared out; the way in is at the front
  const order = [];
  rest.forEach((c, i) => (i % 2 ? order.unshift(i + k) : order.push(i + k)));
  const spare = (TAU - GATE - rest.reduce((s, c) => s + width(c, R), 0)) / (rest.length || 1), street = R - outer - 1;
  const blocks = [], roads = [], greens = [];
  const settle = (d, x, z, inward, way) => {
    const c = made[d], place = l => ({ x: x + l.r * Math.sin(inward + l.p), z: z + l.r * Math.cos(inward + l.p), a: inward + l.a });
    blocks[d] = { lots: c.lots.map(place), hall: c.hall ? { x, z, a: inward } : null, poly: ring(x, z, c.r, 40), centre: [x, z], nameAt: nameSpot(x, [...c.lots.map(place), c.hall && { x, z }]) };
    greens.push({ poly: ring(x, z, 1.4, 16), d });
    for (const lane of c.lanes) roads.push({ pts: closed(ring(x, z, lane, 36)), w: 0.9, d });
    if (way > 2) roads.push({ pts: [2, way].map(s => [x + s * Math.sin(inward), z + s * Math.cos(inward)]), w: 0.9, d });
  };
  let at = GATE / 2;
  for (const d of order) {
    const w = width(made[d], R) + spare, p = at + w / 2; at += w;
    settle(d, R * Math.sin(p), R * Math.cos(p), p + Math.PI, R - street);   // each faces the village's middle
  }
  spots.forEach(([x, z], d) => settle(d, x, z, 0, 0));
  if (rest.length) roads.push({ pts: closed(ring(0, 0, street, 72)), w: 1, d: -1 });
  return { blocks, roads, water: [], greens, centre: [0, 0], inside: k };
}

// ---------- wings: superblocks along two curved wings, either side of a ceremonial avenue (Brasília) ----------
function wings(ask) {
  const total = ask.reduce((s, d) => s + d.n + 1, 0), K = Math.max(2, 2 * Math.round(Math.sqrt(total / 3) / 2));
  const offset = j => 2.5 + j * PITCH + Math.floor(j / 2) * 0.9, deepest = offset(K / 2 - 1) + 3;
  const cols = ask.map(d => Math.max(1, Math.ceil((d.n + (d.hall ? 1 : 0)) / K)));
  const length = cols.reduce((s, c) => s + c * PITCH + 2.4, 0), R = Math.max(length / 1.5, deepest * 3.5);
  const point = (p, o) => [(R - o) * Math.sin(p), R - (R - o) * Math.cos(p)];
  const arc = (p0, p1, o) => { const n = Math.max(2, Math.ceil(Math.abs(p1 - p0) / 0.03)); return Array.from({ length: n + 1 }, (_, i) => point(p0 + ((p1 - p0) * i) / n, o)); };
  // a column's angle leaves room at the inner (tighter) edge of the wing
  const column = (PITCH + 0.05) / (R - deepest), street = 2.1 / (R - deepest), AVENUE = 3.6 / (R - deepest);
  const used = [AVENUE, AVENUE], blocks = [], roads = [];
  ask.forEach(({ n, hall }, d) => {
    const i = d % 2, side = i ? -1 : 1, from = used[i], to = from + cols[d] * column + street; used[i] = to;
    const need = n + (hall ? 1 : 0), slots = [];
    // the rows by the highway fill first, the front side before the back, each from the avenue outwards
    for (let j = 0; j < K / 2 && slots.length < need; j++) for (const face of [1, -1]) for (let c = 0; c < cols[d] && slots.length < need; c++) {
      const p = side * (from + street / 2 + (c + 0.5) * column), o = face * offset(j);
      const [x, z] = point(p, o);
      slots.push({ o, lot: { x, z, a: -p + ((face > 0) === (j % 2 === 0) ? Math.PI : 0) } });
    }
    const front = slots.reduce((m, s) => Math.max(m, s.o), 0) + 2.5, back = slots.reduce((m, s) => Math.min(m, s.o), 0) - 1.4;
    const lo = Math.min(side * from, side * to), hi = Math.max(side * from, side * to), mid = (lo + hi) / 2;
    const lots = slots.map(s => s.lot), [nx, nz] = point(mid, front - 0.1);
    blocks[d] = { hall: hall ? lots[0] : null, lots: lots.slice(hall ? 1 : 0), poly: [...arc(lo, hi, back), ...arc(lo, hi, front).reverse()], centre: point(mid, 0), nameAt: [nx, 0, nz] };
    for (let j = 2; j < K / 2; j += 2) for (const face of [1, -1]) { const o = face * (offset(j) - PITCH / 2 - 0.45); if (o < front && o > back) roads.push({ pts: arc(lo, hi, o), w: 0.9, d }); }
    roads.push({ pts: [point(side * to, back), point(side * to, front - 0.4)], w: 1, d });
  });
  const ends = [-used[1], used[0]], low = deepest + 3, near = deepest + 1;
  roads.push({ pts: arc(ends[0], ends[1], 0), w: 2, d: -1 });
  for (const x of [-2.2, 2.2]) roads.push({ pts: [[x, -low - 6], [x, near]], w: 0.9, d: -1 });
  // at the far end of the avenue: the twin towers on their low base, with the bridge between them
  const monument = [[-0.45, 3, -low - 5, 0.55, 6, 1.1, "#e8e4da"], [0.45, 3, -low - 5, 0.55, 6, 1.1, "#e8e4da"], [0, 0.35, -low - 5, 3.2, 0.7, 2.2, "#cfd4dc"], [0, 3.4, -low - 5, 0.5, 0.25, 0.5, "#cfd4dc"]];
  return { blocks, roads, water: [], greens: [{ poly: rect(-1.5, 2, 1.5, near), d: -1 }], monument, centre: [0, 0] };
}

export const PLANS = [
  { id: "radial", name: "Paris", continent: "Europe", like: "Paris round the Arc de Triomphe: avenues fan out from a central square", build: radial },
  { id: "canals", name: "Amsterdam", continent: "Europe", like: "Amsterdam's canal belt: curved rows of houses with water between them", build: canals },
  { id: "wards", name: "Savannah", continent: "North America", like: "Savannah: each district is built round its own green square", build: wards },
  { id: "oldtown", name: "Siena", continent: "Europe", like: "Siena: three ridge streets wind out from the main square, the quarters strung along them", build: oldtown },
  { id: "spiral", name: "Edo", continent: "Asia", like: "Edo, old Tokyo: streets and moats spiral out from the castle", build: spiral },
  { id: "rings", name: "Ba-ila", continent: "Africa", like: "a Ba-ila village in Zambia: rings of houses, themselves set round one great ring", build: villageRings },
  { id: "wings", name: "Brasília", continent: "South America", like: "Brasília: superblocks along two curved wings, either side of a ceremonial avenue", build: wings },
];
export const planOf = id => PLANS.find(p => p.id === id) || PLANS[0];

export function townPlan(id, ask) {
  const town = planOf(id).build(ask);
  // the whole town, streets and water and all, centred on the middle of the stage
  const pts = [...[...town.blocks, ...town.water, ...town.greens].flatMap(s => s.poly), ...town.roads.flatMap(r => r.pts), ...(town.monument || []).flatMap(([x, , z, sx, , sz]) => [[x - sx / 2, z - sz / 2], [x + sx / 2, z + sz / 2]])];
  if (!town.blocks.length) return { blocks: [], roads: [], water: [], greens: [], monument: [], centre: [0, 0], bounds: { x: [-6, 6], z: [-6, 6] } };
  const span = k => [pts.reduce((m, p) => Math.min(m, p[k]), Infinity), pts.reduce((m, p) => Math.max(m, p[k]), -Infinity)];
  const bx = span(0), bz = span(1), dx = -(bx[0] + bx[1]) / 2, dz = -(bz[0] + bz[1]) / 2;
  const point = ([x, z]) => [x + dx, z + dz], lot = l => l && { x: l.x + dx, z: l.z + dz, a: l.a }, area = s => ({ ...s, poly: s.poly.map(point) });
  return {
    ...(town.inside ? { inside: town.inside } : {}),
    blocks: town.blocks.map(b => ({ lots: b.lots.map(lot), hall: lot(b.hall), poly: b.poly.map(point), centre: point(b.centre), nameAt: [b.nameAt[0] + dx, 0, b.nameAt[2] + dz] })),
    roads: town.roads.map(r => ({ ...r, pts: r.pts.map(point) })), water: town.water.map(area), greens: town.greens.map(area), centre: point(town.centre),
    monument: (town.monument || []).map(([x, y, z, ...size]) => [x + dx, y, z + dz, ...size]),
    bounds: { x: [bx[0] + dx, bx[1] + dx], z: [bz[0] + dz, bz[1] + dz] },
  };
}
