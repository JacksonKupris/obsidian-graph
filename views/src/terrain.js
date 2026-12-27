// The land around a view that stands on the ground: flat under the view, then meadows that roll up into low hills, a lake,
// farm fields and bushes close by, woods and rocks, all fading into the stage's haze. One landscape for every such view. All of it is backdrop: never framed,
// measured or clicked, and it casts no shadow.
//   core { x: [from, to], z: [from, to] }  the ground the view uses: left flat and empty
import { Group, Mesh, InstancedMesh, PlaneGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, DodecahedronGeometry, Float32BufferAttribute, Matrix4, Quaternion, Euler, Vector3, Color } from "three";
import { surface } from "./surfaces.js";
import { hash } from "./notes.js";

const MARGIN = 5;   // flat ground kept round the core
const rise = (from, to, v) => { const u = Math.max(0, Math.min(1, (v - from) / (to - from))); return u * u * (3 - 2 * u); };
const dice = (a, b) => (hash(`land:${a}:${b}`) % 100000) / 100000;
// smooth noise in [0, 1] with features one unit across
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = rise(0, 1, x - ix), fz = rise(0, 1, z - iz);
  const a = dice(ix, iz) + (dice(ix + 1, iz) - dice(ix, iz)) * fx, b = dice(ix, iz + 1) + (dice(ix + 1, iz + 1) - dice(ix, iz + 1)) * fx;
  return a + (b - a) * fz;
}

// where a point falls in a field's own two directions
const across = (f, x, z) => [(x - f.x) * Math.cos(f.turn) + (z - f.z) * Math.sin(f.turn), (z - f.z) * Math.cos(f.turn) - (x - f.x) * Math.sin(f.turn)];
const inField = (f, x, z) => { const [u, v] = across(f, x, z); return Math.abs(u) <= f.w / 2 && Math.abs(v) <= f.d / 2; };

