// The ground a food web grows from: an island of soil with roots under it, and the plants that stand on it.
import { LatheGeometry, SphereGeometry, ConeGeometry, IcosahedronGeometry, Vector2, Color, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const merged = parts => { const out = mergeGeometries(parts.map(g => g.toNonIndexed())); parts.forEach(g => g.dispose()); return out; };

// An island of soil, its top at y = 0: grass on top, then darker the deeper, its edge and underside uneven.
export function island(radius, depth, { grass = "#3f5b34", soil = "#5a4330", deep = "#2b211a" } = {}) {
  const geo = new LatheGeometry([[0, 0], [0.5, 0], [0.86, 0], [0.97, -0.05], [1, -0.16], [0.95, -0.4], [0.8, -0.68], [0.5, -0.9], [0, -1]].map(([r, y]) => new Vector2(r * radius, y * depth)).reverse(), 72);
  const p = geo.getAttribute("position"), col = [], a = new Color(grass), b = new Color(soil), c = new Color(deep), k = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), turn = Math.atan2(z, x), down = -y / depth;
    const wave = Math.sin(turn * 5 + down * 7) * 0.5 + Math.sin(turn * 11 - down * 9) * 0.3 + Math.sin(turn * 23) * 0.2;   // whole turns, so the seam closes
    if (down > 0.02) { const s = 1 + 0.05 * wave; p.setXYZ(i, x * s, y * (1 + 0.08 * wave), z * s); }
    if (down < 0.03) k.copy(a); else k.copy(b).lerp(c, Math.min(1, down * 1.2));
    col.push(k.r, k.g, k.b);
  }
  geo.setAttribute("color", new Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
// a leaf from the origin, `long` along its own way: turned by `a` about the stem and leaned `lean` from upright
const leaf = (a, lean, long, wide) => new SphereGeometry(1, 6, 5).scale(wide, long / 2, wide * 0.32).translate(0, long / 2, 0).rotateX(lean).rotateY(a);
const ring = (n, lean, long, wide, off = 0) => Array.from({ length: n }, (_, i) => leaf((i / n) * Math.PI * 2 + off, lean, long, wide));
// a plant about one unit in radius round the origin: an open rosette of leaves
export const plant = () => merged([...ring(7, 1.15, 1.15, 0.34), ...ring(5, 0.55, 1.05, 0.3, 0.4), new SphereGeometry(0.34, 8, 6).translate(0, 0.2, 0)]);
// the same plant gone dry: its leaves hang down the stem, thin
export const dry = () => merged([...ring(6, 2.55, 1.2, 0.2), ...ring(3, 1.9, 1.05, 0.16, 0.5), new SphereGeometry(0.36, 8, 6)]);
// a bird about one unit in radius: a body, a head, two raised wings and a tail
export const bird = () => merged([new SphereGeometry(0.62, 12, 10).scale(0.8, 0.8, 1.25), new SphereGeometry(0.34, 10, 8).translate(0, 0.38, 0.72),
  ...[1, -1].map(side => new SphereGeometry(1, 10, 6).scale(0.82, 0.09, 0.4).translate(0.72 * side, 0, 0).rotateZ(0.42 * side).translate(0.18 * side, 0.14, 0)),
  new ConeGeometry(0.3, 0.8, 6).scale(1, 1, 0.3).rotateX(Math.PI / 2).translate(0, 0.05, -0.95)]);
// a root, one unit long down from the origin, thin at its end
export const root = () => new ConeGeometry(1, 1, 7, 1).rotateX(Math.PI).translate(0, -0.5, 0);
export const stone = () => new IcosahedronGeometry(1, 0);
