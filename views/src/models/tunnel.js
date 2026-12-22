// A railway tunnel opened along its top, for a view that shows lines underground: a rounded trough with a track bed and two
// rails, laid along a level path whose corners are curves.
import { BufferGeometry, Float32BufferAttribute, Color } from "three";

// The path [[x, z], ...] with its corners rounded, each by at most turn(i) for corner i. A corner where the track goes straight back
// stays a corner. Pure, so tests check it.
export function rounded(points, turn = () => 0.9) {
  const out = [], put = p => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1e-4) out.push(p); };
  points.forEach((p, i) => {
    const a = points[i - 1], b = points[i + 1]; if (!a || !b) { put(p); return; }
    const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    if (lu < 1e-6 || lv < 1e-6) { put(p); return; }
    const along = (u[0] * v[0] + u[1] * v[1]) / (lu * lv);
    if (along > 0.98 || along < -0.999) { put(p); return; }   // straight back, or straight on
    const d = Math.min(turn(i), lu * 0.45, lv * 0.45), from = [p[0] + (u[0] / lu) * d, p[1] + (u[1] / lu) * d], to = [p[0] + (v[0] / lv) * d, p[1] + (v[1] / lv) * d];
    for (let k = 0; k <= 6; k++) { const t = k / 6, s = 1 - t; put([s * s * from[0] + 2 * s * t * p[0] + t * t * to[0], s * s * from[1] + 2 * s * t * p[1] + t * t * to[1]]); }
  });
  return out;
}

// where a thing is that has gone `d` along the path: { at: [x, z], yaw }, held at the two ends
export function along(path) {
  const far = [0]; for (let i = 1; i < path.length; i++) far.push(far[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const long = far[far.length - 1];
  return { long, at(d) {
    const s = Math.max(0, Math.min(long, d)); let i = 1; while (i < far.length - 1 && far[i] < s) i++;
    const a = path[i - 1], b = path[i], u = (s - far[i - 1]) / (far[i] - far[i - 1] || 1);
    return { at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  } };
}

// The tunnel as one geometry with a colour at each corner: r its radius, y its height (the middle of the tube)
export function tunnel(path, { r, y, shell, lining, rim, bed, rail, hoop = 1.7 }) {
  const pos = [], col = [], idx = [], c = new Color();
  // which way is sideways at each point: square to the track, wider on a bend so the walls stay as far apart
  const side = path.map((p, i) => {
    const a = path[i - 1] || p, b = path[i + 1] || p, one = (f, t) => { const l = Math.hypot(t[0] - f[0], t[1] - f[1]); return l ? [(t[0] - f[0]) / l, (t[1] - f[1]) / l] : null; };
    const u = one(a, p), v = one(p, b), w = u || v || [1, 0], x = v || u || [1, 0], m = [w[0] + x[0], w[1] + x[1]], l = Math.hypot(...m);
    if (l < 0.5) return [w[1], -w[0]];
    const k = Math.min(1.5, 2 / l) / l; return [m[1] * k, -m[0] * k];
  });
  // a strip through the points of a profile ([sideways, up]), carried along the path
  const strip = (profile, colour) => {
    const n = profile.length, from = pos.length / 3; c.set(colour);
    path.forEach((p, i) => { for (const [s, h] of profile) { pos.push(p[0] + side[i][0] * s, y + h, p[1] + side[i][1] * s); col.push(c.r, c.g, c.b); } });
    for (let i = 0; i + 1 < path.length; i++) for (let j = 0; j + 1 < n; j++) { const a = from + i * n + j, b = a + n; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  };
  const arc = (q, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [q * Math.cos(a), q * Math.sin(a)]; });
  const t = r * 0.8, up = 0.35, floor = -r * 0.42, half = Math.sqrt(t * t - floor * floor);   // the walls come a little past the middle
  strip(arc(r, -Math.PI - up, up, 12), shell);
  strip(arc(t, up, -Math.PI - up, 12), lining);
  for (const a of [up, -Math.PI - up]) { const o = [r * Math.cos(a), r * Math.sin(a)], q = [t * Math.cos(a), t * Math.sin(a)]; strip(a === up ? [o, q] : [q, o], rim); }
  strip([[half, floor], [-half, floor]], bed);
  for (const x of [-0.36, 0.36]) strip([[x * r + 0.03, floor], [x * r + 0.03, floor + 0.05], [x * r - 0.03, floor + 0.05], [x * r - 0.03, floor]], rail);
  // both ends closed, like a buffer stop
  for (const [i, turn] of [[0, 1], [path.length - 1, -1]]) {
    const from = pos.length / 3, ring = arc(r, -Math.PI - up, up, 12); c.set(rim);
    for (const [s, h] of [[0, 0], ...ring]) { pos.push(path[i][0] + side[i][0] * s, y + h, path[i][1] + side[i][1] * s); col.push(c.r, c.g, c.b); }
    for (let j = 1; j <= 12; j++) idx.push(from, from + (turn > 0 ? j : j + 1), from + (turn > 0 ? j + 1 : j));
  }
  // hoops over the top, so it still reads as a tube
  const way = along(path), n = hoop ? Math.floor(way.long / hoop) : 0;
  for (let k = 0; k < n; k++) {
    const { at, yaw } = way.at((k + 0.5) * (way.long / n)), sx = Math.cos(yaw), sz = -Math.sin(yaw), fx = Math.sin(yaw) * 0.045, fz = Math.cos(yaw) * 0.045, from = pos.length / 3, ring = arc(r, up, Math.PI - up, 8); c.set(rim);
    for (const [s, h] of ring) for (const f of [-1, 1]) for (const q of [1, 0.88]) { pos.push(at[0] + sx * s * q + fx * f, y + h * q, at[1] + sz * s * q + fz * f); col.push(c.r, c.g, c.b); }
    for (let j = 0; j + 1 < ring.length; j++) { const a = from + j * 4, b = a + 4; for (const [u, v] of [[0, 2], [2, 3], [3, 1], [1, 0]]) idx.push(a + u, a + v, b + u, a + v, b + v, b + u); }
  }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
