// Grains settling where a field is nought, as sand does on a shaken plate: each starts somewhere and walks down the slope
// of |field| until it rests. Only grains that come to rest are returned, so none is ever shown where the field still moves.
// field(x, z) -> number · box { x0, x1, z0, z1 } · shared by any view that gathers particles onto a line.
// Returns [{ from: [x, z], to: [x, z] }].
export function settle(field, box, { count = 1600, within = 0.02, steps = 24, seed = 1 } = {}) {
  let s = seed >>> 0;
  const random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const wide = box.x1 - box.x0, deep = box.z1 - box.z0, d = Math.max(wide, deep) / 500, most = Math.max(wide, deep) / 12, out = [];
  for (let k = 0; k < count; k++) {
    const from = [box.x0 + random() * wide, box.z0 + random() * deep];
    let [x, z] = from;
    for (let i = 0; i < steps; i++) {
      const v = field(x, z);
      if (Math.abs(v) <= within / 4) break;
      const gx = (field(x + d, z) - v) / d, gz = (field(x, z + d) - v) / d, g2 = gx * gx + gz * gz;
      if (g2 < 1e-12) break;
      const len = Math.abs(v) / Math.sqrt(g2), cut = Math.min(1, most / len) * (v / g2);
      x = Math.max(box.x0, Math.min(box.x1, x - gx * cut)); z = Math.max(box.z0, Math.min(box.z1, z - gz * cut));
    }
    if (Math.abs(field(x, z)) <= within) out.push({ from, to: [x, z] });
  }
  return out;
}
