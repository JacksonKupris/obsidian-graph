// Parts of a works hall, for any view that builds one (the Reactor): a round wall with a wedge cut out that shows how thick it
// is, a pipe with flanges, a guard rail, and a person to give the size of the rest.
import { Mesh, Group, LatheGeometry, ShapeGeometry, Shape, TubeGeometry, CatmullRomCurve3, CylinderGeometry, CapsuleGeometry, SphereGeometry, Vector2, Vector3, Quaternion, DoubleSide } from "three";
import { copies } from "./parts.js";

const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);
export const round = (a, r, y) => [r * Math.sin(a), y, r * Math.cos(a)];   // bearing a, the way three.js turns its cylinders

// A turned body with a wedge left out: profile [[radius, y], ...] is the closed outline of its wall. The wedge is `cut` wide and
// faces bearing `facing`. `skin` covers the wall, `section` the two faces where it is cut through.
export function cutaway(profile, { facing, cut, skin, section, sides = 72 }) {
  const body = new Group(), points = [...profile, profile[0]].map(p => new Vector2(p[0], p[1]));
  skin.side = section.side = DoubleSide;
  body.add(new Mesh(new LatheGeometry(points, sides, facing + cut / 2, Math.PI * 2 - cut), skin));
  const face = new ShapeGeometry(new Shape(profile.map(p => new Vector2(p[0], p[1]))));
  body.add(copies(face, section, [facing + cut / 2, facing - cut / 2], (a, i, m) => { m.makeRotationY(a - Math.PI / 2); }));
  return body;
}

// A pipe along points, with a flange at each end and every `every` units: { object, at(u) } where at(u) is the point u (0 to 1) along it
export function pipe(points, r, { skin, metal, every = 3.4 }) {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)), false, "centripetal"), object = new Group(), long = curve.getLength(), n = Math.max(1, Math.round(long / every));
  object.add(new Mesh(new TubeGeometry(curve, Math.max(12, Math.round(long * 3)), r, 14), skin));
  const q = new Quaternion(), v = new Vector3(), way = new Vector3();
  object.add(copies(new CylinderGeometry(r * 1.38, r * 1.38, r * 0.5, 18), metal, Array.from({ length: n + 1 }, (_, i) => i / n), (u, i, m) => {
    curve.getPointAt(u, v); curve.getTangentAt(u, way); m.compose(v, q.setFromUnitVectors(UP, way), ONE);
  }));
  return { object, at: u => curve.getPointAt(u, v).toArray() };
}

// A person standing at [x, y, z] (their feet), `tall` units high, in a work vest and a helmet
export function figure(at, tall, { vest = "#f59e0b", trousers = "#26324a", skin = "#c99a78", helmet = "#f8fafc", material }) {
  const o = new Group(), add = (geo, c, y, x = 0) => { const m = new Mesh(geo, material(c)); m.position.set(x, y, 0); o.add(m); };
  for (const x of [-0.07, 0.07]) add(new CylinderGeometry(0.058, 0.05, 0.48, 10), trousers, 0.24, x);
  add(new CapsuleGeometry(0.125, 0.22, 4, 12), vest, 0.63);
  for (const x of [-0.17, 0.17]) add(new CapsuleGeometry(0.038, 0.28, 3, 8), vest, 0.62, x);
  add(new SphereGeometry(0.075, 14, 10), skin, 0.89);
  add(new SphereGeometry(0.092, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmet, 0.905);
  o.scale.setScalar(tall); o.position.set(...at);
  return o;
}
