// What lives in the Food web's sea, each about one unit in radius round the origin, and the glow they share.
import { SphereGeometry, ConeGeometry, IcosahedronGeometry, TubeGeometry, CatmullRomCurve3, Vector3, Quaternion, ShaderMaterial } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const merged = parts => { const out = mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g))); parts.forEach(g => g.dispose()); return out; };
const UP = new Vector3(0, 1, 0);

// n spines standing out from the middle, spread evenly over a ball; `keep` thins and droops them for a dead one
function spines(n, long, wide, droop = 0) {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    const way = new Vector3(r * Math.cos(a), y - droop, r * Math.sin(a)).normalize();
    return new ConeGeometry(wide, long, 5).translate(0, long / 2 + 0.25, 0).applyQuaternion(new Quaternion().setFromUnitVectors(UP, way));
  });
}
const tube = (points, wide) => new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p))), 10, wide, 4, false);

// a single-celled drifter: a round body bristling with fine spines
export const plankton = () => merged([new IcosahedronGeometry(0.5, 2), ...spines(14, 0.75, 0.07)]);
// the same one dead: an empty, squashed shell with a few spines hanging
export const husk = () => merged([new IcosahedronGeometry(0.46, 0).scale(1, 0.55, 1), ...spines(6, 0.6, 0.05, 1.3)]);
// a jellyfish: a bell, its frilled lip and the tentacles under it
export const jelly = () => merged([
  new SphereGeometry(0.8, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1, 0.82, 1).translate(0, 0.08, 0),
  new SphereGeometry(0.3, 10, 8).translate(0, 0.22, 0),
  ...Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2, r = 0.62, c = Math.cos(a), s = Math.sin(a), w = i % 2 ? 0.14 : -0.14;
    return tube([[c * r, 0, s * r], [c * (r + w), -0.45, s * (r + w)], [c * (r - w), -0.9, s * (r - w)], [c * r * 0.8, -1.35, s * r * 0.8]], 0.035);
  }),
]);
// an anglerfish facing +z: body, jaw, tail and the lamp it carries out in front
export const angler = () => merged([
  new SphereGeometry(0.66, 18, 14).scale(0.66, 0.84, 1.1),
  new SphereGeometry(0.42, 12, 8).scale(0.95, 0.34, 1).rotateX(0.3).translate(0, -0.55, 0.5),   // the jaw, hanging open
  ...Array.from({ length: 7 }, (_, i) => { const a = ((i - 3) / 3) * 1.1; return new ConeGeometry(0.05, 0.3, 4).translate(Math.sin(a) * 0.34, -0.36, 0.5 + Math.cos(a) * 0.38); }),   // teeth up from the jaw
  ...Array.from({ length: 5 }, (_, i) => { const a = ((i - 2) / 2) * 0.9; return new ConeGeometry(0.045, 0.24, 4).rotateX(Math.PI).translate(Math.sin(a) * 0.32, -0.22, 0.48 + Math.cos(a) * 0.3); }),   // and down from above
  ...Array.from({ length: 4 }, (_, i) => new ConeGeometry(0.07, 0.42 - i * 0.06, 4).rotateX(-0.6).translate(0, 0.62 - i * 0.07, -0.05 - i * 0.22)),   // spines down its back
  new ConeGeometry(0.6, 0.85, 6).scale(0.14, 1, 1).rotateX(Math.PI / 2).translate(0, 0, -1.02),
  ...[1, -1].map(side => new SphereGeometry(1, 10, 6).scale(0.34, 0.05, 0.2).rotateY(0.5 * side).translate(0.62 * side, -0.1, -0.05)),
  tube([[0, 0.45, 0.35], [0, 1.02, 0.6], [0, 0.95, 1.05], [0, 0.7, 1.18]], 0.035),
  new SphereGeometry(0.15, 10, 8).translate(0, 0.68, 1.2),
]);

// Lit from within: dim face on, bright at the rim, so a body reads as soft and see-through against dark water. `pulse` makes
// it swim in the shader (each copy out of step, by where it is), which leaves the copies' own places alone; `thin` below 1 lets
// what is behind show through the middle.
export function living(time, { pulse = 0, thin = 1 } = {}) {
  return new ShaderMaterial({
    transparent: thin < 1,
    uniforms: { time, pulse: { value: pulse }, thin: { value: thin } },
    vertexShader: `uniform float time, pulse; varying vec3 n, v, tint;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
        #endif
        float phase = m[3].x * 1.7 + m[3].z * 2.3, beat = sin(time * 1.7 + phase);
        vec3 p = position;
        p.xz *= 1.0 + pulse * beat * (p.y > -0.05 ? 1.0 : 0.5);
        p.y *= 1.0 - pulse * beat * 0.6;
        vec4 w = m * vec4(p, 1.0);
        w.y += pulse * sin(time * 0.8 + phase) * length(m[0].xyz);
        n = normalize(mat3(m) * normal); v = cameraPosition - w.xyz;
        tint = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          tint = instanceColor;
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform float thin; varying vec3 n, v, tint;
      void main() {
        float facing = abs(dot(normalize(n), normalize(v))), rim = pow(max(1.0 - facing, 0.0), 2.0), top = 0.5 + 0.5 * normalize(n).y;
        vec3 col = tint * (0.32 + 0.5 * top + 2.2 * rim);
        gl_FragColor = vec4(col, mix(thin, 1.0, rim));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
