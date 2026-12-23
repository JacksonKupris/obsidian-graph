// A see-through organ: a surface you look through to what is inside. It shows most where it turns away from you (the rim) and
// darkens in its folds, so the shape reads without hiding anything behind it. Scenery: never framed, clicked or counted.
//   shell(grids, { scale, colour(part) }) → [back mesh, front mesh], with
//     .cut({ side: [x, y, z], at }) takes off what lies beyond that plane and lights its edge, as a slice through it; null: whole
//     .open({ at: [x, y, z], r }) thins the skin between the viewer and that place, from wherever it is looked at; null: closed
//   grids: [{ lat, lon, p: xyz..., f: fold 0..1 per point, l: part per point }], y downward as the host's maps are; a measured
//   mesh gives index (three points a triangle) in place of lat and lon
import { Mesh, BufferGeometry, BufferAttribute, ShaderMaterial, Color, Vector4, FrontSide, BackSide } from "three";

const VERTEX = `attribute float fold; attribute vec3 tint; varying vec3 vNormal; varying vec3 vView; varying float vFold; varying vec3 vTint; varying vec3 vAt;
void main() { vAt = position; vec4 p = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = -p.xyz; vFold = fold; vTint = tint; gl_Position = projectionMatrix * p; }`;
// The same light on the folds as the plugin's own brain (graph/view/12-gl.js): grooves (low fold) are dark lines, the ridges
// between them are lit from one side, and the rim glows.
const FRAGMENT = `uniform float strength; uniform vec4 cut; uniform vec4 opening; varying vec3 vAt; varying vec3 vNormal; varying vec3 vView; varying float vFold; varying vec3 vTint;
void main() { float inside = cut.w - dot(cut.xyz, vAt), step1 = fwidth(inside); if (inside < 0.0) discard;
  vec3 N = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float fres = pow(1.0 - abs(dot(N, normalize(vView))), 2.1), relief = 0.45 + 0.55 * max(dot(N, normalize(vec3(-0.45, 0.65, 0.6))), 0.0);
  float groove = 1.0 - smoothstep(0.12, 0.42, vFold);
  vec3 c = mix(vTint * (0.45 + 1.15 * relief), vTint * 0.05, groove);
  float a = (0.022 + fres * 0.3 + relief * relief * 0.09 + groove * 0.3) * strength;
  if (opening.w > 0.0) { vec3 C = (viewMatrix * vec4(opening.xyz, 1.0)).xyz, D = normalize(C), P = -vView; float t = dot(P, D);
    if (t < length(C)) a *= mix(0.12, 1.0, smoothstep(opening.w * 0.7, opening.w * 1.15, length(P - D * t))); }
  float edge = dot(cut.xyz, cut.xyz) > 0.0 ? 1.0 - smoothstep(0.8, 2.6, inside / max(step1, 1e-5)) : 0.0;
  gl_FragColor = vec4(mix(c, vTint * 1.1 + 0.12, edge), mix(a, 0.85, edge)); }`;

export function shell(grids, { scale = 1, colour }) {
  let points = 0; for (const g of grids) points += g.p.length / 3;
  const pos = new Float32Array(points * 3), fold = new Float32Array(points), tint = new Float32Array(points * 3), index = [], c = new Color();
  let v = 0;
  for (const g of grids) {
    const count = g.p.length / 3, wide = g.lon + 1;
    for (let i = 0; i < count; i++) {
      pos.set([g.p[i * 3] * scale, -g.p[i * 3 + 1] * scale, g.p[i * 3 + 2] * scale], (v + i) * 3);
      fold[v + i] = g.f[i]; c.set(colour(g.l[i])); tint.set([c.r, c.g, c.b], (v + i) * 3);
    }
    if (g.index) for (const i of g.index) index.push(v + i);
    else for (let a = 0; a < g.lat; a++) for (let b = 0; b < g.lon; b++) { const i = v + a * wide + b; index.push(i, i + 1, i + wide, i + 1, i + wide + 1, i + wide); }
    v += count;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(pos, 3)); geometry.setAttribute("fold", new BufferAttribute(fold, 1)); geometry.setAttribute("tint", new BufferAttribute(tint, 3));
  geometry.setIndex(index); geometry.computeVertexNormals();
  // the far wall first, then the near one, so both are seen through
  const cut = { value: new Vector4(0, 0, 0, 1) }, opening = { value: new Vector4(0, 0, 0, 0) };   // both walls read the same two
  const walls = [BackSide, FrontSide].map((side, i) => {
    const mesh = new Mesh(geometry, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { strength: { value: i ? 1 : 0.4 }, cut, opening }, transparent: true, depthWrite: false, side }));
    mesh.renderOrder = i + 1; mesh.userData.backdrop = true;
    return mesh;
  });
  walls.cut = plane => { if (plane) cut.value.set(...plane.side, plane.at); else cut.value.set(0, 0, 0, 1); };
  walls.open = place => { if (place) opening.value.set(...place.at, place.r); else opening.value.set(0, 0, 0, 0); };
  return walls;
}
