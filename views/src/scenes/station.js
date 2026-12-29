// Station: one topic as a twin-ring space station, a model to turn in the hand. The hub is the topic's map (or, with no map, its
// most relied-on note). A note the hub links with is a module docked on the front ring, with a spoke to the hub. A note that links
// only with other notes of the topic sits on the second ring, with a strut to the docked module it links with. A note that links
// with nothing in its topic is a rock adrift outside. The rings turn slowly round the hub; a shuttle flies to the note that is picked.
//   data.nodes[], data.clusters[], data.links (kinds "link" and "moc")
//   inputs.selected  the host's selected note: the station shown is that note's topic
//   onOpen(id) a note · onAction("graph") when the vault has no notes of its own
import { Mesh, Group, BoxGeometry, CylinderGeometry, CircleGeometry, RingGeometry, SphereGeometry, TorusGeometry, LatheGeometry, IcosahedronGeometry, MeshBasicMaterial, Vector2, Vector3, Matrix4, Quaternion, DoubleSide } from "three";
import { adjacency } from "../network.js";
import { districtsOf, scatter } from "../districts.js";
import { importanceOf, activityOf, staleOf, staleWords, hash } from "../notes.js";
import { sparks, copies, span, mix, scrap } from "../models/parts.js";
import { planet, sunDisc } from "../models/planet.js";
import { solarWing, radiator } from "../models/orbital.js";
import { surface } from "../surfaces.js";
import { plural, clip, named } from "../text.js";
import { tooFew } from "./few.js";
import { tag } from "../veil.js";

