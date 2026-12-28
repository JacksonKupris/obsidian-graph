// The floor of the Food web's sea: a mound of sediment, uneven at its edge, and the stones on it.
import { LatheGeometry, IcosahedronGeometry, Vector2, Color, Float32BufferAttribute } from "three";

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
export const stone = () => new IcosahedronGeometry(1, 0);
