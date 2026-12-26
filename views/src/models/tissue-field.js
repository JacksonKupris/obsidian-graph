// The sums behind the glowing tissue (tissue.js), with nothing to draw with, so they can be checked on their own.
//   sheet(grids, count, seed) → { p: xyz..., f: fold 0..1 } points spread evenly over the surfaces, a little way into them
//   owners(p, cells) → for each point, the index of the cell nearest to it (-1 with no cells)
//   levels(shots, now, last, count) → how lit each cell is at this moment: 1 as it fires, gone after `last` ms
// grids are models/shell.js's: { p, f, index } or { p, f, lat, lon }, y downward; the points come out y upward.

export function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function triangles(g) {
  if (g.index) return g.index;
  const out = [], wide = g.lon + 1;
  for (let a = 0; a < g.lat; a++) for (let b = 0; b < g.lon; b++) { const i = a * wide + b; out.push(i, i + 1, i + wide, i + 1, i + wide + 1, i + wide); }
  return out;
}

export function sheet(grids, count, seed = 7, depth = 0.05) {
  const tris = [], area = [];
  let total = 0;
  for (const g of grids) {
    const t = triangles(g);
    for (let i = 0; i < t.length; i += 3) {
      const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], u = [0, 1, 2].map(k => g.p[b + k] - g.p[a + k]), v = [0, 1, 2].map(k => g.p[c + k] - g.p[a + k]);
      const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      if (!(s > 0)) continue;
      total += s; area.push(total); tris.push({ g, a, b, c });
    }
  }
  const n = tris.length ? count : 0, p = new Float32Array(n * 3), f = new Float32Array(n), rnd = random(seed);
  for (let i = 0; i < n; i++) {
    const at = rnd() * total;
    let lo = 0, hi = area.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (area[mid] < at) lo = mid + 1; else hi = mid; }
    const { g, a, b, c } = tris[lo], r = Math.sqrt(rnd()), s = rnd(), w = [1 - r, r * (1 - s), r * s], deep = 1 - depth * rnd() * rnd();
    for (let k = 0; k < 3; k++) p[i * 3 + k] = (w[0] * g.p[a + k] + w[1] * g.p[b + k] + w[2] * g.p[c + k]) * (k === 1 ? -deep : deep);
    f[i] = w[0] * g.f[a / 3] + w[1] * g.f[b / 3] + w[2] * g.f[c / 3];
  }
  return { p, f };
}

export function owners(p, cells) {
  const n = p.length / 3, out = new Int32Array(n).fill(-1);
  if (!cells.length) return out;
  const low = [0, 1, 2].map(k => cells.reduce((m, c) => Math.min(m, c[k]), Infinity));
  const span = Math.max(...[0, 1, 2].map(k => cells.reduce((m, c) => Math.max(m, c[k]), -Infinity) - low[k]), 1e-9);
  const size = span / Math.max(1, Math.ceil(Math.cbrt(cells.length))), bins = new Map(), of = x => x.map((v, k) => Math.floor((v - low[k]) / size));
  const key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  const top = [0, 0, 0];
  cells.forEach((c, i) => { const b = of(c); b.forEach((v, k) => { top[k] = Math.max(top[k], v); }); const at = key(...b), list = bins.get(at); if (list) list.push(i); else bins.set(at, [i]); });
  for (let i = 0; i < n; i++) {
    const q = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], h = of(q);
    let best = -1, far = Infinity;
    const look = c => { const d = (cells[c][0] - q[0]) ** 2 + (cells[c][1] - q[1]) ** 2 + (cells[c][2] - q[2]) ** 2; if (d < far) { far = d; best = c; } };
    const out_ = Math.max(...h.map((v, k) => Math.max(-v, v - top[k], 0)));   // rings before the first bin that can hold a cell
    for (let r = out_; ; r++) {
      if (r > out_ + 3) { for (let c = 0; c < cells.length; c++) look(c); break; }   // an empty neighbourhood: look at them all
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) !== r) continue;
        for (const c of bins.get(key(h[0] + x, h[1] + y, h[2] + z)) || []) look(c);
      }
      if (best >= 0 && Math.sqrt(far) <= r * size) break;
    }
    out[i] = best;
  }
  return out;
}

// light added to light: how strongly to draw each of many glowing things, so that `count` of them shine about as much as `full`
export const faint = (count, full) => Math.min(1, Math.sqrt(full / Math.max(1, count)));

export function levels(shots, now, last, count, into = new Float32Array(count)) {
  into.fill(0);
  let lo = 0, hi = shots.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (shots[mid].t0 < now - last) lo = mid + 1; else hi = mid; }
  for (let i = lo; i < shots.length && shots[i].t0 <= now; i++) {
    const s = shots[i], v = 1 - (now - s.t0) / last;
    if (s.a >= 0 && v > into[s.a]) into[s.a] = v;
  }
  return into;
}
