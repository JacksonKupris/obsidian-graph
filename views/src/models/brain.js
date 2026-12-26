// The real cortex for the Neural view, and the way the host's note places are moved onto it.
//   cortex(guide) → { mesh: { p, f, l, index } for models/tissue.js, fit([x, y, z]) → the same place on the real brain, licence }
//   guide: the host's own cortex grid (science.brainSurface): it says how long the brain is, where its middle is and which
//   lobe lies in which direction. y downward, as the host's maps are.
// The host places notes on its drawn-by-formula cortex; fit() moves each along the line from the centre, by how much further or
// nearer the real surface is in that direction, so a note in the grey matter stays in the grey matter.
import { BRAIN_MODEL } from "./brain-model.js";

const DOWN = 36, ROUND = 72;   // direction bins, 5 degrees each
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const bin = (x, y, z) => {
  const r = Math.hypot(x, y, z) || 1, a = Math.min(DOWN - 1, Math.floor((Math.acos(y / r) / Math.PI) * DOWN));
  return a * ROUND + Math.min(ROUND - 1, Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 0.5) * ROUND));
};

// the outermost radius in every direction, and whatever part is there; empty directions take their neighbours'
function outline(p, parts) {
  const r = new Float32Array(DOWN * ROUND), part = new Float32Array(DOWN * ROUND);
  for (let i = 0; i < p.length / 3; i++) {
    const at = bin(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), far = Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    if (far > r[at]) { r[at] = far; if (parts) part[at] = parts[i]; }
  }
  for (let pass = 0; pass < DOWN && r.includes(0); pass++) {
    const was = r.slice();
    for (let at = 0; at < r.length; at++) {
      if (was[at]) continue;
      const a = Math.floor(at / ROUND), b = at % ROUND;
      const near = [[a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]].filter(([i]) => i >= 0 && i < DOWN).map(([i, j]) => i * ROUND + ((j + ROUND) % ROUND)).filter(n => was[n]);
      if (near.length) { r[at] = near.reduce((s, n) => s + was[n], 0) / near.length; part[at] = part[near[0]]; }
    }
  }
  return { r, part };
}

export function cortex(guide) {
  const packed = new Int16Array(bytes(BRAIN_MODEL.points).buffer), count = packed.length / 3;
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < guide.p.length; i++) { const k = i % 3; low[k] = Math.min(low[k], guide.p[i]); high[k] = Math.max(high[k], guide.p[i]); }
  const half = (high[2] - low[2]) / 2, mid = low.map((v, k) => (v + high[k]) / 2);
  const p = new Float32Array(count * 3);
  for (let i = 0; i < p.length; i++) p[i] = (packed[i] / BRAIN_MODEL.scale) * half + mid[i % 3];
  const ours = outline(guide.p, guide.l), real = outline(p);
  const l = new Float32Array(count);
  for (let i = 0; i < count; i++) l[i] = ours.part[bin(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])];
  const f = Float32Array.from(bytes(BRAIN_MODEL.fold), v => v / 255);
  const index = new Uint16Array(bytes(BRAIN_MODEL.faces).buffer);
  const fit = at => {
    const b = bin(at[0], at[1], at[2]), k = ours.r[b] ? Math.max(0.7, Math.min(1.25, real.r[b] / ours.r[b])) : 1;
    return [at[0] * k, at[1] * k, at[2] * k];
  };
  return { mesh: { p, f, l, index }, fit, licence: BRAIN_MODEL.licence };
}
