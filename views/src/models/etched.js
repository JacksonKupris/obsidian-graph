// An etched scale, as engraved on glass or metal: short ticks round a ring, every `major`th one longer. Positions for line
// segments, flat on y = 0, shared by any view that reads a value off a rim.
export function etched(radius, { ticks = 96, major = 8, short = 0.025, long = 0.06 } = {}) {
  const out = [];
  for (let k = 0; k < ticks; k++) {
    const a = (k / ticks) * Math.PI * 2, inner = radius * (1 - (k % major ? short : long));
    out.push(Math.cos(a) * radius, 0, Math.sin(a) * radius, Math.cos(a) * inner, 0, Math.sin(a) * inner);
  }
  return out;
}
