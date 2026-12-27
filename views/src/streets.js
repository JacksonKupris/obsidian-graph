// Routes over a town's streets, and which topics the notes join. No drawing and no three.js: the City draws what this returns.
//   crossings(links, placeOf)  the pairs of districts joined by links, the most joined first
//   streetGraph(roads)         path(from, to): the shortest way along the streets, as points
export const MOST_ROUTES = 10, LEAST_LINKS = 2;

// `placeOf(id)` gives a note's district, or null for a note that takes no part (a map, a note in no topic).
// Each pair: { a, b (districts, a < b), n (links between them), ends [the note of a and of b with the most of those links] }
export function crossings(links, placeOf) {
  const pairs = new Map(), seen = new Set();
  for (const l of links) {
    if (l.kind === "wanted") continue;
    let s = l.source, t = l.target, a = placeOf(s), b = placeOf(t);
    if (a == null || b == null || a === b) continue;
    if (a > b) [a, b, s, t] = [b, a, t, s];
    const once = JSON.stringify([s, t]);   // two notes that link each other are one link between the topics
    if (seen.has(once)) continue;
    seen.add(once);
    const key = `${a}:${b}`;
    if (!pairs.has(key)) pairs.set(key, { a, b, n: 0, carry: [new Map(), new Map()] });
    const p = pairs.get(key);
    p.n++;
    for (const [side, id] of [[0, s], [1, t]]) p.carry[side].set(id, (p.carry[side].get(id) || 0) + 1);
  }
  const top = m => [...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0][0];
  return [...pairs.values()].filter(p => p.n >= LEAST_LINKS).sort((x, y) => y.n - x.n || x.a - y.a || x.b - y.b).slice(0, MOST_ROUTES)
    .map(({ a, b, n, carry }) => ({ a, b, n, ends: carry.map(top) }));
}

const STEP = 0.6;
export function streetGraph(roads) {
  const at = [], next = [];
  const join = (i, j) => { const run = Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z); next[i].push([j, run]); next[j].push([i, run]); };
  roads.forEach((r, road) => {
    let prev = -1;
    r.pts.forEach(([x, z], k) => {
      const [u, v] = r.pts[Math.max(0, k - 1)], parts = k ? Math.max(1, Math.ceil(Math.hypot(x - u, z - v) / STEP)) : 1;
      for (let s = 1; s <= parts; s++) {
        const i = at.push({ x: u + ((x - u) * s) / parts, z: v + ((z - v) * s) / parts, road, w: r.w }) - 1;
        next.push([]);
        if (prev >= 0) join(prev, i);
        prev = i;
      }
    });
  });
  // streets that touch or cross: a point of one within both half widths of a point of another
  const CELL = 2, cells = new Map(), key = (i, j) => `${i}:${j}`;
  at.forEach((p, i) => {
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of cells.get(key(cx + dx, cz + dz)) || []) {
      if (at[j].road !== p.road && Math.hypot(p.x - at[j].x, p.z - at[j].z) <= (p.w + at[j].w) / 2 + STEP) join(i, j);
    }
    const k = key(cx, cz);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  });
  // parts of town with no street between them are joined at their nearest points, so there is always a way
  for (;;) {
    const reached = new Uint8Array(at.length), queue = at.length ? [0] : [];
    if (at.length) reached[0] = 1;
    while (queue.length) for (const [j] of next[queue.pop()]) if (!reached[j]) { reached[j] = 1; queue.push(j); }
    let best = null, near = Infinity;
    for (let i = 0; i < at.length; i++) if (!reached[i]) for (let j = 0; j < at.length; j++) if (reached[j]) {
      const d = (at[i].x - at[j].x) ** 2 + (at[i].z - at[j].z) ** 2;
      if (d < near) { near = d; best = [i, j]; }
    }
    if (!best) break;
    join(...best);
  }
  const nearest = ([x, z]) => at.reduce((b, p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; return d < b[1] ? [i, d] : b; }, [-1, Infinity])[0];
  return {
    path(from, to) {
      const start = nearest(from), goal = nearest(to);
      if (start < 0) return [];
      const far = new Float64Array(at.length).fill(Infinity), back = new Int32Array(at.length).fill(-1), heap = [[0, start]];
      far[start] = 0;
      const push = item => { let i = heap.push(item) - 1; while (i && heap[(i - 1) >> 1][0] > item[0]) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; } heap[i] = item; };
      const pop = () => {
        const first = heap[0], last = heap.pop();
        if (heap.length) {
          let i = 0;
          for (;;) {
            let c = 2 * i + 1;
            if (c >= heap.length) break;
            if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
            if (heap[c][0] >= last[0]) break;
            heap[i] = heap[c]; i = c;
          }
          heap[i] = last;
        }
        return first;
      };
      while (heap.length) {
        const [d, i] = pop();
        if (i === goal) break;
        if (d > far[i]) continue;
        for (const [j, run] of next[i]) if (d + run < far[j]) { far[j] = d + run; back[j] = i; push([d + run, j]); }
      }
      const way = [];
      for (let i = goal; i >= 0; i = back[i]) way.push([at[i].x, at[i].z]);
      return way.reverse();
    },
  };
}
