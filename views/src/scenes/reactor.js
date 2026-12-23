// Reactor: the vault's last 30 days as a reactor cut open, a model to turn in the hand. A note edited in that time is a fuel rod,
// taller the livelier it is. A stale note other notes still link to is a control rod, pushed deeper the more notes link to it.
// The four topics with the most edited notes are the four coolant loops; pick one to see only its rods.
//   data.nodes[]  age, recent, inlinks, cluster · data.clusters[] · data.quality.stale_days
//   onOpen(id) a note · onAction("graph") when nothing was edited and nothing is stale
import { Mesh, Group, BoxGeometry, CylinderGeometry, SphereGeometry, CircleGeometry, RingGeometry, TorusGeometry, LatheGeometry, PlaneGeometry, PointLight, MeshBasicMaterial, ShaderMaterial, CanvasTexture, SRGBColorSpace, AdditiveBlending, Vector2, Vector3 } from "three";
import { special, activityOf, staleOf, staleWords, topicName } from "../notes.js";
import { sparks, copies, span, mix, scrap } from "../models/parts.js";
import { cutaway, pipe, figure, round } from "../models/plant.js";
import { surface } from "../surfaces.js";
import { tag } from "../veil.js";
import { plural, clip } from "../text.js";
import { tooFew } from "./few.js";

export const WINDOW = 30, FUEL = 37, CONTROL = 12, LOOPS = 4, PITCH = 1.5, HOT = "#ef4444", COLD = "#3b82f6";
const YAW = 0.6, CUT = 2.1, TOP = 7.2, ROD = 5;   // the wedge cut out of the hall and the vessel turns to face the viewer; TOP is the water's surface
const WALL = 11, CROWN = 19.4, GEN = 13.3;   // where the hall's wall meets its dome, the top of the dome, and how far out the steam generators stand
const FLOOR = -5, HALL = 18, THICK = 1.3, WALK = 8.6, RAIL = 15, ROOF_OFF = 0.62;   // the hall: its floor, the inside of its wall and how thick that is, the walkway and the crane's rail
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

