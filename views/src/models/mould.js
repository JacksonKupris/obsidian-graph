// What the Slime mould is made of: a glass dish of agar, oat flakes, and living veins. A vein is one copy of a tube one unit long that
// the graphics card bends, swells and tapers, so growing 400 of them costs one matrix each. Nothing here knows about notes.
import { CylinderGeometry, SphereGeometry, CircleGeometry, TorusGeometry, InstancedBufferAttribute, InstancedMesh, MeshDepthMaterial, RGBADepthPacking, Mesh, Group, BufferGeometry, Float32BufferAttribute, Matrix4, Vector3, BackSide } from "three";

// The shape, for the drawing and for its shadow alike. u runs 0 to 1 along the vein; the ends widen into whatever they join.
const SHAPE = `
  float veinU = position.y + 0.5, veinR = max(1e-4, length(instanceMatrix[0].xyz)), veinLong = length(instanceMatrix[1].xyz);
  float veinBeat = sin(veinU * veinLong * 1.3 - veinTime * 2.4 + vein.y);
  float veinFat = 1.0 + 0.5 * pow(abs(2.0 * veinU - 1.0), 5.0) + 0.13 * sin(veinU * veinLong * 1.9 + vein.y * 3.0) + 0.08 * sin(veinU * veinLong * 4.3 + vein.y * 7.0) + 0.1 * vein.z * veinBeat;
  transformed.xz *= mix(veinFat, 1.0 - veinU * 0.94, veinTip);
  transformed.x += vein.x * sin(3.14159 * veinU) * (1.0 + 0.55 * sin(5.0 * veinU + vein.y)) / veinR;`;
const HEAD = "attribute vec3 vein;\nuniform float veinTime;\nuniform float veinTip;\nvarying float vVeinFlow;\n";

