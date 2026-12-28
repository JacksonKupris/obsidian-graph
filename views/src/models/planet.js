// What is far off in open space, for a view's sky (stage.sky's `far`): a planet below with a day side and a night side, and the
// sun. Both are placed from the viewer, so they never come nearer.
import { Mesh, SphereGeometry, PlaneGeometry, ShaderMaterial, Scene, OrthographicCamera, WebGLRenderTarget, Vector3, Color, BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, AdditiveBlending, CustomBlending, LinearFilter, LinearMipmapLinearFilter } from "three";
import { softDot } from "./parts.js";

const R = 100, AIR = 0.03, CAP = 0.56;   // its radius, how deep its air is (a share of the radius), and the sine of the widest angle the painted cap covers

// the ground, sea and cloud of the part that can be seen, painted once on the graphics card
function painted(renderer, { sea, land, cloud }) {
  const target = new WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  target.texture.anisotropy = 8;
  const material = new ShaderMaterial({
    uniforms: { sea: { value: new Color(sea) }, land: { value: new Color(land) }, cloud: { value: new Color(cloud) } },
    vertexShader: "varying vec2 at; void main() { at = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `varying vec2 at; uniform vec3 sea, land, cloud;
      float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + vec2(1, 1)), f.x), f.y); }
      float hills(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 7; i++) { v += a * soft(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return v; }
      void main() {
        vec2 p = at * 3.2 + 7.0;
        float ground = smoothstep(0.5, 0.56, hills(p)), high = hills(p * 3.0 + 11.0);
        vec3 c = mix(sea * (0.8 + 0.5 * high), land * (0.55 + 0.9 * high), ground);
        vec2 wind = vec2(hills(p * 1.3 + 3.0), hills(p * 1.3 + 19.0));
        float over = smoothstep(0.5, 0.78, hills(p * 1.7 + wind * 2.4));
        gl_FragColor = vec4(mix(c, cloud, over * 0.9), 1.0);
      }`,
  });
  const room = new Scene(), sheet = new Mesh(new PlaneGeometry(2, 2), material);
  sheet.frustumCulled = false; room.add(sheet);
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target); renderer.render(room, new OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(was);
  sheet.geometry.dispose(); material.dispose();
  return target;
}

// A planet that fills the sky below: `wide` is how many degrees of the view it takes from straight down to its edge, `toSun`
// the way the scene's light comes from, so its day side agrees with the light on the model.
export function planet(renderer, { toSun, wide = 64, sea = "#0a2a52", land = "#3d4a35", cloud = "#c3cedd", air = "#5aa2ff" }) {
  const ground = painted(renderer, { sea, land, cloud }), away = R / Math.sin((wide * Math.PI) / 180);
  // the ball only carries the drawing: each point of it works out where its line of sight meets the planet, so the edge has no corners
  const material = new ShaderMaterial({
    blending: CustomBlending, depthTest: false, depthWrite: false,   // see-through at its edge, but not `transparent`: those are drawn last, over the model
    uniforms: { ground: { value: ground.texture }, sun: { value: new Vector3(...toSun).normalize() }, air: { value: new Color(air) }, middle: { value: new Vector3(0, -away, 0) } },
    vertexShader: "varying vec3 way; void main() { vec4 w = modelMatrix * vec4(position, 1.0); way = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying vec3 way; uniform sampler2D ground; uniform vec3 sun, air, middle;
      void main() {
        vec3 d = normalize(way); float along = dot(d, middle), off = length(middle - d * along), R = ${R.toFixed(1)};
        float in2 = R * R - off * off;
        vec3 n = normalize((in2 > 0.0 ? d * (along - sqrt(max(in2, 0.0))) : d * along) - middle);
        float lit = smoothstep(-0.12, 0.4, dot(n, sun)), edge = pow(max(1.0 - clamp(dot(n, -d), 0.0, 1.0), 0.0), 3.0);
        vec3 glow = air * smoothstep(-0.25, 0.3, dot(n, sun));
        vec3 face = texture2D(ground, n.xz / ${CAP.toFixed(2)} * 0.5 + 0.5).rgb * (0.012 + 0.75 * lit) + glow * edge * 0.55;
        float height = max(0.0, off - R) / (R * ${AIR.toFixed(2)}), thin = exp(-height * 5.0) * (1.0 - smoothstep(0.7, 1.0, height));
        float inside = smoothstep(-0.04, 0.04, R - off);
        gl_FragColor = vec4(mix(glow * 0.6, face, inside), mix(thin * 0.85, 1.0, inside));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const ball = new Mesh(new SphereGeometry(R * (1 + AIR), 64, 48), material);
  ball.position.set(0, -away, 0); ball.renderOrder = -8;
  material.addEventListener("dispose", () => ground.dispose());
  return ball;
}

// the sun itself, a white disc in its own glare
export function sunDisc({ toSun, size = 150 }) {
  const at = new Vector3(...toSun).normalize().multiplyScalar(280);
  const disc = new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(at.toArray(), 3)),
    new PointsMaterial({ color: "#fff6e6", size, map: softDot(), sizeAttenuation: false, blending: AdditiveBlending, depthTest: false, depthWrite: false, fog: false }));
  disc.renderOrder = -8.5;
  return disc;
}
