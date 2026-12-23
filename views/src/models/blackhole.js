// A black hole: a black ball, a disc of glowing gas turning round it, and the light of the disc's far side bent over its top and,
// fainter, under it. The gas turns fast enough that the side coming towards the viewer looks brighter and the side going away
// darker; looking straight down on the disc, neither side is. Reference: NASA's black hole pictures (science.nasa.gov/universe/black-holes/anatomy).
import { Group, Mesh, SphereGeometry, RingGeometry, TorusGeometry, Float32BufferAttribute, MeshBasicMaterial, Color, Vector3, AdditiveBlending, DoubleSide } from "three";
import { mix } from "./parts.js";

const BENT = 0.4;                  // how bright the light bent under the hole is, against 0.9 over it
const SPEED = 0.3;                 // how fast the gas at the disc's inner edge turns, against light
const DISC = [1.45, 3.4], TILT = 0.3;

// makes a material brighter where its gas comes towards the viewer: light from something moving at b (against light) is changed by
// 1 / (gamma (1 - b cos)), and its brightness by that to the third power. `axis` is what the gas turns round, in the world.
function beamed(material, r, axis) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uAxis = { value: axis };
    shader.vertexShader = shader.vertexShader.replace("void main() {", "uniform vec3 uAxis; varying float vBeam;\nvoid main() {")
      .replace("#include <project_vertex>", `#include <project_vertex>
  vec3 gas = mat3(modelViewMatrix) * position; float b = ${SPEED.toFixed(2)} * sqrt(${(DISC[0] * r).toFixed(4)} / max(length(position), ${(DISC[0] * r).toFixed(4)}));
  vec3 way = cross(normalize(mat3(viewMatrix) * uAxis), normalize(gas));
  vBeam = pow(sqrt(1.0 - b * b) / (1.0 - b * dot(way, normalize(-mvPosition.xyz))), 3.0);`);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying float vBeam;\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= vBeam;");
  };
  material.customProgramCacheKey = () => "beamed" + r;
  return material;
}

// userData: `disc` turns about its own z, backwards; `facing` is kept square to the viewer; `arc` is the bent light in it
export function blackHole(r, { hot, fire }) {
  const g = new Group(), c = new Color(), axis = new Vector3(0, 0, -1);
  const glowing = () => new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const ring = (from, to, round, deep, tone) => {
    const geo = new RingGeometry(r * from, r * to, round, deep), p = geo.getAttribute("position"), col = [];
    for (let i = 0; i < p.count; i++) { tone((Math.hypot(p.getX(i), p.getY(i)) / r - from) / (to - from), Math.atan2(p.getY(i), p.getX(i))); col.push(c.r, c.g, c.b); }
    return geo.setAttribute("color", new Float32BufferAttribute(col, 3));
  };
  g.add(new Mesh(new SphereGeometry(r, 40, 24), new MeshBasicMaterial({ color: "#000000" })));
  const disc = new Mesh(ring(...DISC, 128, 10, (d, a) => c.set(d < 0.3 ? mix(hot, fire, d / 0.3) : mix(fire, "#000000", (d - 0.3) / 0.7)).multiplyScalar(0.5 + 0.2 * Math.sin(3 * a + 14 * d))), beamed(glowing(), r, axis));
  disc.rotation.x = -Math.PI / 2 + TILT; axis.applyEuler(disc.rotation); g.add(disc);
  // the ring of light bent round it, always facing the viewer
  const bent = new Mesh(new TorusGeometry(r * 1.18, r * 0.025, 8, 96), beamed(new MeshBasicMaterial({ color: mix(hot, fire, 0.45) }), r, axis));
  // the far side of the disc, its light bent over the top of the hole and, fainter, under it
  const arc = new Mesh(ring(1.2, 2.15, 96, 6, (d, a) => { const up = Math.sin(a); c.set(mix(hot, fire, d)).multiplyScalar((1 - d) * up * up * (up > 0 ? 0.9 : BENT)); }), beamed(glowing(), r, axis));
  const lens = new Group(); lens.add(bent, arc); g.add(lens);
  Object.assign(g.userData, { facing: lens, disc, arc });
  return g;
}
