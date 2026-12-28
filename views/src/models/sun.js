// The sun the Heat clock's flares rise from, its corona, and the shape of one flare. Looked at as in an ultraviolet
// photograph: boiling cells across the face, a bright limb, and a quieter middle where the dial's name is written.
import { Mesh, SphereGeometry, RingGeometry, ShaderMaterial, AdditiveBlending, DoubleSide } from "three";

const END = "#include <tonemapping_fragment>\n#include <colorspace_fragment>";
// value noise in three dimensions, so the surface has no seam and no pole
const NOISE = `float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float boil(vec3 p) { float v = 0.0, a = 0.55; for (int k = 0; k < 4; k++) { v += a * n3(p); p = p * 2.13 + 7.1; a *= 0.5; } return v; }`;

const FACE_AT = "varying vec3 at, normalAt, eyeAt; void main() { at = position; vec4 w = modelViewMatrix * vec4(position, 1.0); normalAt = normalize(normalMatrix * normal); eyeAt = -w.xyz; gl_Position = projectionMatrix * w; }";
const FACE = `varying vec3 at, normalAt, eyeAt; uniform float time, radius; ${NOISE}
  void main() {
    vec3 p = at / radius;
    float cells = boil(p * 6.0 + vec3(0.0, time * 0.11, 0.0) + boil(p * 3.0 - time * 0.05) * 1.6);
    float spots = smoothstep(0.62, 0.78, boil(p * 2.2 + 19.0 + time * 0.012));
    float rim = 1.0 - abs(dot(normalize(normalAt), normalize(eyeAt)));
    vec3 col = mix(vec3(0.20, 0.022, 0.002), vec3(0.95, 0.30, 0.02), smoothstep(0.28, 0.72, cells));
    col += vec3(0.9, 0.55, 0.12) * smoothstep(0.62, 0.86, cells);
    col *= (1.0 - 0.65 * spots) * (0.42 + 0.58 * smoothstep(0.05, 0.75, rim));
    col += vec3(1.0, 0.45, 0.08) * pow(max(rim, 0.0), 3.0);
    gl_FragColor = vec4(col, 1.0);
    ${END}
  }`;

const HALO_AT = "varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const HALO = `varying vec3 at; uniform float time, radius, reach; ${NOISE}
  void main() {
    float d = length(at.xz), f = clamp((d - radius) / (reach - radius), 0.0, 1.0);
    vec2 dir = at.xz / max(d, 0.001);
    float rays = boil(vec3(dir * 5.0, f * 2.0 - time * 0.18));
    float fade = pow(max(1.0 - f, 0.0), 3.2) * (0.2 + 0.8 * rays * rays);
    gl_FragColor = vec4(vec3(1.0, 0.38, 0.05) * fade, fade);
    ${END}
  }`;

export const sunTime = { value: 0 };

// A sun of this radius with a corona out to `reach`. Both are scenery: never picked.
export function makeSun(radius, reach) {
  const face = new Mesh(new SphereGeometry(radius, 72, 48), new ShaderMaterial({ vertexShader: FACE_AT, fragmentShader: FACE, uniforms: { time: sunTime, radius: { value: radius } } }));
  const halo = new Mesh(new RingGeometry(radius * 0.98, reach, 96, 1).rotateX(-Math.PI / 2),
    new ShaderMaterial({ vertexShader: HALO_AT, fragmentShader: HALO, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { time: sunTime, radius: { value: radius }, reach: { value: reach } } }));
  face.userData.backdrop = halo.userData.backdrop = true;
  return { face, halo };
}

// One magnetic loop: it leaves the sun's limb at one foot, reaches `c.r1` over the slot's middle (and, tilted, `c.h` above
// the plane) and comes back down at the other. u runs 0 to 1 from foot to foot; grow and lean set a strand apart.
export function loopPoint(c, u, grow = 0, lean = 0) {
  const lift = Math.sin(Math.PI * u), mid = (c.a0 + c.a1) / 2, a = mid - c.half * Math.cos(Math.PI * u) * (1 + 0.22 * lift) + lean * lift;
  const r = c.r0 + (c.r1 + grow - c.r0) * Math.pow(Math.max(0, lift), 0.6);
  return [Math.cos(a) * r, c.h * lift, Math.sin(a) * r];
}
const STEPS = 28, WIDE = 0.13;
const chance = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
// how many fine strands a cell has: more where the topic comes up more, a single faint one where it doesn't
export const strandsOf = c => (c.v ? 2 + Math.round(8 * c.t) : 0);
// A cell's loop: a ribbon (`at`, triangles) that carries its colour exactly, and fine strands (`lines`, segment ends) round it.
// `along` and `lineAlong` hold two numbers a corner: how far round the loop, and a seed, for the light that runs along them.
export function loopShape(c, seed = 0) {
  const at = [], along = [], lines = [], lineAlong = [];
  const edge = (u, side) => loopPoint(c, u, side * WIDE);
  for (let k = 0; k < STEPS; k++) {
    const u = k / STEPS, w = (k + 1) / STEPS;
    for (const [q, side] of [[u, -1], [w, -1], [w, 1], [u, -1], [w, 1], [u, 1]]) { at.push(...edge(q, side)); along.push(q, side); }
  }
  for (let j = 0; j < strandsOf(c); j++) {
    const grow = (j % 2 ? 1 : -1) * (0.11 + 0.14 * chance(seed * 31 + j)), lean = (chance(seed * 17 + j + 500) - 0.5) * c.half * 0.5, phase = chance(seed + j * 7 + 900);
    for (let k = 0; k < STEPS; k++) for (const u of [k / STEPS, (k + 1) / STEPS]) { lines.push(...loopPoint(c, u, grow, lean)); lineAlong.push(u, phase); }
  }
  return { at, along, lines, lineAlong };
}

// The ribbon fades toward its sides; its middle is the cell's colour and nothing else. The strands carry moving light.
const LOOP_AT = "attribute vec2 along; varying vec2 way; varying vec3 tone; void main() { way = along; tone = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const RIBBON = `varying vec2 way; varying vec3 tone;
  void main() { float soft = 1.0 - smoothstep(0.35, 1.0, abs(way.y)); gl_FragColor = vec4(tone * soft, 1.0);
    #include <colorspace_fragment>
  }`;
const STRAND = `uniform float time; varying vec2 way; varying vec3 tone;
  void main() { float run = pow(max(0.5 + 0.5 * sin(way.x * 14.0 - time * 2.6 + way.y * 6.283), 0.0), 4.0), ends = 0.35 + 0.65 * sin(3.14159 * way.x);
    gl_FragColor = vec4(tone * (0.25 + 1.3 * run) * ends, 1.0);
    #include <colorspace_fragment>
  }`;
const glowing = fragmentShader => new ShaderMaterial({ vertexShader: LOOP_AT, fragmentShader, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms: { time: sunTime } });
export const ribbonMaterial = () => glowing(RIBBON);
export const strandMaterial = () => glowing(STRAND);
