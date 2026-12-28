// The one light: how bright things glow and what stars there are, as the Black hole has them. A view takes its glow from here
// and asks stage.sky for stars; neither is written a second time.
export const GLOW = { strength: 0.45, radius: 0.6, threshold: 0.7 };

// GLSL: stars(direction) is the star field and its band of far-off dust, for any shader that looks out into space
export const SKY = `float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.13; a *= 0.52; } return s; }

vec3 stars(vec3 d) {
  vec3 col = vec3(0);
  for (int k = 0; k < 3; k++) {
    float scale = 90.0 * pow(2.1, float(k));
    vec3 p = d * scale, cell = floor(p);
    float h = hash(cell);
    if (h > 0.93) {
      vec3 at = vec3(hash(cell + 1.7), hash(cell + 9.2), hash(cell + 4.4)) * 0.6 + 0.2;
      float s = smoothstep(0.22, 0.0, length(fract(p) - at)) * pow(max((h - 0.93) / 0.07, 0.0), 3.0);
      col += s * mix(vec3(1.0, 0.75, 0.55), vec3(0.65, 0.78, 1.0), hash(cell + 2.9)) * 3.0;
    }
  }
  // a band of far-off dust, so the bending of the sky can be seen
  float band = exp(-pow(max(dot(d, normalize(vec3(0.35, 0.9, 0.25))) * 3.2, 0.0), 2.0));
  float n = fbm(d * 4.0);
  col += band * (vec3(0.07, 0.05, 0.11) * smoothstep(0.3, 0.8, n) + vec3(0.10, 0.06, 0.04) * pow(max(fbm(d * 11.0), 0.0), 3.0) * 2.0);
  return col;
}
`;