export const RING = 9, GAP = 1.8, PER_RING = 48, ROCKS = 40, ACTIVE = "#fbbf24", FLANGE = 2.1;
const TUBE = 0.42, SUN = [-0.5, 0.36, 0.8], SPIN = 0.018, FLIGHT = 3.2;   // the ring's own thickness · where the light comes from · the rings' turn (radians a second) · seconds the shuttle takes
const turned = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z], apart = (a, b) => { const d = (((a - b) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; return d; };

// A module stands on its ring, pointing away from the hub: how wide and long it is, and the middle of it. n modules share the ring,
// so on a full ring none is wider than its place.
const stood = (m, n) => { const wide = Math.min(1.05 * m.size, 0.86 * 2 * RING * Math.sin(Math.PI / Math.max(n, 3))), long = 0.7 + 1.15 * m.size; return { ...m, wide, long, mid: turned(RING + long / 2, m.a, m.at[2]), end: turned(RING + long + 0.5, m.a, m.at[2]) }; };

const glow = m => (m.state === "active" ? "#ffd98a" : m.state === "stale" ? "#0c0f15" : "#7fa0c8");   // warm light means edited or named lately, and nothing else on the station is lit warm

// The strut from a second-ring module to the docked one it links with, as points: it follows the inside of the rings and bows
// inwards the further it goes, never as far as the hub.
export function strutPath(m, to, steps = 12) {
  const d = apart(to.a, m.a), bow = 3.6 * Math.sin(Math.abs(d) / 2), r = RING - TUBE;
  return Array.from({ length: steps + 1 }, (_, i) => { const f = i / steps; return turned(r - bow * 4 * f * (1 - f), m.a + d * f, m.at[2] + (to.at[2] - m.at[2]) * f); });
}

// Who is where, for the topic `cluster` (the biggest topic when that one isn't there). Pure (no GPU), so tests check it.
//   topics [{ cluster, name }] · index · name · core { id, name, map }
//   docked, second, adrift: the notes shown, each { id, at: [x, y, z], state: "active" | "steady" | "stale", size }; one on a ring has
//   `a` (its angle), `wide`, `long` and `mid` (its middle); a second-ring one has `anchor` (the docked note it links with, or null) · counts { docked, second, adrift } in all
export function stationLayout(data, cluster) {
  const topics = districtsOf(data, { linkedOnly: false });
  if (!topics.length) return { topics: [], core: null };
  const index = Math.max(0, topics.findIndex(t => t.cluster === cluster)), d = topics[index];
  const { adj } = adjacency(data.nodes, data.links, { hubs: true }), imp = importanceOf(data.nodes), act = activityOf(data.nodes), stale = staleOf(data);
  const core = d.moc || d.notes[0], rest = d.notes.filter(n => n !== core), inTopic = new Set(rest.map(n => n.id)), near = adj.get(core.id) || new Set();
  const part = n => ({ id: n.id, state: stale(n) ? "stale" : act(n) > 0.35 ? "active" : "steady", size: 0.7 + 0.6 * Math.sqrt(Math.max(0, imp(n))) });
  const all = { docked: [], second: [], adrift: [] };
  for (const n of rest) (near.has(n.id) ? all.docked : [...(adj.get(n.id) || [])].some(id => inTopic.has(id)) ? all.second : all.adrift).push(n);
  const docked = all.docked.slice(0, PER_RING).map((n, i, list) => { const a = (i / list.length) * Math.PI * 2 + Math.PI / 2; return stood({ ...part(n), a, at: turned(RING, a, GAP) }, list.length); });
  const angle = new Map(docked.map(m => [m.id, m.a]));
  // A second-ring note may link with several docked ones: its strut goes to the one with the fewest struts so far, so they spread
  // round the ring. It then takes the free place nearest that module, so struts are short.
  const held = new Map(), taken = new Set(), shownSecond = all.second.slice(0, PER_RING), places = Math.max(shownSecond.length, Math.min(PER_RING, docked.length));
  const second = shownSecond.map(n => {
    const near = [...adj.get(n.id)].filter(id => angle.has(id)).sort((p, q) => (held.get(p) || 0) - (held.get(q) || 0) || angle.get(p) - angle.get(q))[0] || null;
    if (near) held.set(near, (held.get(near) || 0) + 1);
    return { ...part(n), anchor: near };
  }).sort((p, q) => !p.anchor - !q.anchor).map(m => {
    let best = 0, least = Infinity;
    for (let i = 0; i < places; i++) { if (taken.has(i)) continue; const far = m.anchor ? Math.abs(apart((i / places) * Math.PI * 2 + Math.PI / 2, angle.get(m.anchor))) : i; if (far < least - 1e-9) { least = far; best = i; } }
    taken.add(best); const a = (best / places) * Math.PI * 2 + Math.PI / 2;
    return stood({ ...m, a, at: turned(RING, a, -GAP) }, places);
  });
  const adrift = all.adrift.slice(0, ROCKS).map(n => { const [u, v] = scatter(n.id), a = u * Math.PI * 2, r = RING + 4.5 + 4 * v; return { ...part(n), at: [r * Math.cos(a), r * Math.sin(a), ((hash(n.id) % 100) / 100 - 0.5) * 8] }; });
  return { topics: topics.map(t => ({ cluster: t.cluster, name: t.name })), index, cluster: d.cluster, name: d.name, core: { id: core.id, name: core.name, map: !!core.moc },
    docked, second, adrift, counts: { docked: all.docked.length, second: all.second.length, adrift: all.adrift.length } };
}

const accentOf = c => mix(c, "#ffffff", 0.15);

export const station = {
  id: "station", name: "Station", goal: "See which notes a topic's map has missed.", hint: "One topic as a ring station: notes its map links are docked, the rest ride the second ring or drift outside",
  time: true, drift: 0.03, home: { yaw: 0.65, pitch: 0.28, dist: 50, fill: 0.9, min: 12, max: 170, minPitch: -1.4 }, night: true, stage: { fog: [80, 260], ambient: 0.5, lit: true, sun: 2.4, toSun: SUN, around: 0.42, glow: { strength: 0.25, radius: 0.4, threshold: 0.92 } },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate, motion }) {
    const byId = new Map(data.nodes.map(n => [n.id, n])), topicOf = id => (byId.has(id) ? byId.get(id).cluster : undefined);
    let L = stationLayout(data, topicOf(inputs.selected)), model = null, wheel = null, fx = null, turn = 0, held = false, picked = inputs.selected, craft = null;
    if (!L.core) return tooFew(frame, onAction, plural(data.nodes.length, "note"), ["The Station needs notes in a topic.", "No notes yet."]);
    const name = id => byId.get(id).name, shown = (list, n) => (list.length < n ? `${list.length} of ${n}` : `${n}`);
    const stat = () => `${L.name} · ${L.counts.docked} docked · ${L.counts.second} on the second ring · ${L.counts.adrift} adrift`;
    // where a thing on the rings is now: the rings turn, so each keeps its place in `now`, which the labels and the picking read
    const moved = ([x, y, z], into = []) => { const c = Math.cos(turn), n = Math.sin(turn); into[0] = x * c - y * n; into[1] = x * n + y * c; into[2] = z; return into; };
    const place = m => { m.now = moved(m.mid, m.now); m.nameAt = moved(m.end, m.nameAt); };
    const spin = () => { if (wheel) wheel.rotation.z = turn; for (const m of L.docked) place(m); for (const m of L.second) place(m); };
    // The shuttle waits behind the hub, or beside the note that is picked. It flies out past the modules, round, and in again.
    const berth = id => {
      const on = [...L.docked, ...L.second].find(m => m.id === id), rock = !on && L.adrift.find(m => m.id === id);
      if (on) return { a: on.a, r: RING + on.long + 0.75, z: on.at[2], rides: true };
      if (rock) return { a: Math.atan2(rock.at[1], rock.at[0]), r: Math.hypot(rock.at[0], rock.at[1]) + 1.6, z: rock.at[2], rides: false };
      return { a: Math.PI / 2, r: 0, z: -13, rides: true };
    };
    const fly = f => {
      const { from, to } = craft, e = f * f * (3 - 2 * f), clear = RING + 5, out = Math.min(1, e / 0.35), back = Math.max(0, (e - 0.65) / 0.35), over = Math.max(0, Math.min(1, (e - 0.25) / 0.5)), ease = v => v * v * (3 - 2 * v);
      const at = b => b.a + (b.rides ? turn : 0), a = at(from) + apart(at(to), at(from)) * ease(over);
      const r = f >= 1 ? to.r : back > 0 ? clear + (to.r - clear) * ease(back) : from.r + (clear - from.r) * ease(out);
      craft.at = { a: f >= 1 ? to.a : a - (to.rides ? turn : 0), r, z: from.z + (to.z - from.z) * ease(over), rides: to.rides };
      craft.object.position.set(...turned(r, a, craft.at.z)); craft.object.rotation.z = a;
    };
    const send = (id, atOnce) => { const to = berth(id); craft.from = craft.at || to; craft.to = to; craft.f = atOnce || !motion ? 1 : 0; fly(craft.f); };
    function draw() {
      if (model) scrap(stage.scene, model);
      model = new Group(); wheel = new Group(); model.add(wheel);
      const topic = theme.palette[(L.cluster || 0) % theme.palette.length], grey = mix(theme.muted, theme.bg, 0.25), hull = "#c9ced8", dark = "#5a6272";
      const tint = m => (m.state === "stale" ? grey : m.state === "active" ? ACTIVE : topic);
      const plated = (c, units, kind = "hull") => surface(stage.material("hull", c), kind, { units, own: true }), steel = c => stage.material("metal", c), flat = c => stage.material("hull", c);
      const shaded = o => { o.castShadow = o.receiveShadow = !!o.material.isMeshStandardMaterial; return o; };
      const lay = (into, geo, mat, at = [0, 0, 0], turn = [0, 0, 0]) => { const o = shaded(new Mesh(geo, mat)); o.position.set(...at); o.rotation.set(...turn); into.add(o); return o; };
      const put = (into, geo, mat, items, each) => into.add(shaded(tag(copies(geo, mat, items, each), items.map(m => m.id ?? null))));   // a module is a note, the rest of the station is always there
      const loc = new Matrix4(), v = new Vector3(), v2 = new Vector3(), qq = new Quaternion(), lathe = (points, sides = 28) => new LatheGeometry(points.map(p => new Vector2(p[0], p[1])), sides), along = geo => geo.rotateX(Math.PI / 2);   // along: a lathe's y becomes the hub's z

      // the hub: a pressure hull drawn in one piece, a flange where each ring's spokes meet it, a window at the front, engines behind
      lay(model, along(lathe([[0, -4.6], [0.7, -4.6], [0.9, -4.2], [1.35, -3.7], [1.5, -3.3], [1.5, -2.7], [1.62, -2.65], [1.62, -2.45], [1.5, -2.4], [1.5, 2.4], [1.62, 2.45], [1.62, 2.65], [1.5, 2.7], [1.5, 3.4]], 48)), plated(hull, 1.5));
      lay(model, along(lathe([[1.5, 3.4], [1.42, 3.9], [1.15, 4.4], [0.72, 4.78], [0.72, 4.9]], 48)), plated(topic, 1.5));
      lay(model, new CircleGeometry(0.62, 32), new MeshBasicMaterial({ color: "#dcebff" }), [0, 0, 4.88]); lay(model, new TorusGeometry(0.68, 0.09, 10, 36), steel(dark), [0, 0, 4.9]);
      for (const z of L.second.length ? [GAP, -GAP] : [GAP]) lay(model, along(lathe([[1.5, -0.3], [FLANGE, -0.16], [FLANGE, 0.16], [1.5, 0.3]], 48)), steel("#8b93a3"), [0, 0, z]);
      put(model, along(lathe([[0.1, 0], [0.16, -0.12], [0.3, -0.62], [0.27, -0.62], [0.12, -0.14]], 16)), stage.material("metal", "#ffffff"), Array.from({ length: 5 }, (_, i) => i), (i, k, m) => { const a = (i / 5) * Math.PI * 2; m.makeTranslation(0.55 * Math.cos(a), 0.55 * Math.sin(a), -4.55); return dark; });
      // the mast and its dish in front, and behind the hub (so they never hide it) four solar wings held out on booms
      lay(model, new CylinderGeometry(0.16, 0.16, 5.4, 12), steel(hull), [0, 1.15, 6.4], [Math.PI / 2, 0, 0]); lay(model, new CylinderGeometry(0.16, 0.16, 7, 12), steel(hull), [0, 0, -8], [Math.PI / 2, 0, 0]);
      lay(model, new CylinderGeometry(0.1, 0.1, 1.5, 8), steel(hull), [0, 0.9, 3.9], [0, 0, 0]);
      lay(model, along(lathe([[0.05, 0], [0.5, 0.07], [0.95, 0.27], [1.25, 0.5], [1.22, 0.53], [0.92, 0.32], [0.48, 0.12], [0.05, 0.05]], 36)), stage.material("matte", "#b9c2d2"), [0, 1.15, 9.1]).material.side = DoubleSide;
      lay(model, new CylinderGeometry(0.03, 0.03, 0.9, 6), steel(hull), [0, 1.15, 9.6], [Math.PI / 2, 0, 0]);
      const cells = surface(stage.material("cell", "#5f8fe0"), "cells", { own: true }), tilt = [-0.7, 0, 0], wings = [];
      for (const [y, z] of [[0, -7], [0, -10.6]]) for (const side of [1, -1]) wings.push([side, y, z]);
      const wing = solarWing(), tilted = ([side, y, z], p, m, deep, lift = 0) => m.makeRotationX(tilt[0]).setPosition(side * p.x, y, z).multiply(loc.compose(v.set(0, p.y, lift), qq.identity(), v2.set(p.w, p.h, deep)));
      for (const [side, y, z] of wings) {
        lay(model, new CylinderGeometry(0.1, 0.1, 8.2, 10), steel(hull), [side * 4.1, y, z], [0, 0, Math.PI / 2]);
        lay(model, new BoxGeometry(0.5, 0.5, 0.5), flat(dark), [side * 0.25, y, z]);
        for (const b of wing.blankets) lay(model, new BoxGeometry(b.w, b.h, 0.03).rotateX(tilt[0]).translate(0, b.y * Math.cos(tilt[0]), b.y * Math.sin(tilt[0])), cells, [side * b.x, y, z]).name = "blanket";
      }
      const every = list => wings.flatMap(w => list.map(p => ({ w, p }))), unit = () => new BoxGeometry(1, 1, 1);
      put(model, unit(), stage.material("metal", "#ffffff"), every(wing.boxes), (b, i, m) => { tilted(b.w, b.p, m, 0.16); return "#d3d8e2"; });
      put(model, unit(), stage.material("matte", "#ffffff"), every(wing.seams), (b, i, m) => { tilted(b.w, b.p, m, 0.045); return "#c9b58a"; });
      // a radiator to each pair of wings: one above the boom, one below, side-on to the wings
      const fins = [1, -1].flatMap((way, k) => radiator().map(f => ({ ...f, way, z: wings[k * 2][2] })));
      put(model, unit(), stage.material("matte", "#ffffff"), fins, (f, i, m) => {
        const [y0, z0] = f.from, [y1, z1] = f.to;
        m.makeTranslation(0, f.way * (0.45 + (y0 + y1) / 2), f.z + (z0 + z1) / 2).multiply(loc.makeRotationX(Math.atan2(z1 - z0, f.way * (y1 - y0)))).multiply(loc.makeScale(1.5, Math.hypot(y1 - y0, z1 - z0) * 0.97, 0.05));
        return "#eef1f6";
      });
      model.children[model.children.length - 1].name = "radiator";

      // the rings: a pressurised tube with a handrail either side and round ports, and the trusses that tie the two together
      const rings = [...(L.docked.length ? [GAP] : []), ...(L.second.length ? [-GAP] : [])], faces = rings.flatMap(z => Array.from({ length: 72 }, (_, i) => ({ a: ((i + 0.5) / 72) * Math.PI * 2, z, side: i % 2 ? 1 : -1 })));
      for (const z of rings) {
        lay(wheel, new TorusGeometry(RING, TUBE, 18, 160), plated(hull, 1.3), [0, 0, z]);
        for (const dz of [0.5, -0.5]) lay(wheel, new TorusGeometry(RING, 0.035, 6, 160), steel("#ffffff"), [0, 0, z + dz]);
      }
      const port = (f, m, r, k) => m.makeRotationZ(f.a).multiply(loc.makeTranslation(RING - 0.12, 0, f.z + f.side * (TUBE + k))).multiply(loc.makeScale(r, r, f.side));
      if (faces.length) {
        put(wheel, new CircleGeometry(1, 16), new MeshBasicMaterial({ side: DoubleSide }), faces, (f, i, m) => { port(f, m, 0.09, 0.0); return i % 7 === 3 ? "#26344a" : "#a9c6ea"; });
        put(wheel, new CylinderGeometry(0.035, 0.035, 0.12, 6).rotateX(Math.PI / 2), stage.material("metal", "#ffffff"), rings.flatMap(z => Array.from({ length: 96 }, (_, i) => ({ a: (i / 96) * Math.PI * 2, z: z + (i % 2 ? 0.45 : -0.45) }))), (f, i, m) => { m.makeRotationZ(f.a).multiply(loc.makeTranslation(RING, 0, f.z)); return "#d6dbe5"; });
      }
      if (rings.length > 1) {
        const ties = Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * Math.PI * 2).flatMap(a => { const r = RING - 0.05, w = 0.028, q = [turned(r, a - w, GAP), turned(r, a + w, GAP), turned(r, a - w, -GAP), turned(r, a + w, -GAP)]; return [[q[0], q[2]], [q[1], q[3]], [q[0], q[3]], [q[1], q[2]]]; });
        put(wheel, new CylinderGeometry(1, 1, 1, 8), stage.material("metal", "#ffffff"), ties, ([p, q], i, m) => { span(m, p, q, i % 4 < 2 ? 0.07 : 0.04); return hull; });
      }

      // The modules: each a pressure vessel standing on its ring, the topic's colour round its middle, bare metal at both ends, a round
      // window in its end and two in each side. What is fitted on it (an aerial, a radiator, a small dish) differs from note to note.
      const mods = [...L.docked, ...L.second], outward = geo => geo.rotateZ(-Math.PI / 2), white = kind => stage.material(kind, "#ffffff");   // outward: a lathe's y becomes the way out from the hub
      const on = (m, mat, x, y, z) => mat.makeRotationZ(m.a).setPosition(...m.at).multiply(loc.makeTranslation(x, y, z));
      const vessel = (m, i, mat) => on(m, mat, 0, 0, 0).multiply(loc.makeScale(m.long, m.wide, m.wide));
      const skin = c => surface(stage.material("hull", c), "hull", { units: 1.1, own: true, strength: 0.8 });
      put(wheel, outward(lathe([[0.5, 0.3], [0.5, 0.78]], 30)), skin("#ffffff"), mods, (m, i, mat) => { vessel(m, i, mat); return tint(m); });
      put(wheel, outward(lathe([[0.27, 0], [0.27, 0.17], [0.36, 0.18], [0.5, 0.29], [0.515, 0.3], [0.515, 0.33], [0.5, 0.335]], 30)), skin("#ffffff"), mods, (m, i, mat) => { vessel(m, i, mat); return m.state === "stale" ? "#6d7380" : "#dfe3ea"; });
      put(wheel, outward(lathe([[0.5, 0.745], [0.515, 0.75], [0.515, 0.78], [0.5, 0.79], [0.42, 0.89], [0.27, 0.955], [0.27, 0.985], [0.2, 0.985]], 30)), skin("#ffffff"), mods, (m, i, mat) => { vessel(m, i, mat); return m.state === "stale" ? "#6d7380" : "#dfe3ea"; });
      put(wheel, new CircleGeometry(1, 20).rotateY(Math.PI / 2), new MeshBasicMaterial(), mods, (m, i, mat) => { on(m, mat, m.long * 0.975, 0, 0).multiply(loc.makeScale(1, m.wide * 0.22, m.wide * 0.22)); return glow(m); });
      const panes = mods.flatMap(m => [1, -1].flatMap(side => [0.42, 0.63].map(x => ({ id: m.id, m, side, x }))));
      put(wheel, new CircleGeometry(1, 18), new MeshBasicMaterial({ side: DoubleSide }), panes, (p, i, mat) => { on(p.m, mat, p.m.long * p.x, 0, p.side * (p.m.wide * 0.5 + 0.012)).multiply(loc.makeScale(0.115 * p.m.wide, 0.115 * p.m.wide, 1)); return glow(p.m); });
      put(wheel, new TorusGeometry(1, 0.24, 8, 20), white("metal"), panes, (p, i, mat) => { on(p.m, mat, p.m.long * p.x, 0, p.side * (p.m.wide * 0.5)).multiply(loc.makeScale(0.13 * p.m.wide, 0.13 * p.m.wide, 0.13)); return "#d6dbe5"; });
      const fitted = k => mods.filter(m => hash(m.id) % 3 === k), edge = m => Math.sign(m.at[2]) * m.wide * 0.5;
      put(wheel, outward(new CylinderGeometry(0.012, 0.03, 1, 6)), white("metal"), fitted(0), (m, i, mat) => { on(m, mat, m.long + 0.35, 0.3 * m.wide, 0).multiply(loc.makeScale(0.95, 1, 1)); return "#cfd5df"; });
      put(wheel, new BoxGeometry(1, 1, 1), white("matte"), fitted(1), (m, i, mat) => { on(m, mat, m.long * 0.52, 0, edge(m) + Math.sign(m.at[2]) * 0.42).multiply(loc.makeScale(m.long * 0.42, 0.03, 0.72)); return "#e4e8ef"; });
      put(wheel, outward(lathe([[0.02, 0], [0.16, 0.05], [0.26, 0.16], [0.25, 0.17], [0.15, 0.07], [0.02, 0.03]], 18)), white("matte"), fitted(2), (m, i, mat) => { on(m, mat, m.long * 0.98, 0.32 * m.wide, 0); return "#e4e8ef"; });

      // links: a spoke from the hub to a docked module, a strut round the inside of the rings from a second-ring module to a docked one
      const by = new Map(L.docked.map(m => [m.id, m])), tied = L.second.filter(m => m.anchor), foot = m => turned(FLANGE - 0.05, m.a, GAP), head = m => turned(RING - TUBE + 0.05, m.a, GAP);
      put(wheel, new CylinderGeometry(1, 1, 1, 8), white("metal"), L.docked, (m, i, mat) => { span(mat, foot(m), head(m), 0.035); return hull; });
      const paths = tied.map(m => strutPath(m, by.get(m.anchor))), pairs = tied.map(m => [m.id, m.anchor]), bits = paths.flatMap((p, k) => p.slice(1).map((q, i) => [p[i], q, k]));
      wheel.add(shaded(tag(copies(new CylinderGeometry(1, 1, 1, 6), white("metal"), bits, ([p, q], i, mat) => { span(mat, p, q, 0.035); return "#9aa5b8"; }), bits.map(b => pairs[b[2]]))));

      // rocks: lumpy, not smooth (the bumps come from the position, so a shared corner stays shared)
      const rockGeo = new IcosahedronGeometry(1, 3), rp = rockGeo.getAttribute("position");
      for (let i = 0; i < rp.count; i++) {
        const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
        v.set(x, y, z).multiplyScalar(0.8 + 0.2 * Math.sin(x * 3.1 + y * 2.3) * Math.cos(z * 2.7 + x * 1.9) + 0.07 * Math.sin(y * 9 + z * 7) + 0.04 * Math.sin(x * 17 + z * 13));
        rp.setXYZ(i, v.x, v.y, v.z);
      }
      rockGeo.computeVertexNormals();
      const rock = white("matte"); rock.flatShading = true;
      model.add(shaded(tag(copies(rockGeo, rock, L.adrift, (m, i, mat) => { mat.makeRotationZ(i).scale(v.set(0.7 * m.size, 0.52 * m.size, 0.6 * m.size)).setPosition(...m.at); return mix(tint(m), "#6b625a", 0.55); }), L.adrift.map(m => m.id))));

      // red lamps on the wing tips, as a ship has, and a light running out along every link
      const lamps = wings.map(([side, y, z]) => [side * 8.2, y, z]);
      model.add(sparks(lamps.length, i => lamps[i], { size: 3, color: "#ff6a5c" }).object);
      const runs = [...L.docked.map(m => [foot(m), head(m)]), ...paths.map(p => [...p].reverse())];
      fx = sparks(runs.length, (i, t) => { const p = runs[i], f = ((t * 0.16 + i * 0.618) % 1) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(f)), g = f - k; return p[k].map((q, c) => q + (p[k + 1][c] - q) * g); }, { size: 2.2, color: "#bcd8ff", opacity: 0.7 });
      wheel.add(tag(fx.object, [...L.docked.map(m => m.id), ...pairs]));

      // the shuttle: nose out, so its nose leads as it backs away; it is never framed or measured
      craft = { object: new Group(), at: craft && craft.at };
      lay(craft.object, outward(lathe([[0, 0.62], [0.09, 0.55], [0.17, 0.35], [0.2, 0.1], [0.2, -0.35], [0.12, -0.42], [0.12, -0.5]], 20)), flat("#f2f4f8"));
      lay(craft.object, new BoxGeometry(0.34, 0.95, 0.04), flat(accentOf(topic)), [-0.2, 0, 0]); lay(craft.object, new BoxGeometry(0.26, 0.04, 0.34), flat(accentOf(topic)), [-0.3, 0, 0.2]);
      lay(craft.object, new CircleGeometry(0.1, 14).rotateY(-Math.PI / 2), new MeshBasicMaterial({ color: "#9fd0ff" }), [-0.51, 0, 0]);
      craft.object.traverse(o => { if (o.isMesh) o.userData.backdrop = true; });
      model.add(craft.object); craft.at = null; send(picked, true); spin();
      stage.scene.add(model);
      const open = m => ({ run: () => onOpen(m.id), title: `Open ${name(m.id)}` });
      const labels = [{ text: clip(L.core.name, 34), at: [0, 1.7, 3.6], strong: true, dy: -16, run: () => onOpen(L.core.id), title: `Open ${L.core.name}` }];
      for (const m of L.docked.slice(0, 5)) labels.push({ note: m.id, ...named(name(m.id), 22), at: m.nameAt, dy: -8, ...open(m) });
      if (L.docked.length) labels.push({ text: `docked (${shown(L.docked, L.counts.docked)})`, at: [0, -RING - 2, GAP], color: theme.muted, dy: 16 });
      if (L.second.length) labels.push({ text: `second ring (${shown(L.second, L.counts.second)})`, at: [RING + 2, 0, -GAP], color: theme.muted, dy: 16 });
      if (L.adrift.length) labels.push({ text: `adrift (${shown(L.adrift, L.counts.adrift)})`, at: L.adrift[0].at, color: theme.muted, dy: 16 });
      frame.labels(labels); frame.stat(stat());
      const out = [], total = L.counts.docked + L.counts.second + L.counts.adrift;
      if (total) out.push({ text: `${L.counts.docked} of ${plural(total, "note")} in ${L.name} link with ${L.core.name}.` + (L.core.map ? "" : ` ${L.name} has no map; ${L.core.name} is its most relied-on note.`), label: `Open ${clip(L.core.name, 18)}`, run: () => onOpen(L.core.id) });
      if (L.second.length) out.push({ text: `${plural(L.counts.second, "note")} link with the topic but not with ${L.core.name}. ${name(L.second[0].id)} is the most relied-on of them; a link from ${L.core.name} docks it.`, label: "Open note", run: () => onOpen(L.second[0].id) });
      if (L.adrift.length) out.push({ text: `${plural(L.counts.adrift, "note")} link with nothing in ${L.name}. ${name(L.adrift[0].id)} is the most relied-on of them.`, label: "Open note", run: () => onOpen(L.adrift[0].id) });
      frame.explain({
        plain: "Picture a topic as a space station. The hub in the middle is the topic's map. Every note the map links with is a module bolted to the front ring. Notes that only link with other notes ride the second ring. Notes that link with nothing here drift outside as rocks.",
        about: `The hub is ${L.core.name}${L.core.map ? ", the topic's map" : ", the topic's most relied-on note (the topic has no map)"}. A spoke is a link between the hub and a note; a strut is a link between a second-ring note and a docked one, and only one is drawn for each note. A module is bigger the more the vault leans on the note. Its windows are lit warm when the note was edited or named in daily notes lately and dark when it is stale. The shuttle flies to the note you pick. A ring shows at most ${PER_RING} modules and ${ROCKS} rocks are drawn, the most relied-on first; each label says how many there are in all.`,
        legend: [{ color: ACTIVE, text: "gold, lit windows = edited or named in a daily note lately" }, { color: topic, text: "block = a note, bigger the more others link to it" }, { color: grey, text: `grey, dark windows = ${staleWords(data)}` }, { color: "#c9ced8", text: "beam = a link" }], insights: out,
      });
      const step = by => () => { go(L.topics[(L.index + by + L.topics.length) % L.topics.length].cluster); invalidate(); };
      frame.controls({ lines: [`Topic ${L.index + 1} of ${L.topics.length}`], buttons: [
        { label: "‹", title: "The topic before", off: L.topics.length < 2, run: step(-1) },
        { label: L.name, main: true, title: `Open ${L.core.name}`, wide: true, run: () => onOpen(L.core.id) },
        { label: "›", title: "The next topic", off: L.topics.length < 2, run: step(1) },
      ] });
    }
    function go(cluster) { if (cluster === undefined || cluster === L.cluster) return; const next = stationLayout(data, cluster); if (next.cluster !== cluster) return; L = next; draw(); }
    stage.sky({ top: "#01030a", haze: "#050a1a", stars: true, allRound: true, far: [planet(stage.renderer, { toSun: SUN }), sunDisc({ toSun: SUN })] });
    draw();
    const tips = { active: "edited or named lately", steady: "", stale: "stale" }, tip = (m, where) => [name(m.id), where, tips[m.state]].filter(Boolean).join(" · ");
    return {
      targets: () => [{ at: [0, 0, 0], r: 2.2, key: { kind: "note", id: L.core.id, notes: null, tip: `${L.core.name} · the hub of ${L.name}` } },
        ...L.docked.map(m => ({ at: m.now, r: m.long * 0.55, key: { kind: "note", id: m.id, tip: tip(m, "docked") } })),
        ...L.second.map(m => ({ at: m.now, r: m.long * 0.55, key: { kind: "note", id: m.id, tip: tip(m, "second ring") } })),
        ...L.adrift.map(m => ({ at: m.at, r: 0.8 * m.size, key: { kind: "note", id: m.id, tip: tip(m, "adrift") } }))],
      click(k) { if (k.kind === "note") onOpen(k.id); },
      // the rings turn, so the camera leaves room for the longest module all the way round, not only where it stands now
      keep: () => [[L.docked, GAP], [L.second, -GAP]].flatMap(([ring, z]) => { const r = RING + 0.6 + Math.max(0, ...ring.map(m => m.long)); return ring.length ? Array.from({ length: 16 }, (_, i) => turned(r, (i / 16) * Math.PI * 2, z)) : []; }),
      hover(k) { held = !!k && k.kind === "note"; },   // the rings wait while something on them is pointed at
      choices: { get: () => (L.cluster !== stationLayout(data, topicOf(inputs.selected)).cluster ? { topic: L.cluster } : null), set: c => go(c.topic) },
      update(next) { if (!("selected" in next)) return; picked = next.selected; const was = L; if (picked) go(topicOf(picked)); if (L === was) send(picked); },
      stat,
      today: () => (L.adrift.length ? { text: `${name(L.adrift[0].id)} links with nothing in ${L.name}.`, label: "Open note", run: () => onOpen(L.adrift[0].id) } : null),
      api: { layout: () => L, power: () => ({ blankets: model.children.filter(o => o.name === "blanket").length, panels: model.children.filter(o => o.name === "radiator").reduce((n, o) => n + o.count, 0) }), turn: () => turn, windows: () => ["active", "steady", "stale"].map(state => glow({ state })), shuttle: () => craft.object.position.toArray(), go: c => { go(c); invalidate(); } },
      tick(t, dt) {
        if (fx) fx.tick(t);
        if (!held) { turn += dt * SPIN; spin(); }
        craft.f = Math.min(1, craft.f + dt / FLIGHT); fly(craft.f);
      },
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
