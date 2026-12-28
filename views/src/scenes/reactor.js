// Reactor: the vault's last 30 days as a lit reactor pool, a model to turn in the hand. A note edited in that time is a fuel rod,
// taller the livelier it is. A stale note other notes still link to is a control rod, pushed deeper the more notes link to it.
// The four topics with the most edited notes are the four coolant loops; pick one to see only its rods.
//   data.nodes[]  age, recent, inlinks, cluster · data.clusters[] · data.quality.stale_days
//   onOpen(id) a note · onAction("graph") when nothing was edited and nothing is stale
import { Mesh, Group, BoxGeometry, CylinderGeometry, CircleGeometry, TorusGeometry, LatheGeometry, PlaneGeometry, PointLight, MeshBasicMaterial, ShaderMaterial, CanvasTexture, SRGBColorSpace, AdditiveBlending, Vector2, Vector3, Vector4, BackSide } from "three";
import { special, activityOf, staleOf, staleWords, topicName } from "../notes.js";
import { sparks, copies, span, mix, scrap } from "../models/parts.js";
import { cutaway, pipe, figure, round } from "../models/plant.js";
import { surface } from "../surfaces.js";
import { tag } from "../veil.js";
import { GLOW } from "../light.js";
import { plural, named } from "../text.js";
import { tooFew } from "./few.js";

export const WINDOW = 30, FUEL = 37, CONTROL = 12, LOOPS = 4, PITCH = 1.5, HOT = "#ef4444", COLD = "#3b82f6";
const PUMP = 11.6;   // how far out the coolant pumps stand
const YAW = 0.6, CUT = 2.1, TOP = 7.5, ROD = 5;   // the wedge cut out of the deck turns to face the viewer; TOP is the water's surface
const POOL = 8, DECK = 13.5, SLAB = 0.5;   // the pool's radius, the outer edge of the deck round it and how thick that is
const PINS = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [0.27 * Math.cos((i * Math.PI) / 3), 0.27 * Math.sin((i * Math.PI) / 3)])];   // the pins of one fuel bundle
const SUN = [Math.sin(YAW + 0.45) * 0.62, 0.78, Math.cos(YAW + 0.45) * 0.62];

