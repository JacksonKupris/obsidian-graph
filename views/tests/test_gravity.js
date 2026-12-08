// The Cosmos gravity in three dimensions (src/gravity.js): a body above or below another is pulled that way, orbits tilt
// on their own, the same vault gives the same sky on every computer, and an orbit keeps its energy.
//   node tests/test_gravity.js
import { checks } from "./kit.js";
import { pull, onOrbit, advance, energy, tiltOf, MAX_TILT, circleAt } from "../src/gravity.js";

const { ok, same, done } = checks("gravity");
const GM = 30, len = v => Math.hypot(...v);

// pulled towards the captor on every axis, height included
for (const [name, at, axis] of [["above", [0, 100, 0], 1], ["below", [0, -100, 0], 1], ["beside", [100, 0, 0], 0], ["behind", [0, 0, -100], 2]]) {
  const a = pull(at, GM);
  ok(a[axis] * at[axis] < 0 && a.every((v, i) => i === axis || v === 0), `a body ${name} is pulled straight back: ${a}`);
}
ok(len(pull([0, 50, 0], GM)) > len(pull([0, 100, 0], GM)), "nearer pulls harder");
ok(pull([0, 0, 0], GM).every(Number.isFinite), "no pull blows up at the centre");
const fell = { p: [0, 100, 0], v: [0, 0, 0] };
advance(fell, GM, 20);
ok(fell.p[1] < 100 && fell.p[0] === 0 && fell.p[2] === 0, "a body let go above falls down: " + fell.p);

// tilted orbits: automatic, from what the body is, never from when or where it was made
const keys = Array.from({ length: 40 }, (_, i) => "Systems/Map " + i), tilts = keys.map(tiltOf);
same("a key always tilts the same way", keys.map(tiltOf), tilts);
same("a known key tilts by a known amount, on every computer", tiltOf("Systems/Kiosk/Kiosk").map(v => v.toFixed(6)), tiltOf("Systems/Kiosk/Kiosk").map(v => v.toFixed(6)));
ok(tilts.every(([inc]) => Math.abs(inc) <= MAX_TILT), "no orbit tilts past the limit");
ok(tilts.some(([inc]) => inc > MAX_TILT / 3) && tilts.some(([inc]) => inc < -MAX_TILT / 3), "some tilt one way, some the other");

const flat = onOrbit({ gm: GM, a: 100, e: 0, angle: 0, tilt: [0, 0] });
ok(Math.abs(flat.p[1]) < 1e-9 && Math.abs(flat.v[1]) < 1e-9, "no tilt lies in the floor");
const orbit = onOrbit({ gm: GM, a: 100, e: 0.4, angle: 1, tilt: [0.5, 2] });
ok(Math.abs(len(orbit.p) - 60) < 1e-6, "it starts nearest, at a(1 - e): " + len(orbit.p));
ok(Math.abs(orbit.p.reduce((s, v, i) => s + v * orbit.v[i], 0)) < 1e-9, "moving across the line to its captor");
const before = energy(orbit, GM);
let high = -Infinity, low = Infinity, far = 0;
for (let i = 0; i < 4000; i++) { advance(orbit, GM, 1); high = Math.max(high, orbit.p[1]); low = Math.min(low, orbit.p[1]); far = Math.max(far, len(orbit.p)); }
ok(high > 20 && low < -20, `a tilted orbit goes above and below the floor: ${low.toFixed(0)} to ${high.toFixed(0)}`);
ok(far < 150, "and stays bound: " + far.toFixed(0));
ok(Math.abs(energy(orbit, GM) / before - 1) < 0.02, "its energy holds: " + (energy(orbit, GM) / before).toFixed(4));

// the same start gives the same path, whatever size the steps arrive in
const a = onOrbit({ gm: GM, a: 80, e: 0.2, angle: 2, tilt: tiltOf("x") }), b = structuredClone(a);
advance(a, GM, 240); for (let i = 0; i < 120; i++) advance(b, GM, 2);
same("whole-frame steps in one go or in pairs land alike", a.p.map(v => v.toFixed(6)), b.p.map(v => v.toFixed(6)));
// above and below pull like any other direction
for (const [p, which] of [[[0, 80, 0], "above"], [[0, -80, 0], "below"], [[60, 50, -30], "above and aside"]]) {
  const g = pull(p, GM), toward = -g.reduce((s, v, i) => s + v * p[i], 0) / (len(g) * len(p));
  ok(toward > 0.999999 && Math.sign(g[1]) === -Math.sign(p[1]), `a body ${which} is pulled towards its captor`);
  const s = { p: p.slice(), v: [0, 0, 0] };
  advance(s, GM, 20);
  ok(Math.abs(s.p[1]) < Math.abs(p[1]), `and, let go at rest, falls towards that level (${which})`);
}
// let go somewhere: a round orbit through that place, keeping as near as it can to the way it went round before
for (let i = 0; i < 40; i++) {
  const r = k => ((i * 977 + k * 613) % 401) - 200 || 7, p = [r(1), r(2), r(3)], was = i % 5 ? [r(4), r(5), r(6)] : p.slice();   // every fifth: it went straight out
  const v = circleAt(p, GM, was), s = { p: p.slice(), v: v.slice() }, dot = (a, b) => a.reduce((t, x, k) => t + x * b[k], 0);
  const out = len(p), turn = [p[1] * v[2] - p[2] * v[1], p[2] * v[0] - p[0] * v[2], p[0] * v[1] - p[1] * v[0]];
  let far = 0;
  for (let k = 0; k < 20; k++) { advance(s, GM, 25); far = Math.max(far, Math.abs(len(s.p) - out) / out); }
  ok(Math.abs(dot(p, v)) < 1e-6 && far < 0.02 && (i % 5 === 0 || dot(turn, was) >= -1e-6), `a round orbit from ${p} (strays ${far.toFixed(4)})`);
}
// back in time: a negative time is taken in pieces too, and retraces the way
const c = onOrbit({ gm: GM, a: 80, e: 0.2, angle: 2, tilt: tiltOf("x") }), d = structuredClone(c);
advance(d, GM, 400); advance(d, GM, -400);
ok(len(d.p.map((v, i) => v - c.p[i])) < 1e-6, "forward then back ends where it began: " + len(d.p.map((v, i) => v - c.p[i])));
done();
