// Sand on a vibrating plate (Chladni's figures). A grain on a shaking plate is thrown, and lands a short way off in any
// direction: the harder the plate shakes under it, the farther. So it wanders until it reaches a place that does not move,
// and there it stays. Nothing pulls it there; the still lines fill because they are the only places nothing throws it from.
// Pure (no screen), so tests check it. The plate is a square from -half to half.

// The plate's swing at any point, blended from the swings of the notes standing on it: nearer counts more.
export const blend = (points, values, soft) => (x, z) => {
  let s = 0, t = 0;
  for (let i = 0; i < points.length; i++) { const w = 1 / ((x - points[i][0]) ** 2 + (z - points[i][1]) ** 2 + soft) ** 2; s += w * values[i]; t += w; }
  return t ? s / t : 0;
};

// How hard each place shakes, 0 to 1, read from a grid so a hundred thousand grains can ask. A shape that moves only a
// few notes leaves most of the plate nearly still, so the measure is the plate's own middle swing: the still lines stay
// where the field is nought, and everywhere clearly off them shakes.
export function shaker(field, half, cells = 128) {
  const n = cells + 1, v = new Float32Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) v[r * n + c] = field((c / cells) * 2 * half - half, (r / cells) * 2 * half - half);
  const sizes = Float32Array.from(v, Math.abs).sort(), q = Math.max(1e-6, 0.6 * sizes[sizes.length >> 1]);
  return (x, z) => {
    const u = Math.max(0, Math.min(cells - 1e-6, ((x + half) / (2 * half)) * cells)), w = Math.max(0, Math.min(cells - 1e-6, ((z + half) / (2 * half)) * cells));
    const c = u | 0, r = w | 0, a = u - c, b = w - r, i = r * n + c;
    return Math.min(1, Math.abs((v[i] * (1 - a) + v[i + 1] * a) * (1 - b) + (v[i + n] * (1 - a) + v[i + n + 1] * a) * b) / q);
  };
}

export const REST = 0.1;
const HOP = 2.4, RATE = 60;   // a shake too weak to throw a grain; the longest hop; hops a second

// count grains thrown anywhere on the plate. at: [x, z, x, z, ...]. The same seed gives the same sand.
export function plateSand(shake, half, { count = 40000, seed = 1 } = {}) {
  let s = seed >>> 0 || 1;
  const random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const at = new Float32Array(count * 2), lie = 0.985 * half;
  const drop = i => { at[2 * i] = (random() * 2 - 1) * lie; at[2 * i + 1] = (random() * 2 - 1) * lie; };
  for (let i = 0; i < count; i++) drop(i);
  const lift = new Float32Array(count);   // how hard the plate shook under each grain at its last moment
  let owed = 0;
  return {
    count, at, lift,
    // one moment of shaking; returns how many grains were thrown
    step(dt) {
      const reach = HOP * Math.sqrt(Math.min(3, dt * RATE));
      let thrown = 0;
      for (let i = 0; i < count; i++) {
        const x = at[2 * i], z = at[2 * i + 1], a = shake(x, z);
        lift[i] = a < REST ? 0 : a;
        if (a < REST) continue;
        const turn = random() * 6.283185307, far = reach * a * (0.4 + 1.2 * random());
        at[2 * i] = Math.max(-lie, Math.min(lie, x + Math.cos(turn) * far));
        at[2 * i + 1] = Math.max(-lie, Math.min(lie, z + Math.sin(turn) * far));
        thrown++;
      }
      return thrown;
    },
    settle(seconds) { for (let t = 0; t < seconds * RATE; t++) if (!this.step(1 / RATE)) break; },
    // a tap at one spot throws the sand lying round it
    kick(x, z, radius) {
      for (let i = 0; i < count; i++) {
        const dx = at[2 * i] - x, dz = at[2 * i + 1] - z, d = Math.hypot(dx, dz);
        if (d >= radius) continue;
        const far = (radius - d) * random() * 0.6 / (d || 1);
        at[2 * i] = Math.max(-lie, Math.min(lie, x + dx * (1 + far)));
        at[2 * i + 1] = Math.max(-lie, Math.min(lie, z + dz * (1 + far)));
      }
    },
    // new sand: each second this share of the grains is dropped again, anywhere
    sift(dt, share) {
      owed += dt * share * count;
      const n = Math.floor(owed); owed -= n;
      for (let k = 0; k < n; k++) drop((random() * count) | 0);
      return n;
    },
  };
}