// Where everything lies. Pure (no GPU), so tests check it.
//   height(x, z) · reach (the land's half width) · mid [x, z] · lake { x, z, r, level } · trees [{ x, y, z, size, kind }] · rocks [{ x, y, z, size, turn }]
//   bushes [{ x, y, z, size }] · fields [{ x, z, w, d, turn, kind }]
export function landLayout(core) {
  const mx = (core.x[0] + core.x[1]) / 2, mz = (core.z[0] + core.z[1]) / 2, wide = core.x[1] - core.x[0], deep = core.z[1] - core.z[0];
  const span = Math.max(wide, deep, 30), reach = span * 4, tall = Math.min(14, span * 0.16);
  // how far a point is outside the flat ground
  const outside = (x, z) => Math.hypot(Math.max(core.x[0] - MARGIN - x, 0, x - core.x[1] - MARGIN), Math.max(core.z[0] - MARGIN - z, 0, z - core.z[1] - MARGIN));
  const r = span * 0.2, lake = { x: core.x[1] + MARGIN + r * 1.25, z: mz + deep * 0.15, r, level: -0.35 };
  const height = (x, z) => {
    const out = outside(x, z);
    if (out === 0) return 0;
    const hills = rise(span * 0.25, span * 1.1, out) * (0.25 + noise(x / 26, z / 26) * 0.55 + noise(x / 9, z / 9) * 0.2) * tall;
    const roll = rise(0, span * 0.3, out) * (noise(x / 14 + 40, z / 14 + 40) - 0.45) * 1.2;
    const bed = 1 - rise(r * 0.75, r * 1.35, Math.hypot(x - lake.x, z - lake.z));   // 1 in the lake's middle, 0 on dry land
    return (hills + roll) * (1 - bed) - 1.6 * bed;
  };
  const dry = (x, z) => outside(x, z) > 1.5 && Math.hypot(x - lake.x, z - lake.z) > r * 1.2;
  const trees = [], rocks = [], step = Math.max(2.4, span / 28), far = reach * 0.6;
  for (let gx = -far; gx <= far; gx += step) for (let gz = -far; gz <= far; gz += step) {
    const x = mx + gx + (dice(gx, gz) - 0.5) * step, z = mz + gz + (dice(gz, gx) - 0.5) * step;
    if (!dry(x, z) || Math.hypot(gx, gz) > far) continue;
    const wood = noise(x / 17 + 7, z / 17 + 7), pick = dice(x, z);
    if (wood > 0.55 ? pick < 0.75 : pick < 0.05) trees.push({ x, y: height(x, z), z, size: 0.6 + dice(z, x) * 0.9, kind: noise(x / 31, z / 31) > 0.5 ? 1 : 0 });
    else if (pick > 0.975) rocks.push({ x, y: height(x, z), z, size: 0.25 + dice(z, x) * 0.7, turn: pick * 90 });
  }
  // fields: tilled plots on the near flats, one to a cell of a coarse grid, each clear of the view's ground and the lake
  const fields = [], cell = 13, near = Math.hypot(wide, deep) / 2 + 36;
  for (let gx = -near; gx <= near; gx += cell) for (let gz = -near; gz <= near; gz += cell) {
    const x = mx + gx + (dice(gx, gz + 1) - 0.5) * 3, z = mz + gz + (dice(gz, gx + 1) - 0.5) * 3, w = 6 + dice(x, 1) * 5, d = 5 + dice(z, 2) * 4, half = Math.hypot(w, d) / 2;
    if (outside(x, z) + MARGIN > half + 1 && outside(x, z) < span * 0.5 && Math.hypot(x - lake.x, z - lake.z) > half + r * 1.35 && dice(x, 3) < 0.7)
      fields.push({ x, z, w, d, turn: (dice(x, z + 5) - 0.5) * 0.5, kind: Math.floor(dice(z, x + 5) * 3) });
  }
  // bushes: thick near the view's ground, thinning away from it, none in a field
  const bushes = [], tight = 1.7, out = 24;
  for (let gx = core.x[0] - out; gx <= core.x[1] + out; gx += tight) for (let gz = core.z[0] - out; gz <= core.z[1] + out; gz += tight) {
    const x = gx + (dice(gx, gz + 9) - 0.5) * tight, z = gz + (dice(gz, gx + 9) - 0.5) * tight;
    const gap = Math.hypot(Math.max(core.x[0] - x, 0, x - core.x[1]), Math.max(core.z[0] - z, 0, z - core.z[1]));
    if (Math.max(core.x[0] - x, x - core.x[1], core.z[0] - z, z - core.z[1]) < 2.6 || Math.hypot(x - lake.x, z - lake.z) < r * 1.2 || fields.some(f => inField(f, x, z))) continue;
    if (noise(x / 8 + 3, z / 8 + 3) > 0.5 && dice(x, z + 11) < 0.6 * (1 - rise(8, out, gap))) bushes.push({ x, y: height(x, z), z, size: 0.18 + dice(z, x + 11) * 0.3 });
  }
  return { height, reach, mid: [mx, mz], lake, trees: trees.filter(t => !fields.some(f => inField(f, t.x, t.z))), rocks, bushes, fields };
}

const COLOURS = { meadow: "#5f8a52", dry: "#8a9a5b", high: "#7c7f72", shore: "#bfae84", water: "#3d7ea6", trunk: "#6b4f3a", pine: "#3f7a4f", leaf: "#6f9e48", rock: "#8d9096", bush: "#55803f", fields: ["#c3ab5a", "#8c6a45", "#86ad4f"] };

// The triangles of an indexed sheet without those lying wholly inside `core`: the hole a view's own ground fills.
export function cutOut(index, at, core) {
  const inside = i => at[i * 3] >= core.x[0] && at[i * 3] <= core.x[1] && at[i * 3 + 2] >= core.z[0] && at[i * 3 + 2] <= core.z[1], keep = [];
  for (let i = 0; i < index.length; i += 3) if (!(inside(index[i]) && inside(index[i + 1]) && inside(index[i + 2]))) keep.push(index[i], index[i + 1], index[i + 2]);
  return keep;
}