// n veins in a lit material. `tip`: each runs out to a point (a feeler). time.value moves the flow inside them; set(i, a, b, r, { bend, seed, flow })
// lays vein i from a to b at radius r, the flow (0 to 1) running from a to b; done() hands what was set to the graphics card.
export function veins(n, material, { tip = false, rings = 12, sides = 8 } = {}) {
  const geo = new CylinderGeometry(1, 1, 1, sides, rings, true), own = new InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3), time = { value: 0 }, point = { value: tip ? 1 : 0 };
  geo.setAttribute("vein", own);
  const shaped = (mat, lit) => {
    mat.onBeforeCompile = shader => {
      shader.uniforms.veinTime = time; shader.uniforms.veinTip = point;
      shader.vertexShader = HEAD + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n${SHAPE}\n  vVeinFlow = vein.z * smoothstep(0.35, 1.0, veinBeat);`);
      if (lit) shader.fragmentShader = "varying float vVeinFlow;\n" + shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vVeinFlow * 0.55;");
    };
    mat.customProgramCacheKey = () => "vein" + (lit ? 1 : 0);
    return mat;
  };
  const mesh = new InstancedMesh(geo, shaped(material, true), Math.max(1, n)); mesh.count = n; mesh.frustumCulled = false;
  mesh.customDepthMaterial = shaped(new MeshDepthMaterial({ depthPacking: RGBADepthPacking }), false);
  const m = new Matrix4(), x = new Vector3(), y = new Vector3(), z = new Vector3();
  return {
    mesh, time,
    set(i, a, b, r, { bend = 0, seed = 0, flow = 0 } = {}) {
      y.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const long = Math.max(1e-5, y.length()); y.multiplyScalar(1 / long);
      x.set(-y.z, 0, y.x); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); z.crossVectors(x, y);   // x lies flat, so a vein bends along the dish
      m.makeBasis(x.multiplyScalar(r), y.multiplyScalar(long), z.multiplyScalar(r)).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      mesh.setMatrixAt(i, m); own.setXYZ(i, bend, seed, flow);
    },
    done() { mesh.instanceMatrix.needsUpdate = own.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; },
    dispose() { geo.dispose(); mesh.material.dispose(); mesh.customDepthMaterial.dispose(); mesh.dispose(); },
  };
}

// The fan a mould spreads over its food: a low sheet of radius 1 that runs out to nothing at a lobed rim. Raised veins leave its
// middle and fork twice on the way out, each fork thinner by Murray's law (the cubes of the two add up to the cube of the one).
// The colour attribute is the share of full brightness: veins bright, the film between them dull.
const TRUNKS = 7, SPLITS = [0.3, 0.62], TIPS = TRUNKS * 2 ** SPLITS.length;
const eased = v => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
export function fanVeins(out) {   // the veins crossing the circle at `out` (0 middle, 1 rim): { angle, width }, width as a share of a trunk's
  let list = Array.from({ length: TRUNKS }, (_, k) => ({ angle: (k + 0.22 * Math.sin(k * 2.7)) * 2 * Math.PI / TRUNKS, width: 1 })), apart = Math.PI / TRUNKS / 2;
  for (const at of SPLITS) {
    if (out <= at) break;
    const open = eased((out - at) / 0.3) * apart;
    list = list.flatMap(({ angle, width }) => [-1, 1].map(s => ({ angle: angle + s * open, width: width / Math.cbrt(2) }))); apart /= 2;
  }
  return list;
}
export function fan({ rings = 26, sides = 168 } = {}) {
  const at = [0, 1, 0], shade = [1, 1, 1], index = [], tips = fanVeins(1), gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (let r = 1; r <= rings; r++) {
    const out = r / rings, list = fanVeins(out);
    for (let s = 0; s < sides; s++) {
      const a = s * 2 * Math.PI / sides, near = Math.min(...tips.map(t => gap(a, t.angle))), rim = 0.86 + 0.035 * Math.cos(Math.min(Math.PI, near * TIPS)) + 0.07 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5 + 2);
      const ridge = Math.max(...list.map(v => v.width * Math.exp(-((gap(a, v.angle) * out / (0.06 * v.width)) ** 2)))), thin = 1 - out ** 6;
      at.push(Math.cos(a) * out * rim, (0.35 * (1 - out) ** 2 + 0.25 + 0.4 * ridge * (1 - 0.5 * out)) * thin, Math.sin(a) * out * rim);
      const b = 0.5 + 0.5 * Math.min(1, ridge + 0.5 * (1 - out) ** 2 + 0.35 * out ** 8); shade.push(b, b, b);
      const n = (s + 1) % sides, i = 1 + (r - 1) * sides, j = i - sides;
      if (r === 1) index.push(0, i + n, i + s); else index.push(j + s, j + n, i + s, j + n, i + n, i + s);
    }
  }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(at, 3)); g.setAttribute("color", new Float32BufferAttribute(shade, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

// a rolled oat: a flat oval, thicker at the rim than at the crease down its middle, its edge a little ragged
export function flake() {
  const g = new SphereGeometry(1, 56, 24), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), out = Math.hypot(x, z), rag = 1 + 0.045 * Math.sin(a * 5 + 1) + 0.03 * Math.sin(a * 11);
    const crease = 0.13 * Math.exp(-(z * z) / 0.008) * Math.max(0, 1 - x * x * 1.2);
    p.setXYZ(i, x * rag * 1.12, y * 0.2 + (y > 0 ? -crease : 0) + 0.13 * out * out, z * rag * 0.8);
  }
  g.computeVertexNormals();
  return g;
}

// The dish: agar to radius r with its top at y = 0, in a low glass wall. `agar` and `glass` are materials; the glass is never picked.
export function dish(r, { agar, glass, wall = 2.2 }) {
  const g = new Group(), add = (geo, mat, y) => { const o = new Mesh(geo, mat); o.position.y = y; g.add(o); return o; };
  const bed = add(new CircleGeometry(r, 96).rotateX(-Math.PI / 2), agar, 0); bed.receiveShadow = true;
  add(new CylinderGeometry(r, r, 0.5, 96, 1, true), agar, -0.25);
  const outer = r + 0.28, inside = glass.clone(); inside.side = BackSide;
  add(new CylinderGeometry(outer, outer, wall + 0.6, 96, 1, true), glass, wall / 2 - 0.3); add(new CylinderGeometry(outer, outer, wall + 0.6, 96, 1, true), inside, wall / 2 - 0.3);
  const lip = new TorusGeometry(outer, 0.13, 10, 128).rotateX(Math.PI / 2), solid = glass.clone(); solid.opacity = 0.7;
  add(lip, solid, wall); add(lip.clone(), solid, -0.55);
  g.traverse(o => { o.userData.backdrop = true; o.castShadow = false; });
  return g;
}
