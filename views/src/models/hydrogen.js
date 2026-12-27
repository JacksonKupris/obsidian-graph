// Where an electron is found round a hydrogen nucleus: the square of the wave function, radial part times real spherical
// harmonic, sampled point by point. Distances are in Bohr radii; the orbital's own axis is z. Pure (no GPU, no three.js).

// the associated Laguerre polynomial L_k^a(x), by its three-term recurrence
function laguerre(k, a, x) {
  let before = 0, at = 1;
  for (let i = 0; i < k; i++) [before, at] = [at, ((2 * i + 1 + a - x) * at - (i + a) * before) / (i + 1)];
  return at;
}
export function radial(n, l, r) {
  const rho = (2 * r) / n;
  return rho ** l * Math.exp(-rho / 2) * laguerre(n - l - 1, 2 * l + 1, rho);
}
// the real spherical harmonics up to f, m from -l to l, for a direction [x, y, z] of length one (not normalised)
const ANGULAR = [
  [() => 1],
  [([, y]) => y, ([, , z]) => z, ([x]) => x],
  [([x, y]) => x * y, ([, y, z]) => y * z, ([, , z]) => 3 * z * z - 1, ([x, , z]) => x * z, ([x, y]) => x * x - y * y],
  [([x, y]) => y * (3 * x * x - y * y), ([x, y, z]) => x * y * z, ([, y, z]) => y * (5 * z * z - 1), ([, , z]) => z * (5 * z * z - 3),
    ([x, , z]) => x * (5 * z * z - 1), ([x, y, z]) => z * (x * x - y * y), ([x, y]) => x * (x * x - 3 * y * y)],
];
export const angular = (l, m, dir) => ANGULAR[l][m + l](dir);
export const meanRadius = (n, l) => (3 * n * n - l * (l + 1)) / 2;

// a direction spread evenly over the sphere
export function anyway(rand) {
  const z = 2 * rand() - 1, a = 2 * Math.PI * rand(), flat = Math.sqrt(1 - z * z);
  return [flat * Math.cos(a), flat * Math.sin(a), z];
}
// the largest the shape gets, over a fine spread of directions
export function peak(l, m) {
  let top = 0;
  for (let i = 0; i < 4000; i++) {
    const z = 1 - (2 * (i + 0.5)) / 4000, a = i * 2.399963, flat = Math.sqrt(1 - z * z);
    top = Math.max(top, angular(l, m, [flat * Math.cos(a), flat * Math.sin(a), z]) ** 2);
  }
  for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) top = Math.max(top, angular(l, m, d) ** 2);
  return top;
}

// next() gives one place the electron of orbital (n, l, m) is found; rand gives numbers in [0, 1)
// floor: leave out places where the shape or the distance is less than this share of its strongest, as a textbook's drawing of
// an orbital does, so the lobes and the gaps between them stand clear (0: every place, as often as the formula says)
export function sampler(n, l, m, rand, floor = 0) {
  // distance: the running total of r² R² on a fine grid, read backwards
  const STEPS = 1200, far = 4 * n * n + 20, total = new Float64Array(STEPS + 1), dense = new Float64Array(STEPS + 1);
  for (let i = 1; i <= STEPS; i++) { const r = ((i - 0.5) / STEPS) * far; dense[i] = r * r * radial(n, l, r) ** 2; }
  const tall = dense.reduce((a, b) => Math.max(a, b), 0);
  for (let i = 1; i <= STEPS; i++) total[i] = total[i - 1] + (dense[i] < floor * tall ? 0 : dense[i]);
  const top = peak(l, m);
  return () => {
    const want = rand() * total[STEPS];
    let lo = 0, hi = STEPS;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (total[mid] < want) lo = mid; else hi = mid; }
    const r = ((lo + (want - total[lo]) / (total[hi] - total[lo] || 1)) / STEPS) * far;
    // direction: an even one, kept as often as the shape is strong there
    let dir = anyway(rand);
    for (let i = 0; i < 400; i++, dir = anyway(rand)) { const s = angular(l, m, dir) ** 2; if (s >= floor * top && rand() * top <= s) break; }
    return [dir[0] * r, dir[1] * r, dir[2] * r];
  };
}
// the orbital the j-th electron of shell n goes to: the s, then each p, d and f kind in turn, one in each before any takes two
export function orbitalOf(n, j) {
  let left = j;
  for (let l = 0; l < n; l++) {
    const wide = 2 * l + 1;
    if (left < 2 * wide) return { n, l, m: (left % wide) - l };
    left -= 2 * wide;
  }
  return { n, l: n - 1, m: 0 };
}
