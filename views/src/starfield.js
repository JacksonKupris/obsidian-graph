// A star field as a picture layer. The host keeps where each note is, what can be picked and every action; this only draws
// what it is handed, in the black hole's light: far stars behind, links as threads, each note a light with a halo.
//   starField(el) -> { canvas, draw(frame), pixel(x, y), info(), lost(), dispose() }          throws where there is no WebGL
//   frame  { w, h, ratio, yaw, pitch, stars: [{ x, y, r, color: [r, g, b], a, kind }], links: [{ x1, y1, x2, y2, color, a }] }
//          x, y, r in the host's pixels, y down; color 0 to 1; kind 0 note, 1 not written yet (ring), 2 person (diamond), 3 map (hexagon), 4 a topic's glow (no body)
import { WebGLRenderer, Scene, OrthographicCamera, Mesh, PlaneGeometry, InstancedBufferGeometry, InstancedBufferAttribute, ShaderMaterial, AdditiveBlending, Vector2, DoubleSide } from "three";
import { SKY } from "./light.js";

const HALO = 2.6;   // how far a note's light reaches, in radii

const BACK_VS = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";
const BACK_FS = `precision highp float;
uniform vec2 size;
uniform float yaw, pitch, ratio;
${SKY}
void main() {
  vec2 p = (gl_FragCoord.xy / ratio - size * 0.5) / size.y;
  vec3 d = normalize(vec3(p, -0.9));
  float cp = cos(pitch), sp = sin(pitch), cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
  d = vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy);
  gl_FragColor = vec4(vec3(0.004, 0.006, 0.016) + stars(d) * 0.55, 1.0);
}`;

const STAR_VS = `attribute vec4 at; attribute vec4 tint; attribute float kind;
uniform vec2 size;
varying vec2 spot; varying vec4 col; varying float k;
void main() {
  spot = position.xy * ${(2 * HALO).toFixed(1)}; col = tint; k = kind;
  vec2 px = at.xy + spot * at.z;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.0, 1.0);
}`;
const STAR_FS = `precision highp float;
varying vec2 spot; varying vec4 col; varying float k;
void main() {
  vec2 q = abs(spot);
  float d = length(spot);
  if (k > 2.5) d = max(q.x * 0.866 + q.y * 0.5, q.y);        // a map: a hexagon
  else if (k > 1.5) d = q.x + q.y * 0.84;                    // a person: a diamond
  float soft = fwidth(d) + 0.02;
  float body = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, d);
  if (k > 0.5 && k < 1.5) body *= smoothstep(0.7 - soft, 0.7 + soft, d);   // not written yet: a ring
  if (k > 3.5) { float l = length(spot); gl_FragColor = vec4(col.rgb, col.a * exp(-l * l * 1.1) * (1.0 - smoothstep(1.6, 2.6, l))); return; }
  float heart = k < 0.5 ? exp(-d * d * 5.0) : 0.0;           // a written note burns white at its heart
  float halo = exp(-d * 1.7) * 0.42 * (1.0 - smoothstep(${(HALO * 0.6).toFixed(2)}, ${HALO.toFixed(1)}, length(spot)));
  if (k > 0.5 && k < 1.5) halo *= smoothstep(0.5, 1.0, d);
  vec3 c = col.rgb * (body + halo * (1.0 - body)) + vec3(heart * 0.55);
  gl_FragColor = vec4(c, col.a);
}`;

const LINK_VS = `attribute vec4 ends; attribute vec4 tint;
uniform vec2 size;
varying float v; varying vec4 col;
void main() {
  vec2 a = ends.xy, b = ends.zw, along = b - a;
  vec2 side = vec2(-along.y, along.x) / max(length(along), 0.001);
  v = position.y * 2.0; col = tint;
  vec2 px = mix(a, b, position.x + 0.5) + side * v * 1.3;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.0, 1.0);
}`;
const LINK_FS = `precision highp float;
varying float v; varying vec4 col;
void main() { gl_FragColor = vec4(col.rgb, col.a * (1.0 - smoothstep(0.2, 1.0, abs(v)))); }`;

