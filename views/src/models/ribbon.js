// Soft strips that always face the viewer: a line with a real width, drawn as two triangles a piece, so hundreds cost one drawing.
// A strip is bright in the middle and fades to its edges, as a fibre does. Scenery: never framed, clicked or counted.
//   ribbons([{ points: [[x, y, z]...], width: [at the start, at the end] }], { glow, near }) → a mesh with
//     paint(strip => a colour or null (not drawn), strip => how solid, 0 to 1)
//   every strip has the same number of points, so userData.per suits veil.js: tag(mesh, ids, mesh.userData.per). It hides a strip by its width
//   glow: light added to what is behind it · near: not drawn further from the viewer than this, faded in up to it (0: at any distance)
import { Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, Color, DoubleSide, AdditiveBlending, NormalBlending } from "three";

const VERTEX = `attribute vec3 along; attribute float side; attribute float wide; attribute vec4 tint; varying float vSide; varying vec4 vTint; varying float vDepth;
void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 across = cross((modelViewMatrix * vec4(along, 0.0)).xyz, p.xyz);
  p.xyz += normalize(across + vec3(1e-6)) * side * wide; vSide = side; vTint = tint; vDepth = -p.z; gl_Position = projectionMatrix * p; }`;
const FRAGMENT = `uniform float strength; uniform float near; varying float vSide; varying vec4 vTint; varying float vDepth;
void main() { float a = vTint.a * strength * (1.0 - vSide * vSide); if (near > 0.0) a *= 1.0 - smoothstep(near * 0.75, near, vDepth);
  if (a < 0.004) discard; gl_FragColor = vec4(vTint.rgb, a); }`;

const col = new Color();

export function ribbons(strips, { glow = false, near = 0, strength = 1 } = {}) {
  const n = strips.length ? strips[0].points.length : 2, verts = strips.length * n * 2, index = [];
  const pos = new Float32Array(verts * 3), along = new Float32Array(verts * 3), side = new Float32Array(verts), wide = new Float32Array(verts), tint = new Float32Array(verts * 4);
  strips.forEach(({ points, width: [from, to] }, s) => {
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], w = (from + (to - from) * (i / (n - 1))) / 2;
      for (let e = 0; e < 2; e++) {
        const v = (s * n + i) * 2 + e;
        pos.set(points[i], v * 3); along.set([b[0] - a[0], b[1] - a[1], b[2] - a[2]], v * 3); side[v] = e ? 1 : -1; wide[v] = w;
      }
      if (i < n - 1) { const v = (s * n + i) * 2; index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(pos, 3)); geometry.setAttribute("along", new BufferAttribute(along, 3));
  geometry.setAttribute("side", new BufferAttribute(side, 1)); geometry.setAttribute("wide", new BufferAttribute(wide, 1)); geometry.setAttribute("tint", new BufferAttribute(tint, 4)); geometry.setIndex(index);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { strength: { value: strength }, near: { value: near } },
    transparent: true, depthWrite: false, side: DoubleSide, blending: glow ? AdditiveBlending : NormalBlending,
  }));
  mesh.frustumCulled = false; mesh.userData.backdrop = true; mesh.userData.per = n * 2; mesh.userData.shrink = "wide";
  mesh.paint = (colour, solid = () => 1) => {
    strips.forEach((strip, s) => {
      const c = colour(strip, s), a = c ? solid(strip, s) : 0; if (c) col.set(c);
      for (let v = s * n * 2; v < (s + 1) * n * 2; v++) tint.set(c ? [col.r, col.g, col.b, a] : [0, 0, 0, 0], v * 4);
    });
    geometry.attributes.tint.needsUpdate = true;
  };
  return mesh;
}
