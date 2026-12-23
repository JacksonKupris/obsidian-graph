// What the Cas9 scene draws besides the crystal's atoms: a soft surface over the protein, cut open over the guide, the DNA
// of the arms as two smooth backbones with a rung a note, and the warm inside of a cell behind it all.
// Lengths are in Å, in the model's own axes (z away from the viewer).
import { Group, Mesh, BufferGeometry, Float32BufferAttribute, TubeGeometry, CatmullRomCurve3, InstancedMesh, CylinderGeometry, MeshLambertMaterial, Sprite, SpriteMaterial, AdditiveBlending, Matrix4, Vector3, DoubleSide } from "three";
import { softDot, span } from "./parts.js";

// ---- the surface: a soft density laid over the protein's atoms on a grid, then skinned (surface nets). Each vertex takes the
// crevice shade of the atoms under it. The window: nothing in front of the guide, within `radius` of it, so it shows.
export const SURFACE = { step: 2.6, reach: 5.2, level: 0.45, window: 20 };
export function surfaceArrays(A, guide, { step, reach, level, window } = SURFACE) {
  const own = [];
  for (let i = 0; i < A.n; i++) if (A.kind[i] === 0) own.push(i);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const i of own) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], A.xyz[i * 3 + a]); hi[a] = Math.max(hi[a], A.xyz[i * 3 + a]); }
  for (let a = 0; a < 3; a++) { lo[a] -= reach + step; hi[a] += reach + step; }
  const [nx, ny, nz] = [0, 1, 2].map(a => Math.ceil((hi[a] - lo[a]) / step) + 1), size = nx * ny * nz;
  const dense = new Float32Array(size), dark = new Float32Array(size), at = (x, y, z) => x + nx * (y + ny * z), fall = 2 / (reach * reach / 4);
  for (const i of own) {
    const p = [A.xyz[i * 3], A.xyz[i * 3 + 1], A.xyz[i * 3 + 2]];
    const from = p.map((v, a) => Math.max(0, Math.floor((v - reach - lo[a]) / step))), to = p.map((v, a) => Math.min([nx, ny, nz][a] - 1, Math.ceil((v + reach - lo[a]) / step)));
    for (let z = from[2]; z <= to[2]; z++) for (let y = from[1]; y <= to[1]; y++) for (let x = from[0]; x <= to[0]; x++) {
      const d = (lo[0] + x * step - p[0]) ** 2 + (lo[1] + y * step - p[1]) ** 2 + (lo[2] + z * step - p[2]) ** 2;
      if (d >= reach * reach) continue;
      const w = Math.exp(-d * fall) * (1 - d / (reach * reach)), k = at(x, y, z);
      dense[k] += w; dark[k] += w * A.shade[i];
    }
  }
  const inWindow = (x, y, z) => lo[2] + z * step < guide[2] + 4 && Math.hypot(lo[0] + x * step - guide[0], lo[1] + y * step - guide[1]) < window;
  const inside = new Uint8Array(size);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) inside[at(x, y, z)] = dense[at(x, y, z)] > level && !inWindow(x, y, z) ? 1 : 0;
  // one vertex in every cell the skin passes through, at the middle of where it crosses the cell's edges
  const vertex = new Int32Array(size).fill(-1), position = [], shade = [];
  const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, (c >> 1) & 1, (c >> 2) & 1]), EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const ks = CORNERS.map(c => at(x + c[0], y + c[1], z + c[2])), n = ks.reduce((s, k) => s + inside[k], 0);
    if (!n || n === 8) continue;
    const sum = [0, 0, 0]; let crossed = 0;
    for (const [a, b] of EDGES) {
      if (inside[ks[a]] === inside[ks[b]]) continue;
      const va = dense[ks[a]], vb = dense[ks[b]], t = Math.abs(vb - va) > 1e-6 ? Math.max(0, Math.min(1, (level - va) / (vb - va))) : 0.5;
      for (let i = 0; i < 3; i++) sum[i] += CORNERS[a][i] + (CORNERS[b][i] - CORNERS[a][i]) * t;
      crossed++;
    }
    vertex[at(x, y, z)] = position.length / 3;
    position.push(lo[0] + (x + sum[0] / crossed) * step, lo[1] + (y + sum[1] / crossed) * step, lo[2] + (z + sum[2] / crossed) * step);
    const d = ks.reduce((s, k) => s + dense[k], 0);
    shade.push(d ? ks.reduce((s, k) => s + dark[k], 0) / d : 1);
  }
  // a square between the four cells around every grid edge the skin crosses
  const index = [], dims = [nx, ny, nz];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (let axis = 0; axis < 3; axis++) {
    const p = [x, y, z], u = (axis + 1) % 3, v = (axis + 2) % 3;
    if (p[axis] + 1 >= dims[axis] || !p[u] || !p[v]) continue;
    const q = p.slice(); q[axis]++;
    const here = inside[at(x, y, z)];
    if (here === inside[at(...q)]) continue;
    const cell = (du, dv) => { const c = p.slice(); c[u] -= du; c[v] -= dv; return vertex[at(...c)]; };
    const [a, b, c, d] = [cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    index.push(...(here ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  }
  return { position, shade, index };
}
export function surface(A, guide, color) {
  const s = surfaceArrays(A, guide), geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(s.position, 3));
  geo.setAttribute("color", new Float32BufferAttribute(s.shade.flatMap(k => [color.r * k, color.g * k, color.b * k]), 3));
  geo.setIndex(s.index); geo.computeVertexNormals();
  return new Mesh(geo, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
}

// ---- the arms' DNA. Where each strand's backbone and base sit in one pair, from the pair's own atoms.
const mean = (set, k) => set.reduce((s, a) => s + a[k], 0) / set.length;
export const backbone = pair => [0, 1].map(strand => { const set = pair.filter(a => a.strand === strand && !a.base); return ["x", "y", "z"].map(k => mean(set, k)); });
// arm: helixArm's rows. Point of strand s in pair j.
export function onArm(arm, j, [x, y, z]) {
  const o = j * 12;
  return [0, 1, 2].map(i => arm[o + i] + arm[o + 3 + i] * x + arm[o + 6 + i] * y + arm[o + 9 + i] * z);
}
// Each rung is two halves, one a strand, so that a pair can be opened. colors: [strand 0, strand 1] for the backbones.
export function ladder(arm, count, pair, colors) {
  const group = new Group(), ends = backbone(pair), matte = () => new MeshLambertMaterial();
  [0, 1].forEach(s => {
    if (count < 2) return;
    const curve = new CatmullRomCurve3(Array.from({ length: count }, (_, j) => new Vector3(...onArm(arm, j, ends[s]))));
    const mat = matte(); mat.color.copy(colors[s]);
    group.add(new Mesh(new TubeGeometry(curve, count * 4, 1.7, 8), mat));
  });
  const rungs = new InstancedMesh(new CylinderGeometry(1, 1, 1, 8), matte(), Math.max(count * 2, 1));
  rungs.count = count * 2;
  const m = new Matrix4();
  // open: 0 closed, 1 the two halves pulled well apart
  const set = (j, color, open = 0) => [0, 1].forEach(s => {
    const a = onArm(arm, j, ends[s]), b = onArm(arm, j, ends[1 - s]), reach = 0.5 - 0.3 * open;
    span(m, a, a.map((v, i) => v + (b[i] - v) * reach), 0.95);
    rungs.setMatrixAt(j * 2 + s, m); rungs.setColorAt(j * 2 + s, color);
    rungs.instanceMatrix.needsUpdate = true; if (rungs.instanceColor) rungs.instanceColor.needsUpdate = true;
  });
  group.add(rungs);
  return { group, set, rungs: count };
}

// ---- the inside of a cell, far behind and out of focus: soft warm bodies all round
export function cellInterior(radius, n = 26) {
  const group = new Group(), dot = softDot();
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * ((i + 0.5) / n), flat = Math.sqrt(1 - y * y), a = i * 2.39996, far = radius * (1 + 0.35 * ((i * 7) % 5) / 4);
    const body = new Sprite(new SpriteMaterial({ map: dot, color: ["#c2562f", "#a8743a", "#7c3550"][i % 3], transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false, fog: false }));
    body.position.set(far * flat * Math.cos(a), far * y, far * flat * Math.sin(a));
    body.scale.setScalar(radius * (0.22 + 0.2 * ((i * 3) % 4) / 3));
    body.userData.backdrop = true;
    group.add(body);
  }
  return group;
}