// Instances that grow as needed and are reused, so a frame makes no garbage.
function pool(scene, attributes, material, order) {
  const base = new PlaneGeometry(1, 1);
  let room = 0, mesh = null;
  const make = n => {
    room = n;
    const g = new InstancedBufferGeometry();
    g.index = base.index; g.setAttribute("position", base.attributes.position);
    for (const [name, k] of attributes) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(35048));
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
    mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = order;
    scene.add(mesh);
  };
  make(512);
  return {
    fill(list, put) {
      if (list.length > room) make(Math.max(list.length, room * 2));
      const arrays = attributes.map(([name]) => mesh.geometry.attributes[name].array);
      list.forEach((item, i) => put(item, i, arrays));
      for (const [name] of attributes) mesh.geometry.attributes[name].needsUpdate = true;
      mesh.geometry.instanceCount = list.length;
    },
    dispose() { mesh.geometry.dispose(); base.dispose(); material.dispose(); },
  };
}

export function starField(el) {
  const renderer = new WebGLRenderer({ antialias: false, alpha: false, powerPreference: "low-power" });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  el.appendChild(canvas);
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new Vector2(1, 1);
  const material = (vertexShader, fragmentShader, extra = {}) => new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { size: { value: size } }, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, ...extra });   // both sides: flipping y to the host's canvas turns the quads over
  const sky = new ShaderMaterial({ vertexShader: BACK_VS, fragmentShader: BACK_FS, depthTest: false, depthWrite: false,
    uniforms: { size: { value: size }, yaw: { value: 0 }, pitch: { value: 0 }, ratio: { value: 1 } } });
  const back = new Mesh(new PlaneGeometry(2, 2), sky);
  back.frustumCulled = false; back.renderOrder = -1;
  scene.add(back);
  const links = pool(scene, [["ends", 4], ["tint", 4]], material(LINK_VS, LINK_FS), 1);
  const stars = pool(scene, [["at", 4], ["tint", 4], ["kind", 1]], material(STAR_VS, STAR_FS), 2);
  let w = 0, h = 0, ratio = 0, drew = { stars: 0, links: 0 };
  return {
    canvas,
    draw(f) {
      const r = f.ratio || 1;
      if (f.w !== w || f.h !== h || r !== ratio) {
        w = f.w; h = f.h; ratio = r;
        renderer.setPixelRatio(r); renderer.setSize(w, h, true);
        size.set(w, h); sky.uniforms.ratio.value = r;
      }
      sky.uniforms.yaw.value = f.yaw || 0; sky.uniforms.pitch.value = f.pitch || 0;
      links.fill(f.links, (l, i, [ends, tint]) => { ends.set([l.x1, l.y1, l.x2, l.y2], i * 4); tint.set([l.color[0], l.color[1], l.color[2], l.a], i * 4); });
      stars.fill(f.stars, (s, i, [at, tint, kind]) => { at.set([s.x, s.y, s.r, 0], i * 4); tint.set([s.color[0], s.color[1], s.color[2], s.a], i * 4); kind[i] = s.kind || 0; });
      drew = { stars: f.stars.length, links: f.links.length };
      renderer.render(scene, camera);
    },
    // the colour at a point of the last picture, read before the browser takes it away (for tests)
    pixel(x, y) {
      renderer.render(scene, camera);
      const gl = renderer.getContext(), out = new Uint8Array(4);
      gl.readPixels(Math.round(x * ratio), gl.drawingBufferHeight - 1 - Math.round(y * ratio), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return [out[0], out[1], out[2]];
    },
    info: () => ({ ...drew }),
    lost: () => renderer.getContext().isContextLost(),
    dispose() { links.dispose(); stars.dispose(); sky.dispose(); back.geometry.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); },
  };
}
