// Surfaces: the textures every view shares. Each is painted once from fixed numbers (the same on every computer, nothing
// downloaded) as a near-white sheet that darkens and lightens the material's own colour. A surface is laid in the world's
// units, from above on level faces and from the side on walls, so a long road, a small roof and a hundred scaled copies of one
// box all show it at the same size.
import { CanvasTexture, RepeatWrapping } from "three";

const SIZE = 256;
// a fixed stream of numbers in [0, 1) for a name
function stream(name) {
  let s = 2166136261;
  for (let i = 0; i < name.length; i++) s = Math.imul(s ^ name.charCodeAt(i), 16777619);
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const grey = (v, a = 1) => { const n = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgba(${n},${n},${n},${a})`; };
// draws at (x, y) and again across each edge, so the sheet tiles without a seam
const wrapped = (x, y, reach, draw) => { for (const dx of [0, SIZE, -SIZE]) for (const dy of [0, SIZE, -SIZE]) if (x + dx > -reach && x + dx < SIZE + reach && y + dy > -reach && y + dy < SIZE + reach) draw(x + dx, y + dy); };
function blots(g, rnd, count, [small, large], [dark, pale], alpha) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * SIZE, y = rnd() * SIZE, r = small + rnd() * (large - small), v = dark + rnd() * (pale - dark);
    wrapped(x, y, r, (px, py) => { const fade = g.createRadialGradient(px, py, 0, px, py, r); fade.addColorStop(0, grey(v, alpha)); fade.addColorStop(1, grey(v, 0)); g.fillStyle = fade; g.fillRect(px - r, py - r, r * 2, r * 2); });
  }
}
function grain(g, rnd, count, size, [dark, pale], alpha = 1) {
  for (let i = 0; i < count; i++) { g.fillStyle = grey(dark + rnd() * (pale - dark), alpha); g.fillRect(rnd() * SIZE, rnd() * SIZE, size, size); }
}
function slabs(g, rnd, across, joint, [dark, pale], offset = 0) {
  const s = SIZE / across;
  for (let y = 0; y < across; y++) for (let x = 0; x < across; x++) {
    const px = (x + (y % 2) * offset) * s, v = dark + rnd() * (pale - dark);
    wrapped(px % SIZE, y * s, s, (ax, ay) => { g.fillStyle = grey(joint); g.fillRect(ax, ay, s, s); g.fillStyle = grey(v); g.fillRect(ax + 1.5, ay + 1.5, s - 3, s - 3); g.fillStyle = grey(1, 0.35); g.fillRect(ax + 1.5, ay + 1.5, s - 3, 1.5); });
  }
}

//   units: how many of the world's units one sheet covers
export const SURFACES = {
  asphalt: { units: 3, paint(g, r) { g.fillStyle = grey(0.86); g.fillRect(0, 0, SIZE, SIZE); blots(g, r, 70, [12, 50], [0.7, 1], 0.5); grain(g, r, 5200, 2, [0.55, 1], 0.8); } },
  paving: { units: 3.2, paint(g, r) { slabs(g, r, 4, 0.55, [0.8, 0.99], 0.5); grain(g, r, 1800, 2, [0.65, 1], 0.45); blots(g, r, 24, [10, 40], [0.6, 1], 0.25); } },
  grass: { units: 14, paint(g, r) { g.fillStyle = grey(0.84); g.fillRect(0, 0, SIZE, SIZE); blots(g, r, 140, [8, 44], [0.62, 1], 0.6); for (let i = 0; i < 2600; i++) { g.fillStyle = grey(0.55 + r() * 0.45, 0.75); g.fillRect(r() * SIZE, r() * SIZE, 1.5, 3 + r() * 4); } } },
  gravel: { units: 2, paint(g, r) { g.fillStyle = grey(0.82); g.fillRect(0, 0, SIZE, SIZE); for (let i = 0; i < 1500; i++) { const x = r() * SIZE, y = r() * SIZE, s = 2 + r() * 6; wrapped(x, y, s, (px, py) => { g.fillStyle = grey(0.5 + r() * 0.5); g.beginPath(); g.arc(px, py, s / 2, 0, Math.PI * 2); g.fill(); }); } } },
  cobble: { units: 2.6, paint(g, r) { g.fillStyle = grey(0.5); g.fillRect(0, 0, SIZE, SIZE); const n = 8, s = SIZE / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 0.72 + r() * 0.28, j = r() * 4 - 2; wrapped(((x + (y % 2) * 0.5) * s + s / 2) % SIZE, y * s + s / 2 + j, s, (px, py) => { g.fillStyle = grey(v); g.beginPath(); g.ellipse(px, py, s * 0.44, s * 0.4, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = grey(1, 0.35); g.beginPath(); g.ellipse(px - 3, py - 4, s * 0.2, s * 0.14, 0, 0, Math.PI * 2); g.fill(); }); } } },
  plaster: { units: 2.4, paint(g, r) { g.fillStyle = grey(0.9); g.fillRect(0, 0, SIZE, SIZE); blots(g, r, 60, [14, 60], [0.76, 1], 0.45); grain(g, r, 2600, 2, [0.72, 1], 0.5); for (let y = 0; y < SIZE; y += 32) { g.fillStyle = grey(0.62, 0.5); g.fillRect(0, y, SIZE, 1.5); } } },
  water: { units: 12, paint(g, r) { g.fillStyle = grey(0.78); g.fillRect(0, 0, SIZE, SIZE); for (let i = 0; i < 420; i++) { const x = r() * SIZE, y = r() * SIZE, w = 8 + r() * 38, v = r() < 0.5 ? 1 : 0.55; wrapped(x, y, w, (px, py) => { g.strokeStyle = grey(v, 0.4); g.lineWidth = 1.5; g.beginPath(); g.ellipse(px, py, w / 2, 2.5, 0, 0, Math.PI); g.stroke(); }); } } },
  // plates of a ship's hull: seams, a bolt at each corner, a few plates a shade apart
  hull: { units: 1.6, paint(g, r) { slabs(g, r, 4, 0.5, [0.8, 1], 0.5); const s = SIZE / 4; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (const [dx, dy] of [[7, 7], [s - 9, 7], [7, s - 9], [s - 9, s - 9]]) { g.fillStyle = grey(0.55); g.fillRect(((x + (y % 2) * 0.5) * s + dx) % SIZE, y * s + dy, 2.5, 2.5); } grain(g, r, 1200, 2, [0.7, 1], 0.35); } },
  // solar cells: dark squares between pale lines
  cells: { units: 0.8, paint(g, r) { g.fillStyle = grey(1); g.fillRect(0, 0, SIZE, SIZE); const n = 2, s = SIZE / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = grey(0.4 + r() * 0.12); g.fillRect(x * s + 5, y * s + 5, s - 10, s - 10); g.fillStyle = grey(0.62); for (let k = 1; k < 4; k++) g.fillRect(x * s + 5, y * s + (k * s) / 4, s - 10, 1.5); } } },
};

const sheets = new Map();   // each kind is painted once; every material gets its own texture of it
function sheetOf(kind) {
  if (!sheets.has(kind)) {
    const c = document.createElement("canvas"); c.width = c.height = SIZE;
    SURFACES[kind].paint(c.getContext("2d"), stream(kind));
    sheets.set(kind, c);
  }
  return sheets.get(kind);
}

// Lays a surface on a lit material and returns the material. `units` sizes it, `strength` (0 to 1) fades it. The texture is
// freed with the material. `own`: laid in the thing's own space, for one that turns (in the world's, the sheet would slide over it).
export function surface(material, kind, { units = SURFACES[kind].units, strength = 1, own = false } = {}) {
  const map = new CanvasTexture(sheetOf(kind));
  map.wrapS = map.wrapT = RepeatWrapping; map.anisotropy = 8;
  material.userData.surface = map;
  material.addEventListener("dispose", () => map.dispose());
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { surfaceMap: { value: map }, surfaceUnits: { value: units }, surfaceStrength: { value: strength } });
    shader.vertexShader = "varying vec3 vSurfaceAt;\nvarying vec3 vSurfaceUp;\n" + shader.vertexShader.replace("#include <fog_vertex>", `#include <fog_vertex>
      vec4 surfaceAt = vec4(transformed, 1.0);
      vec3 surfaceUp = vec3(normal);   // not objectNormal: unlit materials never declare it
      #ifdef USE_INSTANCING
        surfaceAt = instanceMatrix * surfaceAt;
        surfaceUp = mat3(instanceMatrix) * surfaceUp;
      #endif
      vSurfaceAt = ${own ? "surfaceAt.xyz" : "(modelMatrix * surfaceAt).xyz"};
      vSurfaceUp = ${own ? "surfaceUp" : "mat3(modelMatrix) * surfaceUp"};`);
    // 0.88 is a sheet's middle brightness, so a surface neither darkens nor lightens its colour on the whole
    shader.fragmentShader = "uniform sampler2D surfaceMap;\nuniform float surfaceUnits;\nuniform float surfaceStrength;\nvarying vec3 vSurfaceAt;\nvarying vec3 vSurfaceUp;\n" + shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      vec3 surfaceFace = abs(normalize(vSurfaceUp));
      vec2 surfaceUv = surfaceFace.y > 0.5 ? vSurfaceAt.xz : (surfaceFace.x > surfaceFace.z ? vSurfaceAt.zy : vSurfaceAt.xy);
      diffuseColor.rgb *= mix(1.0, texture2D(surfaceMap, surfaceUv / surfaceUnits).r / 0.88, surfaceStrength);`);
  };
  material.customProgramCacheKey = () => (own ? "surface-own" : "surface");
  material.needsUpdate = true;
  return material;
}