export const reactor = {
  id: "reactor", name: "Reactor", goal: "See what you worked on this month, and the old notes it still depends on.", hint: "The last 30 days as a reactor: edited notes are fuel, stale notes others link to are control rods",
  time: true, home: { yaw: YAW, pitch: 0.4, dist: 62, min: 10, max: 200, fill: 0.94 }, night: true, stage: { fog: [90, 300], ambient: 0.35, lit: true, sun: 2.1, toSun: SUN, around: 0.38, glow: { strength: 0.4, radius: 0.5, threshold: 0.9 } },
  actions: ["graph"],
  build({ stage, frame, data, onOpen, onAction, theme, invalidate }) {
    const L = reactorLayout(data), byId = new Map(data.nodes.map(n => [n.id, n])), name = id => byId.get(id).name;
    if (!L.fuel.length && !L.control.length) return tooFew(frame, onAction, plural(data.nodes.length, "note"), [`The Reactor needs notes edited in the last ${WINDOW} days, or stale notes other notes link to.`, "Neither yet."]);
    let model = null, only = null, open = null, roof = null, wheels = [], glow = [], moving = [];   // open: what turns to face the viewer
    const colour = c => theme.palette[(c || 0) % theme.palette.length];
    const stat = () => `${plural(L.edited, "note")} edited in ${WINDOW} days${L.edited > L.fuel.length ? `, ${L.fuel.length} drawn` : ""} · ${L.wentStale || "none"} went stale · ${L.leaned > L.control.length ? `${L.control.length} of ${L.leaned} control rods drawn` : plural(L.leaned, "control rod")}`;
    // where loop i stands: round the back of the hall, away from the opening view
    const bearing = i => YAW + Math.PI + (i - (L.loops.length - 1) / 2) * 1.0;
    const eye = new Vector3();
    // the opening follows the viewer, so no wall ever stands between them and the rods
    // the roof comes off when the camera looks down on the hall (a phone's opening view), or it would cover what is inside
    function face() {
      if (!open) return;
      eye.copy(stage.camera.position); open.rotation.y = Math.atan2(eye.x, eye.z) - YAW;
      roof.visible = Math.atan2(eye.y - stage.centre.y, Math.hypot(eye.x - stage.centre.x, eye.z - stage.centre.z)) < ROOF_OFF;
    }
    // light in the water: brightest round the liveliest rods, with ripples running over it
    const rods = Array.from({ length: FUEL }, () => new Vector3());
    const lit = (strength, ripple) => new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, rods: { value: rods }, strength: { value: strength }, ripple: { value: ripple } },
      vertexShader: "varying vec2 at; void main() { at = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 at; uniform float time, strength, ripple; uniform vec3 rods[${FUEL}];
        void main() {
          float heat = 0.0;
          for (int i = 0; i < ${FUEL}; i++) { vec2 d = at - rods[i].xy; heat += rods[i].z * exp(-dot(d, d) * 0.9); }
          vec2 p = at * 2.1; float a = sin(p.x * 1.3 + time * 0.9 + 1.7 * sin(p.y * 0.8 - time * 0.5)), b = sin(p.y * 1.5 - time * 0.7 + 1.9 * sin(p.x * 0.7 + time * 0.4));
          float wave = pow(1.0 - abs(a + b) * 0.5, 5.0);
          gl_FragColor = vec4(mix(vec3(0.02, 0.22, 0.75), vec3(0.25, 0.8, 1.0), min(1.0, heat * 0.55)) * (0.1 + 0.8 * heat) * strength * (1.0 - ripple + ripple * (0.55 + 1.5 * wave)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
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
      const wedge = { facing: YAW, cut: CUT }, arc = Math.PI * 2 - CUT;

      // the hall: a slab, and a thick concrete shell with a steel lining. The shell is a backdrop: its opening faces the viewer
      lay(model, new CylinderGeometry(HALL + THICK + 0.7, HALL + THICK + 1.1, 1.1, 96), concrete("#6d727c", 5), [0, FLOOR - 0.55, 0]);
      const dome = (r, top) => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI / 2; return [r * Math.cos(a), WALL + (top - WALL) * Math.sin(a)]; });
      const skin = concrete("#7d828c", 7), section = concrete("#c9b79a", 2.4);
      const wall = cutaway([[HALL, FLOOR], [HALL + THICK, FLOOR], [HALL + THICK, WALL], [HALL, WALL]], { ...wedge, skin, section });
      roof = cutaway([...dome(HALL + THICK, CROWN), ...dome(HALL, CROWN - THICK).reverse()], { ...wedge, skin, section });
      for (const part of [wall, roof]) { open.add(part); part.traverse(o => { o.userData.backdrop = true; }); }
      // hoops of light on the lining, and a painted line on the floor round the vessel
      for (const y of [2.2, WALL]) lay(open, new TorusGeometry(HALL - 0.12, 0.06, 6, 96, arc), new MeshBasicMaterial({ color: "#8fd3ff" }), [0, y, 0], [Math.PI / 2, 0, Math.PI / 2 - YAW - CUT / 2 - arc]).userData.backdrop = true;
      lay(model, new RingGeometry(8.6, 8.85, 72), matte("#e0a526"), [0, FLOOR + 0.02, 0], [-Math.PI / 2, 0, 0]);

      // the walkway round the wall, its rails and posts, a ladder up to it, and the crane on its own rail
      const ring = (r, w, h, y, mat) => { const g = cutaway([[r, y], [r + w, y], [r + w, y + h], [r, y + h]], { ...wedge, skin: mat, section: mat }); g.traverse(o => { o.userData.backdrop = true; }); open.add(g); };
      ring(16, 2, 0.16, WALK, paint("#6b7484")); ring(HALL - 0.5, 0.5, 0.5, RAIL - 4.5, steel("#7a8496"));
      const yellow = paint("#e0a526"), from = YAW + CUT / 2;
      for (const h of [0.55, 1.05]) ring(16.03, 0.07, 0.07, WALK + h, yellow);
      const posts = Array.from({ length: 36 }, (_, i) => from + 0.01 + (i / 35) * (arc - 0.02));
      open.add(Object.assign(copies(rod(6), yellow, posts, (a, i, m) => { span(m, round(a, 16.07, WALK), round(a, 16.07, WALK + 1.1), 0.045); }), { userData: { backdrop: true } }));
      const at = from + 0.32, side = [Math.cos(at) * 0.35, 0, -Math.sin(at) * 0.35], off = (p, s) => [p[0] + side[0] * s, p[1], p[2] + side[2] * s];
      const rungs = [...[-1, 1].map(s => [off(round(at, 15.9, FLOOR), s), off(round(at, 15.9, WALK + 1.1), s)]), ...Array.from({ length: 30 }, (_, i) => { const y = FLOOR + 0.3 + i * 0.45; return [off(round(at, 15.9, y), -1), off(round(at, 15.9, y), 1)]; })];
      open.add(Object.assign(copies(rod(6), steel("#aab3c2"), rungs, (r, i, m) => { span(m, r[0], r[1], 0.05); }), { userData: { backdrop: true } }));

      // the crane: a bridge of two girders across the hall, high over the rods, a trolley and its hook
      const crane = new Group(), high = RAIL - 0.6; crane.rotation.y = YAW; open.add(crane);   // it turns with the opening, so it always stands behind the rods
      for (const z of [-7.6, -6]) lay(crane, new BoxGeometry(2 * Math.sqrt(HALL * HALL - 58) - 0.8, 0.8, 0.35), paint("#e0a526"), [0, high - 3.4, z]);
      lay(crane, new BoxGeometry(2.4, 0.7, 2.3), paint(dark), [4.6, high - 2.7, -6.8]);
      lay(crane, rod(8, 0.05), steel("#cbd5e1"), [4.6, high - 4.6, -6.8]).scale.y = 3; lay(crane, new TorusGeometry(0.3, 0.09, 8, 18, 4.6), steel("#cbd5e1"), [4.6, high - 6.3, -6.8]);
      crane.traverse(o => { o.userData.backdrop = true; });

      // the vessel: a thick steel wall and bowl with the same opening, a bolted flange, legs under it
      const bowl = (r, deep) => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI / 2; return [r * Math.sin(a), -1.4 - deep * Math.cos(a)]; });
      const vessel = cutaway([...bowl(6.75, 3.1), [6.75, 7], [7.3, 7.1], [7.3, 8], [6, 8], ...bowl(6, 2.4).reverse()], { ...wedge, skin: plates("#8b95a6", 2.2), section: paint("#d3dae6") });
      open.add(vessel); vessel.traverse(o => { o.userData.backdrop = true; });
      open.add(Object.assign(copies(rod(6), steel("#dbe2ee"), Array.from({ length: 30 }, (_, i) => from + 0.06 + (i / 29) * (arc - 0.12)), (a, i, m) => { span(m, round(a, 7.02, 8), round(a, 7.02, 8.35), 0.13); }), { userData: { backdrop: true } }));
      model.add(copies(rod(10), concrete("#6d727c", 3), Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2), (a, i, m) => { span(m, round(a, 5.2, FLOOR), round(a, 5.2, -2.6), 0.5); }));
      lay(model, new CylinderGeometry(5.95, 5.95, 0.35, 64), plates(dark, 1.4), [0, -0.2, 0]);

      // the fuel: seven pins to a bundle, held by grids, with a bright cap; taller and brighter the livelier the note
      L.fuel.forEach((f, i) => rods[i].set(f.at[0], f.at[1], (0.25 + 0.75 * f.heat) * (1 - dim(f.cluster))));
      for (let i = L.fuel.length; i < FUEL; i++) rods[i].set(0, 0, 0);
      const pins = L.fuel.flatMap(f => PINS.map(p => ({ f, p }))), grids = L.fuel.flatMap(f => [0.12, 0.5, 0.88].map(u => ({ f, u }))), of = list => list.map(x => (x.f || x).id);
      const shade = f => fade(mix(mix(grey, colour(f.cluster), 0.55 + 0.45 * f.heat), "#ffffff", 0.12 * f.heat), dim(f.cluster));
      model.add(tag(copies(rod(8, 0.115), paint("#ffffff"), pins, ({ f, p }, i, m) => { m.makeScale(1, f.h, 1).setPosition(f.at[0] + p[0], f.h / 2, f.at[1] + p[1]); return shade(f); }), of(pins)));
      model.add(tag(copies(rod(6, 0.46), paint("#ffffff"), grids, ({ f, u }, i, m) => { m.makeScale(1, 0.13, 1).setPosition(f.at[0], f.h * u, f.at[1]); return fade("#b9c2d0", dim(f.cluster)); }), of(grids)));
      model.add(tag(copies(rod(6, 0.4), stage.material("light", "#ffffff"), L.fuel, (f, i, m) => { m.makeScale(1, 0.16, 1).setPosition(f.at[0], f.h + 0.05, f.at[1]); return fade(mix(colour(f.cluster), "#e0fbff", 0.35 + 0.6 * f.heat), dim(f.cluster)); }), of(L.fuel)));
      // the light each bundle gives the water round it
      model.add(Object.assign(tag(copies(rod(14, 0.66), new MeshBasicMaterial({ color: "#ffffff", transparent: true, blending: AdditiveBlending, depthWrite: false }), L.fuel, (f, i, m) => { m.makeScale(1, f.h + 0.5, 1).setPosition(f.at[0], f.h / 2 + 0.2, f.at[1]); return mix("#000000", "#1489ff", (0.05 + 0.2 * f.heat) * (1 - dim(f.cluster))); }), of(L.fuel)), {}));
      // the water: its surface, and the same light on the plate under the rods
      for (const [y, strength, ripple] of [[TOP, 0.16, 0.8], [0, 0.7, 0.35]]) { const m = lit(strength, ripple); glow.push(m); const o = lay(model, new CircleGeometry(5.95, 64), m, [0, y, 0], [-Math.PI / 2, 0, 0]); o.userData.backdrop = true; }
      const lamp = new PointLight("#38bdf8", 45, 34, 1.7); lamp.position.set(0, 4, 0); model.add(lamp);

      // the control rods: four thin fingers under a drive, which stands higher the less the rod is pushed in; a collar where each enters the water
      const low = c => TOP - ROD * c.depth, cid = L.control.map(c => c.id), ghost = c => fade("#c4ccd9", dim(c.cluster));
      const fingers = L.control.flatMap(c => [[0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]].map(p => ({ f: c, p })));
      model.add(tag(copies(rod(6, 0.065), steel("#ffffff"), fingers, ({ f: c, p }, i, m) => { span(m, [c.at[0] + p[0], low(c), c.at[1] + p[1]], [c.at[0] + p[0], low(c) + ROD + 1, c.at[1] + p[1]], 1); return ghost(c); }), of(fingers)));
      model.add(tag(copies(new BoxGeometry(0.62, 0.9, 0.62), paint("#ffffff"), L.control, (c, i, m) => { m.setPosition(c.at[0], low(c) + ROD + 1.3, c.at[1]); return fade("#8592a8", dim(c.cluster)); }), cid));
      model.add(tag(copies(rod(12, 0.17), stage.material("light", "#ffffff"), L.control, (c, i, m) => { m.makeScale(1, 0.14, 1).setPosition(c.at[0], low(c) + ROD + 1.82, c.at[1]); return fade("#ff5a4a", dim(c.cluster)); }), cid));
      model.add(tag(copies(new TorusGeometry(0.34, 0.08, 8, 18).rotateX(Math.PI / 2), steel("#ffffff"), L.control, (c, i, m) => { m.makeTranslation(c.at[0], TOP + 0.05, c.at[1]); return ghost(c); }), cid));

      // a coolant loop for each of the busiest topics: a steam generator, a pump that turns, a hot leg out and a cold leg back
      const legs = [];
      L.loops.forEach((lp, i) => {
        const a = bearing(i), w = 0.3 + 0.42 * lp.share, f = dim(lp.cluster), gen = round(a, GEN, 0), pump = round(a + 0.36, 9.9, 0), tint = fade(mix(colour(lp.cluster), "#dfe5ee", 0.18), f), loop = new Group();
        model.add(loop);
        lay(loop, lathe([[0, -3.4], [0.9, -3.2], [1.4, -2.4], [1.4, 2.6], [1.95, 4], [1.95, 6.6], [1.75, 7.4], [1.1, 8], [0.42, 8.25], [0.42, 8.9], [0, 8.9]]), surface(paint(tint), "hull", { units: 2.4, own: true }), [gen[0], 0, gen[2]]);
        for (const y of [-2.3, 2.5, 4.1, 6.5]) lay(loop, new TorusGeometry(y > 3 ? 1.96 : 1.42, 0.09, 8, 32), steel(fade("#cbd5e1", f)), [gen[0], y, gen[2]], [Math.PI / 2, 0, 0]);
        loop.add(copies(rod(8), paint(fade(dark, f)), [0, 1, 2, 3].map(k => a + Math.PI / 4 + (k * Math.PI) / 2), (b, k, m) => { const p = round(b, 1.25, 0); span(m, [gen[0] + p[0], FLOOR, gen[2] + p[2]], [gen[0] + p[0], -1.8, gen[2] + p[2]], 0.14); }));
        lay(loop, lathe([[0, -1.1], [0.7, -1.05], [1.15, -0.5], [1.15, 0.3], [0.7, 0.8], [0.62, 1.2], [0.95, 1.3], [0.95, 3.3], [0, 3.35]], 24), paint(fade("#7f8ca3", f)), [pump[0], 0, pump[2]]);
        lay(loop, rod(10, 0.3), paint(fade(dark, f)), [pump[0], -3, pump[2]]).scale.y = 4;
        const wheel = new Group(); wheel.position.set(pump[0], 3.65, pump[2]); loop.add(wheel); wheels.push({ object: wheel, speed: 1.5 + 5 * lp.share });   // busier topic, faster pump
        lay(wheel, new TorusGeometry(0.78, 0.1, 8, 28), steel(fade("#e2e8f0", f)), [0, 0, 0], [Math.PI / 2, 0, 0]);
        for (const b of [0, Math.PI / 3, (2 * Math.PI) / 3]) lay(wheel, new BoxGeometry(1.5, 0.1, 0.16), paint(fade("#e0a526", f)), [0, 0, 0], [0, b, 0]);
        const bend = (p, y) => [p[0], y, p[2]], metal = steel(fade("#c3ccd9", f)), run = (points, c) => { const p = pipe(points, w, { skin: paint(fade(c, f)), metal }); loop.add(p.object); if (!f) legs.push(p); };
        run([round(a - 0.12, 6.7, 5), round(a - 0.1, 8.6, 5), round(a - 0.06, 10.6, 3.6), round(a - 0.03, GEN - 1.3, 1.4)], HOT);
        run([round(a + 0.03, GEN - 1.3, -1.6), round(a + 0.18, 11.6, -2.3), bend(round(a + 0.3, 10.4, 0), -1.9), bend(pump, -0.9)], COLD);
        run([round(a + 0.36, 9.2, 0.1), round(a + 0.36, 8.3, 0.8), round(a + 0.36, 7.6, 2.4), round(a + 0.36, 6.7, 3)], COLD);
      });

      // two people for the size of it, one on the floor and one on the walkway, and the readout
      const who = { material: matte };
      const walker = figure(round(YAW - CUT / 2 - 0.5, 16.9, WALK + 0.16), 1.6, who); walker.rotation.y = YAW - CUT / 2 - 0.5 + Math.PI; walker.traverse(o => { o.userData.backdrop = true; }); open.add(walker);
      const stood = figure(round(YAW - 0.62, 12.4, FLOOR), 1.6, { ...who, vest: "#f97316" }); stood.rotation.y = YAW - 0.62 + Math.PI; model.add(stood);
      const board = new Group(); board.position.set(...round(YAW + 0.72, 14.6, FLOOR)); board.rotation.y = YAW; open.add(board);
      lay(board, new BoxGeometry(6.7, 3.9, 0.35), paint("#2a3342"), [0, 3, 0]); lay(board, new PlaneGeometry(6.4, 3.6), readout(), [0, 3, 0.19]);
      for (const x of [-2.4, 2.4]) lay(board, new BoxGeometry(0.3, 1.2, 0.3), paint("#2a3342"), [x, 0.6, 0]);
      board.traverse(o => { o.userData.backdrop = true; });

      // what moves: bubbles off the rods, steam off the generators (more for a busier topic), light along the pipes
      const warm = L.fuel.filter(f => !dim(f.cluster)), bubbles = warm.flatMap(f => Array.from({ length: 1 + Math.round(3 * f.heat) }, (_, k) => ({ f, k })));
      if (bubbles.length) moving.push(sparks(bubbles.length, (i, t) => { const { f, k } = bubbles[i], u = (t * (0.12 + 0.03 * (i % 5)) + i * 0.37 + k * 0.21) % 1; return [f.at[0] + 0.5 * Math.sin(t * 1.4 + i * 2.1), f.h * 0.3 + u * (TOP - f.h * 0.3), f.at[1] + 0.5 * Math.cos(t * 1.7 + i)]; }, { size: 1.6, color: "#bfe9ff", opacity: 0.6 }));
      const puffs = L.loops.flatMap((lp, i) => (dim(lp.cluster) ? [] : Array.from({ length: 5 + Math.round(26 * lp.share) }, (_, k) => ({ g: round(bearing(i), GEN, 9), k }))));
      if (puffs.length) moving.push(sparks(puffs.length, (i, t) => { const { g, k } = puffs[i], u = (t * 0.13 + k * 0.6180) % 1; return [g[0] + 0.9 * u * Math.sin(k * 2.3 + u * 3), g[1] + u * 3.6, g[2] + 0.9 * u * Math.cos(k * 1.7 + u * 3)]; }, { size: 9, color: "#cbd5e1", opacity: 0.1 }));
      if (legs.length) moving.push(sparks(legs.length * 4, (i, t) => legs[i % legs.length].at((t * 0.2 + Math.floor(i / legs.length) / 4) % 1), { size: 3, color: "#fff1c2", opacity: 0.9 }));
      for (const f of moving) model.add(f.object);
      stage.scene.add(model);
      const labels = L.loops.map((lp, i) => ({ text: `${clip(lp.name, 20)} (${lp.edited})`, at: round(bearing(i), GEN, 9), dy: -14, run: () => filter(lp.cluster), title: `Only ${lp.name}` }));
      for (const f of L.fuel.slice(0, 3)) labels.push({ note: f.id, text: clip(name(f.id), 22), at: [f.at[0], f.h, f.at[1]], dy: -14, run: () => onOpen(f.id), title: `Open ${name(f.id)}` });
      if (L.control[0]) labels.push({ note: L.control[0].id, text: clip(name(L.control[0].id), 22), at: [L.control[0].at[0], TOP + ROD + 1.4, L.control[0].at[1]], dy: -14, color: theme.muted, run: () => onOpen(L.control[0].id), title: `Open ${name(L.control[0].id)}` });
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
      plain: "Picture a reactor. Every note you edited this month is a fuel rod giving off heat. A note left untouched that others still link to is a control rod: the more notes link to it, the further it is pushed in.",
      about: `A fuel rod is a note edited in the last ${WINDOW} days, taller and brighter the livelier it is; the ${FUEL} liveliest are drawn, the liveliest in the middle. A control rod is a stale note that other notes still link to, pushed deeper the more notes link to it; the ${CONTROL} most linked are drawn. Each coolant loop is one of the ${LOOPS} topics with the most edited notes; its pipes are wider the bigger its share.`,
      legend: [{ color: theme.palette[0], text: `bright rod = a note edited in the last ${WINDOW} days, colour = topic` }, { color: mix(theme.fg, theme.bg, 0.25), text: `grey rod = a note others link to, ${staleWords(data)}` }, { color: HOT, text: "red pipe = one of the busiest topics, wider = more edits" }, { color: COLD, text: "blue pipe = the same topic, on its way back" }], insights: out,
    });
    frame.controls({ lines: ["Pick a rod to open its note, a loop to see only its topic"], buttons: [] });
    stage.sky({ top: "#04060c", haze: "#0e121c" });   // dark all round, so the glow has something to shine against
    draw();
    return {
      targets: () => [
        ...L.fuel.map(f => ({ at: [f.at[0], f.h * 0.6, f.at[1]], seen: [0.15, 0.6, 1].map(u => [f.at[0], f.h * u, f.at[1]]), r: 0.7, key: { kind: "note", id: f.id, tip: `${name(f.id)} · edited ${plural(byId.get(f.id).age || 0, "day")} ago` } })),
        ...L.control.map(c => ({ at: [c.at[0], TOP - ROD * c.depth + ROD + 1.4, c.at[1]], r: 0.6, key: { kind: "note", id: c.id, tip: `${name(c.id)} · stale · ${plural(c.links, "note")} link to it` } })),
        ...L.loops.map((lp, i) => ({ at: round(bearing(i), GEN, 4), r: 2.4, key: { kind: "loop", id: lp.cluster, tip: `${lp.name} · ${plural(lp.edited, "note")} edited · pick to see only this topic` } }))],
      click(key) { if (key.kind === "note") onOpen(key.id); else if (key.kind === "loop") filter(key.id); },
      update() {},
      frame: face,
      // the outline of the hall, so the opening view holds all of it
      keep: () => [FLOOR, WALL].flatMap(y => Array.from({ length: 16 }, (_, i) => round((i / 16) * Math.PI * 2, HALL + THICK, y))).concat([[0, CROWN, 0]]),
      stat,
      today: () => (L.control[0] ? { text: `${name(L.control[0].id)} is stale and ${plural(L.control[0].links, "note")} link to it.`, label: "Open note", run: () => onOpen(L.control[0].id) } : null),
      api: {
        layout: () => L, filter, only: () => only, board: () => rows().map(([n, what]) => `${n} ${what}`), pumps: () => wheels.map(w => w.speed),
        // the hall as it stands: how far the middle of its opening is from the viewer's side, and whether the roof is on
        hall: () => { const c = stage.camera.position, off = YAW + open.rotation.y - Math.atan2(c.x, c.z); return { off: Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), roof: roof.visible }; },
      },
      tick(t, dt) { for (const f of moving) f.tick(t); for (const g of glow) g.uniforms.time.value = t; for (const w of wheels) w.object.rotation.y += dt * w.speed; },
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
