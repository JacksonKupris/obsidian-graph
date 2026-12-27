// The hydrogen orbitals the Atom draws its clouds from, against answers known from the textbooks: how far out the electron is on
// average, which way each shape points, where it can never be, and the order electrons fill the orbitals.
//   node tests/test_hydrogen.js
import { checks } from "./kit.js";
import { sampler, orbitalOf, meanRadius, radial, angular } from "../src/models/hydrogen.js";

const { ok, same, done } = checks("hydrogen");

// a fixed stream of numbers, so a run can be repeated
const seeded = (s = 7) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const N = 20000;
const draws = (n, l, m) => { const next = sampler(n, l, m, seeded()); return Array.from({ length: N }, next); };
const mean = (list, f) => list.reduce((s, p) => s + f(p), 0) / list.length;
const r = p => Math.hypot(...p);
const near = (got, want, slack, what) => ok(Math.abs(got - want) <= slack, `${what}: ${got.toFixed(3)}, known ${want.toFixed(3)}`);

// average distance from the nucleus is (3n² − l(l+1)) / 2 Bohr radii
for (const [n, l] of [[2, 0], [2, 1], [3, 0], [3, 2], [4, 1], [4, 3]]) near(mean(draws(n, l, 0), r), meanRadius(n, l), meanRadius(n, l) * 0.02, `n=${n} l=${l} mean distance`);
same("the formula itself", [meanRadius(1, 0), meanRadius(2, 1), meanRadius(3, 0)], [1.5, 5, 13.5]);

// an s cloud is round; a p cloud points along its axis; m picks the axis
for (const axis of [0, 1, 2]) near(mean(draws(2, 0, 0), p => (p[axis] / r(p)) ** 2), 1 / 3, 0.01, `2s is round (axis ${axis})`);
[[-1, 1], [0, 2], [1, 0]].forEach(([m, axis]) => near(mean(draws(2, 1, m), p => (p[axis] / r(p)) ** 2), 3 / 5, 0.01, `2p m=${m} lies along axis ${axis}`));

// where it can never be: the 2s shell has a gap at two Bohr radii, a d cloud two cones
ok(Math.abs(radial(2, 0, 2)) < 1e-9, "2s: nothing at two Bohr radii");
ok(Math.abs(angular(2, 0, [Math.sqrt(2 / 3), 0, Math.sqrt(1 / 3)])) < 1e-9, "3d z²: nothing on its cones");
ok(Math.abs(angular(3, -2, [0, Math.SQRT1_2, Math.SQRT1_2])) < 1e-9, "4f xyz: nothing on a flat of it");

// every orbital of a shell has its own shape: no two agree everywhere
{ const next = seeded(3), probes = Array.from({ length: 400 }, () => { const v = [next() - 0.5, next() - 0.5, next() - 0.5], d = r(v); return v.map(x => x / d); });
  const shapes = [];
  for (let l = 0; l <= 3; l++) for (let m = -l; m <= l; m++) { const v = probes.map(p => angular(l, m, p)), d = r(v); shapes.push(v.map(x => x / d)); }
  let closest = 0;
  for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) closest = Math.max(closest, Math.abs(shapes[i].reduce((s, x, k) => s + x * shapes[j][k], 0)));
  ok(shapes.length === 16 && closest < 0.35, `sixteen different shapes (most alike ${closest.toFixed(2)})`); }

// filling: s, then p, then d, then f; each orbital of a kind takes one before any takes two
const fill = (n, count) => Array.from({ length: count }, (_, j) => orbitalOf(n, j)).map(o => `${o.l}:${o.m}`);
same("the second shell: s twice, each p once, then each p again", fill(2, 8), ["0:0", "0:0", "1:-1", "1:0", "1:1", "1:-1", "1:0", "1:1"]);
for (const [n, holds] of [[2, 8], [3, 18], [4, 32]]) {
  const got = fill(n, holds), times = got.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {});
  same(`shell ${n}: ${holds} electrons, two to each of ${n * n} orbitals`, [Object.keys(times).length, [...new Set(Object.values(times))]], [n * n, [2]]);
}
// with the thinnest parts left out, the gaps stand clear: nothing near a p cloud's waist or a 2s shell's gap
{ const next = sampler(2, 1, 0, seeded(5), 0.2), p = Array.from({ length: 4000 }, next);
  ok(p.every(v => (v[2] / r(v)) ** 2 >= 0.2 - 1e-9), "a p cloud's two lobes are apart");
  const s = sampler(2, 0, 0, seeded(5), 0.2), q = Array.from({ length: 4000 }, s);
  ok(q.every(v => Math.abs(r(v) - 2) > 0.2) && q.some(v => r(v) < 2) && q.some(v => r(v) > 2), "the 2s gap is empty, with specks either side"); }
done();
