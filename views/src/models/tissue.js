// An organ drawn as glowing tissue: a very fine field of points over its surface, lit from the rim and dark in its folds.
// Every point belongs to the note nearest to it, so a note that fires lights its own patch. Scenery: never framed or clicked.
//   tissue(grids, cells, { scale, count }) → a Points object, with
//     .paint((i) => [colour, level 0..1])  each cell's patch: its colour, and how lit it is now
//     .cut({ side: [x, y, z], at })  drops what lies beyond that plane, as a slice through it; null: whole
//     .open({ at: [x, y, z], r })    thins what is between the viewer and that place; null: closed
//     .owner                         the cell of each point
//   grids as models/shell.js took them: [{ p, f, index } or { p, f, lat, lon }], y downward.
import { Points, BufferGeometry, BufferAttribute, ShaderMaterial, DataTexture, Vector2, Vector4, AdditiveBlending } from "three";
import { sheet, owners } from "./tissue-field.js";

const WIDE = 1024;   // cells a row of the colour table
const VERTEX = `attribute float fold; attribute float cell; uniform sampler2D cells; uniform float reach; uniform vec4 cut; uniform vec4 opening; varying vec3 vColour; varying float vAlpha;
void main() {
  if (dot(cut.xyz, position) > cut.w) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  int i = int(max(cell, 0.0)); vec4 own = cell < 0.0 ? vec4(0.3, 0.36, 0.5, 0.0) : texelFetch(cells, ivec2(i % ${WIDE}, i / ${WIDE}), 0);
  vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p;
  float groove = 1.0 - smoothstep(0.12, 0.42, fold), level = own.a;
  float rim = pow(max(1.0 - abs(dot(normalize(normalMatrix * normalize(position)), normalize(-p.xyz))), 0.0), 2.0);
  vec3 tint = mix(vec3(0.25, 0.42, 0.85), own.rgb, 0.62);
  vColour = tint * (mix(0.85, 0.25, groove) + rim * 0.9 + level * 0.65) + vec3(level * level * 0.04);
  vAlpha = 0.34 + level * 0.16;
  if (opening.w > 0.0) { vec3 C = (viewMatrix * vec4(opening.xyz, 1.0)).xyz, D = normalize(C); float t = dot(p.xyz, D);
    if (t < length(C)) vAlpha *= mix(0.15, 1.0, smoothstep(opening.w * 0.7, opening.w * 1.15, length(p.xyz - D * t))); }
  gl_PointSize = clamp(reach * (0.2 + level * 0.1) / -p.z, 1.0, 22.0);
}`;
const FRAGMENT = `varying vec3 vColour; varying float vAlpha;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vColour, vAlpha * (1.0 - d * d)); }`;

export function tissue(grids, cells, { scale = 1, count = 120000 } = {}) {
  const field = sheet(grids, count), pos = field.p;
  for (let i = 0; i < pos.length; i++) pos[i] *= scale;
  const owner = owners(pos, cells), geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(pos, 3)); geometry.setAttribute("fold", new BufferAttribute(field.f, 1)); geometry.setAttribute("cell", new BufferAttribute(Float32Array.from(owner), 1));
  const rows = Math.max(1, Math.ceil(cells.length / WIDE)), table = new Uint8Array(WIDE * rows * 4), map = new DataTexture(table, WIDE, rows);
  const cut = new Vector4(0, 0, 0, 1), opening = new Vector4(0, 0, 0, 0), size = new Vector2();
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { cells: { value: map }, reach: { value: 500 }, cut: { value: cut }, opening: { value: opening } }, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const points = new Points(geometry, material);
  points.userData.backdrop = true; points.frustumCulled = false; points.owner = owner;
  // a point covers the same patch of the brain on any screen
  points.onBeforeRender = (renderer, scene, camera) => { material.uniforms.reach.value = renderer.getDrawingBufferSize(size).y / (2 * Math.tan((camera.fov * Math.PI) / 360)); };
  points.paint = of => {
    for (let i = 0; i < cells.length; i++) { const [c, level] = of(i); table.set([c.r * 255, c.g * 255, c.b * 255, level * 255], i * 4); }
    map.needsUpdate = true;
  };
  points.patch = i => Array.from(table.subarray(i * 4, i * 4 + 3));   // the colour a cell's patch has now
  points.cut = plane => { if (plane) cut.set(...plane.side, plane.at); else cut.set(0, 0, 0, 1); };
  points.open = place => { if (place) opening.set(...place.at, place.r); else opening.set(0, 0, 0, 0); };
  points.paint(() => [{ r: 0.3, g: 0.36, b: 0.5 }, 0]);
  return points;
}