// the middle of every cell of a hex lattice within `rings` of the centre, nearest first; `shift` moves to the gaps between cells
function lattice(rings, shift = []) {
  const out = [];
  for (let q = -rings - 1; q <= rings; q++) for (let r = -rings - 1; r <= rings; r++) for (const o of shift.length ? shift : [0]) {
    const a = q + o, b = r + o, x = PITCH * (a + b / 2), z = PITCH * b * 0.8660254;
    if (shift.length || Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= rings) out.push([x, z]);
  }
  return out.sort((p, q) => Math.hypot(...p) - Math.hypot(...q) || Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
}

// What the reactor holds. Pure (no GPU), so tests check it.
//   edited (notes edited in the 30 days) · wentStale (notes that went stale in them) · stale (every stale note)
//   fuel [{ id, cluster, heat (0 to 1), at: [x, z], h }] the liveliest first · control [{ id, cluster, links, depth (0 to 1), at: [x, z] }] the most linked first
//   loops [{ cluster, name, edited, share }] the topics with the most edited notes
export function reactorLayout(data) {
  const notes = data.nodes.filter(n => !special(n)), act = activityOf(data.nodes), isStale = staleOf(data), days = (data.quality && data.quality.stale_days) || 180;
  const byId = (p, q) => (p.id < q.id ? -1 : 1);
  const edited = notes.filter(n => (n.age || 0) <= WINDOW).sort((p, q) => act(q) - act(p) || byId(p, q));
  const stale = notes.filter(isStale), wentStale = stale.filter(n => n.age <= days + WINDOW);
  const cells = lattice(3), gaps = lattice(3, [1 / 3, 2 / 3]);
  const fuel = edited.slice(0, FUEL).map((n, i) => ({ id: n.id, cluster: n.cluster, heat: act(n), at: cells[i], h: 2.2 + 3.2 * act(n) }));
  const leaned = stale.filter(n => n.inlinks > 0).sort((p, q) => q.inlinks - p.inlinks || byId(p, q)), most = leaned.length ? leaned[0].inlinks : 1;
  const control = leaned.slice(0, CONTROL).map((n, i) => ({ id: n.id, cluster: n.cluster, links: n.inlinks, depth: 0.25 + 0.75 * (n.inlinks / most), at: gaps[i] }));
  const count = new Map();
  for (const n of edited) count.set(n.cluster, (count.get(n.cluster) || 0) + 1);
  const label = new Map(data.clusters.map(c => [c.id, topicName(c)]));
  const loops = [...count].sort((p, q) => q[1] - p[1] || p[0] - q[0]).slice(0, LOOPS).map(([cluster, n]) => ({ cluster, name: label.get(cluster) || `Topic ${cluster}`, edited: n, share: n / edited.length }));
  return { edited: edited.length, wentStale: wentStale.length, stale: stale.length, leaned: leaned.length, fuel, control, loops };
}

// The blue light. For each pixel the line of sight is followed through the water, and every rod adds light by how close that line
// passes to it: the glow spreads through the water the way it does round a real core, with nothing to march through.
// rods[i] is (x, z, height, strength).
const AT = "varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
const END = "#include <tonemapping_fragment>\n#include <colorspace_fragment>";
const WAVES = `float waves(vec2 p, float t) {
  float a = sin(p.x * 1.3 + t * 0.9 + 1.7 * sin(p.y * 0.8 - t * 0.5)), b = sin(p.y * 1.5 - t * 0.7 + 1.9 * sin(p.x * 0.7 + t * 0.4));
  return pow(max(1.0 - abs(a + b) * 0.5, 0.0), 5.0);
}`;
const WATER = `varying vec3 at; uniform float time; uniform vec4 rods[${FUEL}];
  void main() {
    vec3 d = normalize(at - cameraPosition), o = at;
    // how far the line of sight stays in the water: to the far wall or the floor
    float flat2 = max(dot(d.xz, d.xz), 1e-5), along = dot(o.xz, d.xz) / flat2;
    float far = -along + sqrt(max(0.0, along * along - (dot(o.xz, o.xz) - ${(POOL * POOL).toFixed(1)}) / flat2));
    if (d.y < -1e-4) far = min(far, -o.y / d.y);
    float glow = 0.0;
    for (int i = 0; i < ${FUEL}; i++) {
      vec4 r = rods[i];
      if (r.w <= 0.0) continue;
      float t = clamp(dot(r.xy - o.xz, d.xz) / flat2, 0.0, far), y = o.y + d.y * t;
      if (y < 0.0 || y > r.z) t = clamp(dot(vec3(r.x, clamp(y, 0.0, r.z), r.y) - o, d), 0.0, far);
      vec3 p = o + d * t, q = p - vec3(r.x, clamp(p.y, 0.0, r.z), r.y);
      float near = dot(q, q);
      glow += r.w * (0.09 * exp(-near * 5.0) + 0.02 / (1.0 + near * 0.9));
    }
    glow *= 0.96 + 0.04 * sin(time * 2.3 + at.x * 0.7 + at.z * 0.5);
    vec3 col = mix(vec3(0.0, 0.16, 0.85), vec3(0.3, 0.82, 1.0), smoothstep(0.25, 1.3, glow)) * glow * 0.75;
    gl_FragColor = vec4(col + vec3(0.0, 0.012, 0.03) * far / ${TOP.toFixed(1)}, 1.0);
    ${END}
  }`;
// the steel lining of the wall and floor: tiles, lit from the core, with the moving light the surface throws on them
const LINING = `varying vec3 at; uniform float time, heat;
  ${WAVES}
  void main() {
    bool floor_ = at.y < 0.02;
    vec2 uv = floor_ ? at.xz : vec2(atan(at.x, at.z) * ${POOL.toFixed(1)}, at.y);
    vec2 tile = abs(fract(uv / 1.25) - 0.5);
    float seam = 1.0 - 0.45 * smoothstep(0.46, 0.495, max(tile.x, tile.y));
    vec3 from_ = at - vec3(0.0, clamp(at.y, 0.3, 4.0), 0.0);
    float light = heat / (1.0 + dot(from_, from_) * 0.045), shimmer = waves(uv * 1.5, time);
    vec3 col = vec3(0.018, 0.03, 0.045) + vec3(0.04, 0.3, 0.85) * light * (0.55 + 1.3 * shimmer);
    gl_FragColor = vec4(col * seam, 1.0);
    ${END}
  }`;
// the surface: almost clear, catching the light of the hall where a ripple tips toward the viewer
const SURFACE = `varying vec3 at; uniform float time;
  ${WAVES}
  void main() {
    vec2 p = at.xz * 1.6;
    float e = 0.07, h = waves(p, time);
    vec3 n = normalize(vec3(h - waves(p + vec2(e, 0.0), time), e * 7.0, h - waves(p + vec2(0.0, e), time)));
    vec3 v = normalize(cameraPosition - at), back = reflect(-v, n);
    float glint = pow(max(0.0, dot(back, normalize(vec3(-0.35, 0.85, -0.4)))), 40.0), edge = pow(max(1.0 - max(0.0, v.y), 0.0), 3.0);
    gl_FragColor = vec4(vec3(0.55, 0.75, 1.0) * glint * 0.2 + vec3(0.02, 0.07, 0.14) * edge + vec3(0.02, 0.1, 0.22) * h * 0.1, 1.0);
    ${END}
  }`;

export const reactor = {
  id: "reactor", name: "Reactor", goal: "See what you worked on this month, and the old notes it still depends on.", hint: "The last 30 days as a reactor pool: edited notes are fuel, stale notes others link to are control rods",
  time: true, home: { yaw: YAW, pitch: 0.8, dist: 48, min: 14, max: 200, fill: 0.94 }, night: true, stage: { fog: [90, 300], ambient: 0.35, lit: true, sun: 1.6, toSun: SUN, around: 0.3, glow: GLOW },
  actions: ["graph"],
  build({ stage, frame, data, onOpen, onAction, theme, invalidate }) {
    const L = reactorLayout(data), byId = new Map(data.nodes.map(n => [n.id, n])), name = id => byId.get(id).name;
    if (!L.fuel.length && !L.control.length) return tooFew(frame, onAction, plural(data.nodes.length, "note"), [`The Reactor needs notes edited in the last ${WINDOW} days, or stale notes other notes link to.`, "Neither yet."]);
    let model = null, only = null, open = null, wheels = [], glow = [], moving = [];   // open: the deck, cut where the viewer stands
    const colour = c => theme.palette[(c || 0) % theme.palette.length];
    const stat = () => `${plural(L.edited, "note")} edited in ${WINDOW} days${L.edited > L.fuel.length ? `, ${L.fuel.length} drawn` : ""} · ${L.wentStale || "none"} went stale · ${L.leaned > L.control.length ? `${L.control.length} of ${L.leaned} control rods drawn` : plural(L.leaned, "control rod")}`;
    // where loop i stands: round the back of the hall, away from the opening view
    const bearing = i => YAW + Math.PI + (i - (L.loops.length - 1) / 2) * 1.0;
    const eye = new Vector3();
    // the opening follows the viewer, so the deck never stands between them and the rods
    function face() {
      if (!open) return;
      eye.copy(stage.camera.position); open.rotation.y = Math.atan2(eye.x, eye.z) - YAW;
    }
    // what lights the water: one entry for each rod shown
    const rods = Array.from({ length: FUEL }, () => new Vector4());
    const shader = (fragmentShader, uniforms, more = {}) => { const m = new ShaderMaterial({ vertexShader: AT, fragmentShader, uniforms: { time: { value: 0 }, ...uniforms }, ...more }); glow.push(m); return m; };
    const added = { transparent: true, depthWrite: false, blending: AdditiveBlending };
    // the readout by the opening: the stat line's numbers, one to a row
    const rows = () => [[L.edited, "edited", "#67e8f9"], [L.wentStale, "went stale", "#fbbf24"], [L.leaned, L.leaned === 1 ? "control rod" : "control rods", "#cbd5e1"]];
    function readout() {
      const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = 768; c.height = 432;
      g.fillStyle = "#071018"; g.fillRect(0, 0, 768, 432);
      rows().forEach(([n, what, colour], i) => {
        const y = 104 + i * 130;
        g.fillStyle = colour; g.font = "700 104px system-ui, sans-serif"; g.textAlign = "right"; g.fillText(String(n), 270, y);
        g.font = "500 62px system-ui, sans-serif"; g.textAlign = "left"; g.fillText(what, 306, y - 6);
      });
      const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
      const m = new MeshBasicMaterial({ map, toneMapped: false }); m.addEventListener("dispose", () => map.dispose());
      return m;
    }
    function draw() {
      if (model) scrap(stage.scene, model);
      model = new Group(); open = new Group(); model.add(open); wheels = []; glow = []; moving = [];
      const grey = "#3a4252", dark = "#59616f", dim = c => (only == null || only === c ? 0 : 0.86), fade = (c, by) => mix(c, "#10141d", by);
      const steel = c => stage.material("metal", c), paint = c => stage.material("hull", c), matte = c => stage.material("matte", c);
      const plates = (c, units) => surface(paint(c), "hull", { units, own: true }), concrete = (c, units) => surface(matte(c), "plaster", { units, own: true });
      const lay = (into, geo, mat, at = [0, 0, 0], turn = [0, 0, 0]) => { const o = new Mesh(geo, mat); o.position.set(...at); o.rotation.set(...turn); into.add(o); return o; };
      const rod = (n, r = 1) => new CylinderGeometry(r, r, 1, n), lathe = (points, sides = 32) => new LatheGeometry(points.map(p => new Vector2(p[0], p[1])), sides);
      const still = o => { o.traverse(x => { x.userData.backdrop = true; }); return o; };
      const wedge = { facing: YAW, cut: CUT }, arc = Math.PI * 2 - CUT, from = YAW + CUT / 2;

      // how warm the whole pool is: the rods shown, so picking a topic dims the lining too
      L.fuel.forEach((f, i) => rods[i].set(f.at[0], f.at[1], f.h, dim(f.cluster) ? 0 : 0.35 + 0.65 * f.heat));
      for (let i = L.fuel.length; i < FUEL; i++) rods[i].set(0, 0, 0, 0);
      const heat = { value: 0.12 + 0.55 * Math.min(1, rods.reduce((sum, r) => sum + r.w, 0) / 18) };

      // the pool: only the far side of its lining is drawn, so it is looked into from any side
      const lining = shader(LINING, { heat }, { side: BackSide });
      still(lay(model, new CylinderGeometry(POOL, POOL, TOP, 96, 1, true), lining, [0, TOP / 2, 0]));
      still(lay(model, new CircleGeometry(POOL, 96), shader(LINING, { heat }), [0, 0, 0], [-Math.PI / 2, 0, 0]));
      // the deck round it, cut open toward the viewer, with its rim, warning line and railing
      const ring = (r, w, h, y, mat) => still(open.add(cutaway([[r, y], [r + w, y], [r + w, y + h], [r, y + h]], { ...wedge, skin: mat, section: mat })).children.at(-1));
      ring(POOL, DECK - POOL, SLAB, TOP, concrete("#5b616c", 4));
      ring(POOL, 0.35, SLAB + 0.12, TOP, steel("#aeb8c8"));
      ring(POOL + 1.1, 0.22, SLAB + 0.02, TOP, matte("#e0a526"));
      const yellow = paint("#e0a526"), high = TOP + SLAB;
      for (const h of [0.55, 1.05]) ring(POOL + 0.6, 0.07, 0.07, high + h, yellow);
      const posts = Array.from({ length: 32 }, (_, i) => from + 0.01 + (i / 31) * (arc - 0.02));
      open.add(still(copies(rod(6), yellow, posts, (a, i, m) => { span(m, round(a, POOL + 0.64, high), round(a, POOL + 0.64, high + 1.1), 0.05); })));

      // the bridge over the back of the pool, where the crane's hoist stands
      const bridge = new Group(); bridge.rotation.y = YAW; open.add(bridge);
      lay(bridge, new BoxGeometry(2 * POOL + 3, 0.35, 1.5), paint(dark), [0, high + 0.2, -6.2]);
      for (const z of [-6.9, -5.5]) lay(bridge, new BoxGeometry(2 * POOL + 3, 0.08, 0.08), yellow, [0, high + 1.35, z]);
      for (let x = -POOL - 1.4; x <= POOL + 1.4; x += 2.35) for (const z of [-6.9, -5.5]) lay(bridge, rod(6, 0.05), yellow, [x, high + 0.85, z]);
      lay(bridge, new BoxGeometry(1.8, 0.8, 1.3), paint("#e0a526"), [3.4, high + 0.75, -6.2]);
      lay(bridge, rod(8, 0.05), steel("#cbd5e1"), [3.4, high - 1.2, -5.4]).scale.y = 3.4;
      still(bridge);

      // the core plate the rods stand in
      lay(model, new CylinderGeometry(5.75, 5.95, 0.3, 64), plates(dark, 1.4), [0, 0.15, 0]);
      // the fuel: seven pins to a bundle, held by grids, with a bright cap; taller and brighter the livelier the note
      const pins = L.fuel.flatMap(f => PINS.map(p => ({ f, p }))), grids = L.fuel.flatMap(f => [0.12, 0.5, 0.88].map(u => ({ f, u }))), of = list => list.map(x => (x.f || x).id);
      const shade = f => fade(mix(mix(grey, colour(f.cluster), 0.55 + 0.45 * f.heat), "#ffffff", 0.12 * f.heat), dim(f.cluster));
      model.add(tag(copies(rod(8, 0.115), paint("#ffffff"), pins, ({ f, p }, i, m) => { m.makeScale(1, f.h, 1).setPosition(f.at[0] + p[0], f.h / 2, f.at[1] + p[1]); return shade(f); }), of(pins)));
      model.add(tag(copies(rod(6, 0.46), paint("#ffffff"), grids, ({ f, u }, i, m) => { m.makeScale(1, 0.13, 1).setPosition(f.at[0], f.h * u, f.at[1]); return fade("#b9c2d0", dim(f.cluster)); }), of(grids)));
      model.add(tag(copies(rod(6, 0.4), stage.material("light", "#ffffff"), L.fuel, (f, i, m) => { m.makeScale(1, 0.16, 1).setPosition(f.at[0], f.h + 0.05, f.at[1]); return fade(mix(colour(f.cluster), "#e0fbff", 0.05 + 0.2 * f.heat), dim(f.cluster)); }), of(L.fuel)));
      const lamp = new PointLight("#38bdf8", 45, 34, 1.7); lamp.position.set(0, 4, 0); model.add(lamp);

      // the control rods: four thin fingers under a drive, which stands higher the less the rod is pushed in; a collar where each enters the water
      const low = c => TOP - ROD * c.depth, cid = L.control.map(c => c.id), ghost = c => fade("#c4ccd9", dim(c.cluster));
      const fingers = L.control.flatMap(c => [[0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]].map(p => ({ f: c, p })));
      model.add(tag(copies(rod(6, 0.065), steel("#ffffff"), fingers, ({ f: c, p }, i, m) => { span(m, [c.at[0] + p[0], low(c), c.at[1] + p[1]], [c.at[0] + p[0], low(c) + ROD + 1, c.at[1] + p[1]], 1); return ghost(c); }), of(fingers)));
      model.add(tag(copies(new BoxGeometry(0.62, 0.9, 0.62), paint("#ffffff"), L.control, (c, i, m) => { m.setPosition(c.at[0], low(c) + ROD + 1.3, c.at[1]); return fade("#8592a8", dim(c.cluster)); }), cid));
      model.add(tag(copies(rod(12, 0.17), stage.material("light", "#ffffff"), L.control, (c, i, m) => { m.makeScale(1, 0.14, 1).setPosition(c.at[0], low(c) + ROD + 1.82, c.at[1]); return fade("#ff5a4a", dim(c.cluster)); }), cid));
      model.add(tag(copies(new TorusGeometry(0.34, 0.08, 8, 18).rotateX(Math.PI / 2), steel("#ffffff"), L.control, (c, i, m) => { m.makeTranslation(c.at[0], TOP + 0.05, c.at[1]); return ghost(c); }), cid));

      // a coolant loop for each of the busiest topics, round the back: a pump on its own pier, a hot pipe out of the pool and a cold one back
      const legs = [];
      L.loops.forEach((lp, i) => {
        const a = bearing(i), f = dim(lp.cluster), w = 0.3 + 0.3 * lp.share, pump = round(a, PUMP, 0), tint = fade(mix(colour(lp.cluster), "#dfe5ee", 0.15), f), loop = new Group();
        model.add(loop);
        lay(loop, rod(16, 0.75), concrete("#4d535e", 3), [pump[0], high / 2, pump[2]]).scale.y = high;
        lay(loop, lathe([[0, 0], [1.25, 0], [1.25, 1.5], [0.85, 2.1], [0.55, 2.2], [0.55, 2.7], [0, 2.75]], 28), surface(paint(tint), "hull", { units: 2, own: true }), [pump[0], high, pump[2]]);
        const wheel = new Group(); wheel.position.set(pump[0], high + 2.95, pump[2]); loop.add(wheel); wheels.push({ object: wheel, speed: 1.5 + 5 * lp.share });   // busier topic, faster pump
        lay(wheel, new TorusGeometry(0.85, 0.1, 8, 28), steel(fade("#e2e8f0", f)), [0, 0, 0], [Math.PI / 2, 0, 0]);
        for (const b of [0, Math.PI / 3, (2 * Math.PI) / 3]) lay(wheel, new BoxGeometry(1.65, 0.1, 0.16), paint(fade("#e0a526", f)), [0, 0, 0], [0, b, 0]);
        const metal = steel(fade("#c3ccd9", f)), run = (points, c) => { const p = pipe(points, w, { skin: paint(fade(c, f)), metal }); loop.add(p.object); if (!f) legs.push(p); };
        run([round(a - 0.09, POOL - 0.4, 5.2), round(a - 0.09, POOL - 0.4, high + 0.7), round(a - 0.085, POOL + 1.2, high + 1.1), round(a - 0.04, PUMP - 1.1, high + 0.9)], HOT);
        run([round(a + 0.04, PUMP - 1.1, high + 0.5), round(a + 0.085, POOL + 1.2, high + 0.7), round(a + 0.09, POOL - 0.4, high + 0.3), round(a + 0.09, POOL - 0.4, 2.2)], COLD);
      });

      // two people for the size of it, one on the deck and one on the bridge, and the readout
      const who = { material: matte };
      const walker = figure(round(YAW - CUT / 2 - 0.35, 11.4, high), 1.6, { ...who, vest: "#f97316" }); walker.rotation.y = YAW - CUT / 2 - 0.35 + Math.PI; open.add(still(walker));
      const hoister = figure([1.9, high + 0.38, -6.2], 1.6, who); bridge.add(still(hoister));
      const board = new Group(); board.position.set(...round(YAW + CUT / 2 + 0.12, 12, high)); board.rotation.y = YAW + 0.35; open.add(board);
      lay(board, new BoxGeometry(4.7, 2.8, 0.3), paint("#2a3342"), [0, 2.1, 0]); lay(board, new PlaneGeometry(4.5, 2.53), readout(), [0, 2.1, 0.16]);
      for (const x of [-1.7, 1.7]) lay(board, new BoxGeometry(0.22, 0.8, 0.22), paint("#2a3342"), [x, 0.4, 0]);
      still(board);

      // the water itself, drawn over what stands in it, and its surface
      still(lay(model, new CylinderGeometry(POOL - 0.02, POOL - 0.02, TOP, 64), shader(WATER, { rods: { value: rods } }, added), [0, TOP / 2, 0])).renderOrder = 2;
      still(lay(model, new CircleGeometry(POOL, 96), shader(SURFACE, {}, added), [0, TOP + 0.01, 0], [-Math.PI / 2, 0, 0])).renderOrder = 3;

      // what moves: bubbles off the rods and light along the pipes
      const warm = L.fuel.filter(f => !dim(f.cluster)), bubbles = warm.flatMap(f => Array.from({ length: 1 + Math.round(3 * f.heat) }, (_, k) => ({ f, k })));
      if (bubbles.length) moving.push(sparks(bubbles.length, (i, t) => { const { f, k } = bubbles[i], u = (t * (0.12 + 0.03 * (i % 5)) + i * 0.37 + k * 0.21) % 1; return [f.at[0] + 0.3 * Math.sin(t * 1.4 + i * 2.1), f.h + u * (TOP - f.h - 0.1), f.at[1] + 0.3 * Math.cos(t * 1.1 + i * 1.3)]; }, { size: 1.6, color: "#bff3ff", opacity: 0.55 }));
      if (legs.length) moving.push(sparks(legs.length * 4, (i, t) => legs[i % legs.length].at((t * 0.2 + Math.floor(i / legs.length) / 4) % 1), { size: 3, color: "#fff1c2", opacity: 0.9 }));
      for (const f of moving) model.add(f.object);
      stage.scene.add(model);
      const labels = L.loops.map((lp, i) => ({ ...named(lp.name, 20, ` (${lp.edited})`), at: round(bearing(i), PUMP, TOP + 3.6), dy: -14, run: () => filter(lp.cluster), title: `Only ${lp.name}` }));
      for (const f of L.fuel.slice(0, 3)) labels.push({ note: f.id, ...named(name(f.id), 22), at: [f.at[0], f.h, f.at[1]], dy: -14, run: () => onOpen(f.id), title: `Open ${name(f.id)}` });
      if (L.control[0]) labels.push({ note: L.control[0].id, ...named(name(L.control[0].id), 22), at: [L.control[0].at[0], TOP - ROD * L.control[0].depth + ROD + 1.4, L.control[0].at[1]], dy: -14, color: theme.muted, run: () => onOpen(L.control[0].id), title: `Open ${name(L.control[0].id)}` });
      frame.labels(labels); frame.stat(stat()); face();
      const lp = only == null ? null : L.loops.find(x => x.cluster === only);
      frame.chip(lp ? `Only ${lp.name}` : null, () => filter(null));
    }
    function filter(cluster) { only = cluster === only ? null : cluster; draw(); invalidate(); }
    const out = [];
    out.push({ text: `${plural(L.edited, "note")} edited in the last ${WINDOW} days, and ${L.wentStale ? `${plural(L.wentStale, "note")} went stale in them` : "none went stale in them"}.`, ...(L.fuel[0] ? { label: "Open liveliest", run: () => onOpen(L.fuel[0].id) } : {}) });
    if (L.control[0]) out.push({ text: `${plural(L.leaned, "stale note")} still ${L.leaned === 1 ? "has" : "have"} notes linking to ${L.leaned === 1 ? "it" : "them"}. ${name(L.control[0].id)} has the most: ${plural(L.control[0].links, "note")} link to it.`, label: "Open note", run: () => onOpen(L.control[0].id) });
    if (L.loops[0]) out.push({ text: `${L.loops[0].name} had the most edits: ${L.loops[0].edited} of the ${L.edited}.`, label: "Only this topic", run: () => filter(L.loops[0].cluster) });
    frame.explain({
      plain: "Picture the pool of a reactor, seen from its walkway. Every note you edited this month is a fuel rod giving off heat. A note left untouched that others still link to is a control rod: the more notes link to it, the further it is pushed in.",
      about: `A fuel rod is a note edited in the last ${WINDOW} days, taller and brighter the livelier it is; the ${FUEL} liveliest are drawn, the liveliest in the middle. A control rod is a stale note that other notes still link to, pushed deeper the more notes link to it; the ${CONTROL} most linked are drawn. Each coolant loop is one of the ${LOOPS} topics with the most edited notes; its pipes are wider the bigger its share.`,
      legend: [{ color: theme.palette[0], text: `bright rod = a note edited in the last ${WINDOW} days, colour = topic` }, { color: mix(theme.fg, theme.bg, 0.25), text: `grey rod = a note others link to, ${staleWords(data)}` }, { color: HOT, text: "red pipe = one of the busiest topics, wider = more edits" }, { color: COLD, text: "blue pipe = the same topic, on its way back" }], insights: out,
    });
    frame.controls({ lines: ["Pick a rod to open its note, a pump to see only its topic"], buttons: [] });
    stage.sky({ top: "#04060c", haze: "#0e121c" });   // dark all round, so the glow has something to shine against
    draw();
    return {
      targets: () => [
        ...L.fuel.map(f => ({ at: [f.at[0], f.h * 0.6, f.at[1]], seen: [0.15, 0.6, 1].map(u => [f.at[0], f.h * u, f.at[1]]), r: 0.7, key: { kind: "note", id: f.id, tip: `${name(f.id)} · edited ${plural(byId.get(f.id).age || 0, "day")} ago` } })),
        ...L.control.map(c => ({ at: [c.at[0], TOP - ROD * c.depth + ROD + 1.4, c.at[1]], r: 0.6, key: { kind: "note", id: c.id, tip: `${name(c.id)} · stale · ${plural(c.links, "note")} link to it` } })),
        ...L.loops.map((lp, i) => ({ at: round(bearing(i), PUMP, TOP + SLAB + 1.2), r: 1.8, key: { kind: "loop", id: lp.cluster, tip: `${lp.name} · ${plural(lp.edited, "note")} edited · pick to see only this topic` } }))],
      click(key) { if (key.kind === "note") onOpen(key.id); else if (key.kind === "loop") filter(key.id); },
      update() {},
      frame: face,
      // the outline of the pool and its deck, so the opening view holds all of it
      keep: () => [0, TOP].flatMap(y => Array.from({ length: 16 }, (_, i) => round((i / 16) * Math.PI * 2, y ? DECK : POOL, y))).concat([[0, TOP + 5, 0]]),
      stat,
      today: () => (L.control[0] ? { text: `${name(L.control[0].id)} is stale and ${plural(L.control[0].links, "note")} link to it.`, label: "Open note", run: () => onOpen(L.control[0].id) } : null),
      api: {
        layout: () => L, filter, only: () => only, board: () => rows().map(([n, what]) => `${n} ${what}`), pumps: () => wheels.map(w => w.speed),
        // how far the middle of the deck's opening is from the viewer's side
        pool: () => { const c = stage.camera.position, off = YAW + open.rotation.y - Math.atan2(c.x, c.z); return { off: Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) }; },
        water: () => rods.filter(r => r.w > 0).length,
      },
      tick(t, dt) { for (const f of moving) f.tick(t); for (const g of glow) g.uniforms.time.value = t; for (const w of wheels) w.object.rotation.y += dt * w.speed; },
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
