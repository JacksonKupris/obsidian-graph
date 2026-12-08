// Gravity in three dimensions for the Cosmos: Newtonian pull towards a captor, softened so nothing blows up at its centre.
// y is height. A state is { p: [x, y, z], v: [x, y, z] }, relative to the captor; GM is the captor's strength.
import { hash } from "./notes.js";

export const SOFT2 = 36;          // softening, 6 units
export const MAX_TILT = 0.6;      // the steepest an orbit leans from the floor, in radians
const STEP = 1;                   // frames: a longer step is taken in pieces

export function pull(p, gm) {
  const k = -gm * Math.pow(p[0] * p[0] + p[1] * p[1] + p[2] * p[2] + SOFT2, -1.5);
  return p.map(v => (v ? v * k : 0));
}

// An orbit's tilt, [inclination, the bearing its tilted axis points], from what the body is: the same on every computer.
export function tiltOf(key) {
  const h = hash(String(key)), g = hash("tilt " + key);
  return [((h % 2001) / 1000 - 1) * MAX_TILT, ((g % 6283) / 1000)];
}

// lean a vector in the floor by the tilt: turn it about the floor line at the given bearing
function lean([x, z], [inc, node]) {
  const c = Math.cos(node), s = Math.sin(node), along = x * c + z * s, across = -x * s + z * c;
  const flat = across * Math.cos(inc);
  return [along * c - flat * s, across * Math.sin(inc), along * s + flat * c];
}

// Starting nearest its captor on an ellipse of semi-major axis a and eccentricity e, at the angle given; dir -1 runs backwards.
export function onOrbit({ gm, a, e = 0, angle = 0, tilt = [0, 0], dir = 1 }) {
  const r = a * (1 - e), v = Math.sqrt((gm * (1 + e)) / r) * dir;
  return { p: lean([Math.cos(angle) * r, Math.sin(angle) * r], tilt), v: lean([-Math.sin(angle) * v, Math.cos(angle) * v], tilt) };
}

// kick, drift, kick (leapfrog): symplectic, so an orbit's energy stays bounded however long it runs
export function advance(s, gm, dt, step = STEP) {
  const n = Math.max(1, Math.ceil(Math.abs(dt) / step)), h = dt / n;   // a negative time runs it backwards
  for (let i = 0; i < n; i++) {
    let a = pull(s.p, gm);
    for (let k = 0; k < 3; k++) { s.v[k] += (a[k] * h) / 2; s.p[k] += s.v[k] * h; }
    a = pull(s.p, gm);
    for (let k = 0; k < 3; k++) s.v[k] += (a[k] * h) / 2;
  }
  return s;
}

// per unit mass, in the softened potential pull() is the slope of
// the velocity of a round orbit through p, turning as near as p allows to the way `was` points (the axis it turned about)
export function circleAt(p, gm, was) {
  const square = p[0] ** 2 + p[1] ** 2 + p[2] ** 2, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const across = v => { const k = (v[0] * p[0] + v[1] * p[1] + v[2] * p[2]) / square; return v.map((x, i) => x - k * p[i]); };
  const axis = [was, [0, 1, 0], [1, 0, 0]].map(across).find(v => Math.hypot(...v) > 1e-6);
  const way = cross(axis, p), speed = Math.sqrt((gm * square) / Math.pow(square + SOFT2, 1.5)), k = speed / Math.hypot(...way);
  return way.map(v => v * k);
}
export const energy = (s, gm) => (s.v[0] ** 2 + s.v[1] ** 2 + s.v[2] ** 2) / 2 - gm / Math.sqrt(s.p[0] ** 2 + s.p[1] ** 2 + s.p[2] ** 2 + SOFT2);
