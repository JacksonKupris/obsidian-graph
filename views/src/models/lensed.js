// A black hole as light really goes round it: each pixel's ray is bent by the hole's gravity and gathers what it crosses of
// the disc of gas, so the far side of the disc shows over and under the hole, and the side coming towards the viewer is
// brighter. One piece for every view that has one. Lengths are in Schwarzschild radii (the event horizon is at r = 1): a
// light ray obeys a = -1.5 h² p / |p|^5, h = |p × v|. Reference: science.nasa.gov/universe/black-holes/anatomy
import { Group, Mesh, SphereGeometry, ShaderMaterial, MeshBasicMaterial, BackSide } from "three";
import { SKY } from "../light.js";

export const LENS = `uniform float time, bend, beam, outer, spin, shownNotes;
uniform sampler2D notes;
const float INNER = 3.0, FIRST = 3.6, BANDS = 8.0;
${SKY}
// gas streaks: drawn twice, half a cycle apart, so the winding-up of the faster inner orbits never turns to mush
float streaks(float r, float a) {
  float w = 1.6 * pow(max(r, 0.0), -1.5) * spin, sum = 0.0;
  for (int k = 0; k < 2; k++) {
    float ph = fract(time / 40.0 + 0.5 * float(k));
    float ang = a - w * (ph * 40.0);
    vec3 q = vec3(cos(ang) * 2.2, sin(ang) * 2.2, r * 2.4 + float(k) * 7.0);
    float n = fbm(q) * 0.7 + fbm(vec3(q.xy * 2.5, q.z * 3.0)) * 0.45;
    sum += n * (1.0 - abs(2.0 * ph - 1.0));
  }
  return sum;
}

vec3 heat(float t) {
  vec3 c = mix(vec3(0.55, 0.07, 0.01), vec3(1.0, 0.38, 0.06), smoothstep(0.15, 0.55, t));
  c = mix(c, vec3(1.0, 0.78, 0.48), smoothstep(0.55, 0.95, t));
  return mix(c, vec3(0.80, 0.87, 1.0), smoothstep(1.05, 1.6, t));
}

vec4 disc(vec3 hit, vec3 ray) {
  float r = length(hit.xz);
  if (r < INNER || r > outer) return vec4(0);
  float n = streaks(r, atan(hit.z, hit.x));
  float t = pow(max(INNER / r, 0.0), 0.75);
  float edge = smoothstep(INNER, INNER + 0.5, r) * smoothstep(outer, outer * 0.62, r);
  // gas on a circular orbit: its speed, and what that does to the light that reaches the eye
  vec3 along = normalize(vec3(-hit.z, 0.0, hit.x));
  float v = sqrt(0.5 / (r - 1.0));
  float g = sqrt(1.0 - 1.0 / r) * sqrt(1.0 - v * v) / (1.0 - v * dot(along, -ray));
  g = mix(1.0, g, beam);
  float light = pow(max(t, 0.0), 1.6) * pow(max(g, 0.0), 3.0) * edge * (0.25 + 2.4 * pow(max(n, 0.0), 3.0));
  float alpha = clamp(edge * (0.35 + 0.9 * n * n), 0.0, 0.93);
  vec3 rgb = heat(t * g * 1.15) * light * 3.2;
  float span = max(outer * 0.8, FIRST + 2.0) - FIRST, k = (r - FIRST) / span;
  if (shownNotes > 0.0 && k >= 0.0 && k < 1.0) {
    // a whole band turns as one, so a note stays a dot
    float mid = FIRST + (floor(k * BANDS) + 0.5) / BANDS * span;
    float a = atan(hit.z, hit.x) - 0.56 * pow(max(mid, 0.0), -1.5) * spin * time;
    vec3 lit = textureLod(notes, vec2(a / 6.2831853, k), 0.0).rgb;
    float there = max(lit.r, max(lit.g, lit.b)) * shownNotes;
    rgb = rgb * (1.0 - 0.3 * shownNotes) * (1.0 - there * 0.75) + lit * 2.2 * shownNotes;
    alpha = max(alpha, there);
  }
  return vec4(rgb, alpha);
}

// Follows a ray from p going v. col gathers the disc's light, through is how much of what lies behind still shows; true: it
// fell in. far: how far out it is followed. v ends as the way it leaves.
bool march(vec3 p, inout vec3 v, out vec3 col, out float through, float far, float test) {
  col = vec3(0); through = 1.0;
  float h2 = dot(cross(p, v), cross(p, v));
  for (int i = 0; i < 320; i++) {
    float r = length(p);
    if (r < 1.0) return true;
    if (r > far && dot(p, v) > 0.0) break;
    float dt = clamp(0.085 * (r - 0.75), 0.015, 2.5);
    vec3 a = -1.5 * bend * h2 * p / pow(max(r, 0.0), 5.0);
    vec3 vh = v + a * dt * 0.5, q = p + vh * dt;
    float rq = length(q);
    v = vh - 1.5 * bend * h2 * q / pow(max(rq, 0.0), 5.0) * dt * 0.5;
    if (p.y * q.y < 0.0 && test < 0.5) {
      vec4 d = disc(mix(p, q, p.y / (p.y - q.y)), normalize(vh));
      col += through * d.a * d.rgb; through *= 1.0 - d.a;
      if (through < 0.02) break;
    }
    p = q;
  }
  // a ray still circling after every step has all but fallen in
  if (length(p) <= 2.5) through = 0.0;
  return false;
}
`;

const REACH = 8;      // how far out the disc goes where the hole is one body among others
const SIZE = 0.45;    // the event horizon, against the size the view gives the body: the shadow is about 2.6 times as wide
const TILT = 0.3;
const VERTEX = `uniform float horizon;
varying vec3 eye, at;
void main() {
  eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz / horizon; at = position / horizon;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = `${LENS}
uniform float strength;
varying vec3 eye, at;
void main() {
  vec3 v = normalize(at - eye), col; float through, edge = outer + 2.0;
  // the ray starts where it reaches the hole's neighbourhood
  float b = dot(eye, v), c = dot(eye, eye) - edge * edge;
  vec3 p = eye + v * max(0.0, -b - sqrt(max(0.0, b * b - c)));
  bool fell = march(p, v, col, through, edge, 0.0);
  float alpha = fell ? 1.0 : 1.0 - through;
  gl_FragColor = vec4(col * strength, alpha * strength);
}`;

// r: the size the view gives the body. userData: tick(seconds) turns the gas; shadow is the dark circle's radius in the
// scene. strength (0 to 1) fades a hole the view is not about.
export function lensedHole(r, { strength = 1 } = {}) {
  const g = new Group(), horizon = r * SIZE;
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, side: BackSide, transparent: true, premultipliedAlpha: true, depthWrite: false,
    uniforms: { horizon: { value: horizon }, strength: { value: strength }, time: { value: 0 }, bend: { value: 1 }, beam: { value: 1 }, outer: { value: REACH }, spin: { value: 1 }, shownNotes: { value: 0 }, notes: { value: null } } });
  const light = new Mesh(new SphereGeometry(horizon * (REACH + 1), 32, 20), material);
  light.rotation.x = TILT;
  // solid where nothing gets out, so what is behind is hidden, names included
  g.add(new Mesh(new SphereGeometry(horizon * 1.5, 32, 20), new MeshBasicMaterial({ color: "#000000" })), light);
  Object.assign(g.userData, { shadow: horizon * 2.6, tick: dt => { material.uniforms.time.value += dt; } });
  return g;
}
