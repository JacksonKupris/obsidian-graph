// The parts of a steel frame over a river: an I-section beam, its bolted end plate, a stone pier, an iron weight and the valley.
import { Shape, ExtrudeGeometry, CylinderGeometry, TorusGeometry, SphereGeometry, PlaneGeometry, BoxGeometry, Float32BufferAttribute, Vector3, Color } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0), way = new Vector3(), flat = new Vector3(), deep = new Vector3(), size = new Vector3();
const merged = parts => { const out = mergeGeometries(parts.map(g => g.toNonIndexed())); parts.forEach(g => g.dispose()); return out; };

// m becomes the matrix that lays a part made along y from p to t, `r` thick, its web upright as a real beam's is
export function laid(m, p, t, r, long = null) {
  way.set(t[0] - p[0], t[1] - p[1], t[2] - p[2]); const len = way.length() || 1e-6; way.multiplyScalar(1 / len);
  flat.crossVectors(way, UP); if (flat.lengthSq() < 1e-8) flat.copy(SIDE); flat.normalize(); deep.crossVectors(flat, way);
  m.makeBasis(flat, way, deep).scale(size.set(r, long ?? len, r));
  return long == null ? m.setPosition((p[0] + t[0]) / 2, (p[1] + t[1]) / 2, (p[2] + t[2]) / 2) : m.setPosition(p[0], p[1], p[2]);
}
// an I-section beam, one unit long along y and about one unit across
export function beam() {
  const w = 0.9, d = 1.15, f = 0.3, s = 0.17, shape = new Shape();
  [[-w, -d], [w, -d], [w, f - d], [s, f - d], [s, d - f], [w, d - f], [w, d], [-w, d], [-w, d - f], [-s, d - f], [-s, f - d], [-w, f - d]].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateX(-Math.PI / 2);
}
// the plate that bolts a beam's end to its joint: it starts at the origin and reaches along y
export const endPlate = () => merged([new CylinderGeometry(1.75, 1.75, 0.5, 10).translate(0, 0.25, 0),
  ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => new CylinderGeometry(0.26, 0.26, 0.45, 6).translate(x * 1.12, 0.7, z * 0.75 + z * 0.35))]);
// a stone pier, one unit tall from y = 0, with a cap and a footing that parts the water
export const pier = () => merged([new CylinderGeometry(0.72, 1, 0.8, 8).translate(0, 0.46, 0), new CylinderGeometry(1.12, 0.95, 0.12, 8).translate(0, 0.94, 0), new CylinderGeometry(1.3, 1.5, 0.12, 8).translate(0, 0.06, 0)]);
// an iron weight of radius 1 with its eye, hanging from the origin
export const weight = () => merged([new CylinderGeometry(0.72, 1, 1.5, 18).translate(0, -1.35, 0), new CylinderGeometry(0.4, 0.72, 0.24, 18).translate(0, -0.48, 0), new TorusGeometry(0.24, 0.08, 6, 14).translate(0, -0.2, 0)]);
export const ball = () => new SphereGeometry(1, 22, 16);
// what sits on top of a pier and carries the joint
export const saddle = () => merged([new BoxGeometry(1.5, 0.3, 1.5).translate(0, 0.15, 0), new CylinderGeometry(0.42, 0.62, 0.8, 12).translate(0, 0.7, 0)]);

// A river valley: the ground as one sheet, low along a line that runs away from the viewer (bearing `yaw`) and rising on both sides.
// half: how far the water reaches from the middle; bed, water: their heights
export function valley({ yaw, half, reach, bed, water, sand = "#4a4438", grass = "#26361f", far = "#1b2620" }) {
  const n = 96, geo = new PlaneGeometry(reach * 2, reach * 2, n, n).rotateX(-Math.PI / 2), p = geo.getAttribute("position"), col = [], a = new Color(sand), b = new Color(grass), e = new Color(far), c = new Color();
  const s = Math.sin(yaw), k = Math.cos(yaw), step = u => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), on = x * s + z * k, off = Math.abs(x * k - z * s + 0.12 * half * Math.sin(on / (half * 0.9))) / half;
    const rough = Math.sin(x * 0.21 + 1.3 * Math.sin(z * 0.13)) + Math.sin(z * 0.27 + 1.7 * Math.sin(x * 0.11)), rise = step((off - 0.92) / 0.5), hill = step((off - 1.2) / 2.6);
    p.setY(i, bed + rise * (water - bed + 1.4) + hill * half * 0.55 + rough * (0.12 + 0.5 * hill));
    c.copy(a).lerp(b, step((off - 1.12) / 0.3)).lerp(e, hill); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