// The landscape as one group, to add to the scene.
//   base  the colour the land sinks towards, and dim (0 to 1) how far: low by day, high at night or behind a theme's text
//   floor the height of the ground under the view
//   open  leave the core out of the land, for a view whose own ground goes below the floor; fine  squares along a side
// Returns { group, layout, grass(x, z, colour) (the flat ground's colour there), counts: { trees, rocks, bushes, fields, water } }.
export function landscape(stage, { core, base, dim = 0.3, floor = -0.16, open = false, fine = 360 }) {
  const L = landLayout(core), group = new Group(), tone = c => new Color(c).lerp(new Color(base), dim);
  const add = mesh => { mesh.userData.backdrop = true; mesh.frustumCulled = false; group.add(mesh); return mesh; };
  const ground = new PlaneGeometry(L.reach * 2, L.reach * 2, fine, fine).rotateX(-Math.PI / 2), p = ground.getAttribute("position"), colour = [];
  const meadow = tone(COLOURS.meadow), dry = tone(COLOURS.dry), high = tone(COLOURS.high), shore = tone(COLOURS.shore), c = new Color(), crops = COLOURS.fields.map(tone);
  const grass = (x, z, out) => out.copy(meadow).lerp(dry, rise(0.35, 0.75, noise(x / 21 + 90, z / 21 + 90)));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + L.mid[0], z = p.getZ(i) + L.mid[1], y = L.height(x, z);
    p.setXYZ(i, x, floor + y, z);
    grass(x, z, c).lerp(high, rise(5, 11, y)).lerp(shore, 1 - rise(L.lake.r * 1.05, L.lake.r * 1.4, Math.hypot(x - L.lake.x, z - L.lake.z)));
    // a field is its crop's colour, in furrows
    const plot = L.fields.find(f => inField(f, x, z));
    if (plot) c.copy(crops[plot.kind]).multiplyScalar(Math.floor(across(plot, x, z)[1] / 1.3) % 2 ? 0.88 : 1.04);
    colour.push(c.r, c.g, c.b);
  }
  ground.setAttribute("color", new Float32BufferAttribute(colour, 3)); ground.computeVertexNormals();
  if (open) ground.setIndex(cutOut(ground.index.array, p.array, core));
  const earth = surface(stage.material("matte", "#ffffff"), "grass"); earth.vertexColors = true;
  add(new Mesh(ground, earth));
  const water = surface(stage.material("metal", tone(COLOURS.water)), "water"); water.roughness = 0.18; water.metalness = 0.55;
  add(new Mesh(new CircleGeometry(L.lake.r * 1.3, 64).rotateX(-Math.PI / 2), water)).position.set(L.lake.x, floor + L.lake.level, L.lake.z);
  const m = new Matrix4(), q = new Quaternion(), at = new Vector3(), s = new Vector3(), spin = new Euler();
  const copies = (list, geometry, material, lay, tint) => {
    const mesh = add(new InstancedMesh(geometry, material, Math.max(1, list.length)));
    mesh.count = list.length;
    list.forEach((it, i) => { lay(it); mesh.setMatrixAt(i, m.compose(at, q, s)); if (tint) mesh.setColorAt(i, tint(it, i)); });
    return mesh;
  };
  const stand = (t, up, k = t.size) => { q.identity(); at.set(t.x, floor + t.y + up * t.size, t.z); s.setScalar(k); };
  const shade = (c0, i) => tone(c0).multiplyScalar(0.8 + (i % 7) * 0.065);
  const pines = L.trees.filter(t => t.kind === 0), leafy = L.trees.filter(t => t.kind === 1);
  copies(L.trees, new CylinderGeometry(0.09, 0.13, 0.7, 5), stage.material("matte", tone(COLOURS.trunk)), t => stand(t, 0.35));
  // a pine is two stacked cones; a broad tree is a lumpy ball
  copies(pines, new ConeGeometry(0.62, 1.2, 8), stage.material("matte", "#ffffff"), t => stand(t, 0.95), (t, i) => shade(COLOURS.pine, i));
  copies(pines, new ConeGeometry(0.45, 0.95, 8), stage.material("matte", "#ffffff"), t => stand(t, 1.55), (t, i) => shade(COLOURS.pine, i + 2));
  copies(leafy, new IcosahedronGeometry(0.65, 1), stage.material("matte", "#ffffff"), t => stand(t, 1.15), (t, i) => shade(COLOURS.leaf, i));
  copies(L.bushes, new IcosahedronGeometry(1, 0), stage.material("matte", "#ffffff"), b => { q.identity(); at.set(b.x, floor + b.y + b.size * 0.45, b.z); s.set(b.size, b.size * 0.75, b.size); }, (b, i) => shade(COLOURS.bush, i));
  copies(L.rocks, new DodecahedronGeometry(0.7), surface(stage.material("matte", tone(COLOURS.rock)), "gravel"), r => { q.setFromEuler(spin.set(r.turn, r.turn * 1.7, 0)); at.set(r.x, floor + r.y + r.size * 0.15, r.z); s.set(r.size, r.size * 0.7, r.size); });
  return { group, layout: L, grass, counts: { trees: L.trees.length, rocks: L.rocks.length, bushes: L.bushes.length, fields: L.fields.length, water: 1 } };
}
