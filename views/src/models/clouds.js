// Clouds built from round puffs, for any view that has weather or a sky. A fair cloud is a low heap with a flat dark base; a
// storm cloud climbs in a tower and spreads into an anvil where it can climb no further, as real ones do.
import { IcosahedronGeometry, Vector3, Color, Group, Mesh, MeshStandardMaterial, LineSegments, BufferGeometry, Float32BufferAttribute, LineBasicMaterial } from "three";

const SHADE = "#3f4857", FAIR_SHADE = "#8d99ab", LIT = "#f4f7fb";
// numbers from 0 to 1 that are the same on every run
export const dice = seed => { let s = (seed * 2654435761 + 1013904223) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// The puffs of one cloud standing on its base at [0, 0, 0]: r is how far it reaches, tall how high. Pure. Each { x, y, z, rx, ry }.
export function puffs({ r, tall, storm = false, seed = 1 }) {
  const rnd = dice(seed), out = [];
  const heap = (n, y, reach, size, flat = 0.86) => { for (let i = 0; i < n; i++) { const s = size * (0.72 + rnd() * 0.56), a = (i + rnd() * 0.7) * 2.4, far = reach * Math.sqrt((i + 0.3) / n); out.push({ x: Math.cos(a) * far, y: y + (rnd() - 0.3) * s * 0.4, z: Math.sin(a) * far, rx: s, ry: s * flat }); } };
  if (!storm) { heap(26, r * 0.18, r * 0.86, r * 0.22, 0.7); heap(20, r * 0.18 + tall * 0.3, r * 0.6, r * 0.23); heap(12, r * 0.2 + tall * 0.56, r * 0.36, r * 0.2); heap(5, r * 0.2 + tall * 0.76, r * 0.15, r * 0.16); return out; }
  heap(34, r * 0.22, r * 0.82, r * 0.25, 0.74);            // the base, wide and low
  heap(28, tall * 0.26, r * 0.68, r * 0.25);
  heap(24, tall * 0.44, r * 0.54, r * 0.23);
  heap(22, tall * 0.62, r * 0.46, r * 0.22);
  heap(16, tall * 0.78, r * 0.5, r * 0.26);
  heap(14, tall * 0.88, r * 0.7, r * 0.34, 0.4); heap(80, tall * 0.92, r * 1.15, r * 0.2, 0.42);         // the anvil, spread flat where the cloud can climb no further
  return out;
}
// One mesh a cloud. Every puff keeps its own round shading, bent towards the shape of the whole cloud, so the light falls
// across one body and not across a pile of balls.
function body(c, detail) {
  const ball = new IcosahedronGeometry(1, detail).getAttribute("position"), list = puffs(c), n = list.length * ball.count, at = new Float32Array(n * 3), normal = new Float32Array(n * 3), colour = new Float32Array(n * 3);
  const v = new Vector3(), out = new Vector3(), low = new Color(c.storm ? SHADE : FAIR_SHADE), high = new Color(LIT), ink = new Color(), high0 = c.tall + c.r * 0.2; let k = 0;
  for (const p of list) for (let i = 0; i < ball.count; i++, k += 3) {
    v.fromBufferAttribute(ball, i).normalize();
    const x = p.x + v.x * p.rx, y = p.y + v.y * p.ry, z = p.z + v.z * p.rx, s = 6.5 / c.r;
    const billow = 1 + 0.16 * (1 - 2 * Math.abs(Math.sin(x * s + 1.3) * Math.sin(y * s * 1.1 + z * s * 0.6) * Math.sin(z * s + 2.1))) * 0.5 + 0.05 * Math.sin(x * s * 2.7) * Math.sin(y * s * 2.9 + 1) * Math.sin(z * s * 2.5);
    at[k] = p.x + v.x * p.rx * billow; at[k + 1] = Math.max(p.y + v.y * p.ry * billow, 0.03 * Math.sin(x * s) * c.r); at[k + 2] = p.z + v.z * p.rx * billow;
    const h = Math.max(0, Math.min(1, at[k + 1] / high0));
    out.set(at[k], (h - 0.42) * c.r * 1.6, at[k + 2]).normalize();
    v.lerp(out, 0.62).normalize(); normal[k] = v.x; normal[k + 1] = v.y; normal[k + 2] = v.z;
    const up = Math.min(1, (c.storm ? h * 1.15 : 0.42 + h) * (0.82 + 0.18 * v.y)); ink.copy(low).lerp(high, Math.max(0, up)); colour[k] = ink.r; colour[k + 1] = ink.g; colour[k + 2] = ink.b;
  }
  const geo = new BufferGeometry();
  for (const [name, a] of [["position", at], ["normal", normal], ["color", colour]]) geo.setAttribute(name, new Float32BufferAttribute(a, 3));
  return geo;
}
// Every cloud. list: [{ at: [x, y, z] of its base, r, tall, storm, seed }]. show(i => boolean) hides whole clouds.
export function clouds(list, { detail = 3 } = {}) {
  const object = new Group(), material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const each = list.map(c => { const m = new Mesh(body(c, detail), material); m.position.set(...c.at); object.add(m); return m; });
  return { object, show(on) { each.forEach((m, i) => { m.visible = on(i); }); } };
}
// Rain under clouds: list: [{ at: [x, z], r, from: base height, to: (x, z) => ground height }], n drops each. fall(t) moves them; it stands still until told.
export function rain(list, { n = 220, color = "#a9cdf2", opacity = 0.62 } = {}) {
  const drops = list.flatMap((c, k) => { const rnd = dice(k + 41); return Array.from({ length: n }, () => { const a = rnd() * 6.283, d = c.r * 0.8 * Math.sqrt(rnd()), x = c.at[0] + Math.cos(a) * d, z = c.at[1] + Math.sin(a) * d; return { x, z, top: c.from + c.r * 0.1, low: c.to(x, z), at: rnd(), fast: 0.85 + rnd() * 0.3 }; }); });
  const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(new Float32Array(Math.max(1, drops.length) * 6), 3));
  const object = new LineSegments(geo, new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  object.frustumCulled = false; object.userData.backdrop = true; object.visible = drops.length > 0;
  const fall = t => {
    const p = geo.getAttribute("position");
    drops.forEach((d, i) => { const long = d.top - d.low, y = d.top - ((d.at + (t * 4.6 * d.fast) / long) % 1) * long; p.setXYZ(i * 2, d.x, y, d.z); p.setXYZ(i * 2 + 1, d.x + 0.03, Math.max(d.low, y - 0.34), d.z); });
    p.needsUpdate = true;
  };
  fall(0);
  return { object, fall, drops };
}
// the corners of a lightning bolt from a cloud's base to the ground, jagged but always the same for the same seed
export function bolt([x, z], from, to, seed) {
  const rnd = dice(seed + 7), n = 7, out = [];
  for (let i = 0; i <= n; i++) { const f = i / n, w = Math.sin(f * Math.PI) * 0.42; out.push([x + (rnd() - 0.5) * 2 * w, from + (to - from) * f, z + (rnd() - 0.5) * 2 * w]); }
  return out;
}
