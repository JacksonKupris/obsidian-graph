// Neural: the vault as a see-through brain. Each topic is a lobe, the most connecting notes sit deep in the middle where links
// between lobes pass, links are tracts, and notes with no topic are in the cerebellum.
//   data.nodes[] · data.links · data.clusters (lobe names)
// The brain is glowing tissue: each patch belongs to the nearest note and lights as that note fires.
//   inputs.brain  the host's anatomy, in units of the brain's front-to-back half length, y downward: { ids, at: [[x, y, z]],
//                 captions: [{ cluster, lobe 0..3, at }], surface: grids for models/tissue.js, spikes: a loop of pulses (contract.js),
//                 tint: { id: colour } and tintKey: [{ color, text }] when the host colours notes by something other than topic }
//   inputs.selected the host's selected note · inputs.lit ids the host picks out (a path, a multi-selection), lit ahead of it · onOpen(id) a note
import { SphereGeometry, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial, Matrix4, Vector3, Color, AdditiveBlending, MeshBasicMaterial } from "three";
import { copies, scrap, sparks } from "../models/parts.js";
import { tissue } from "../models/tissue.js";
import { levels, faint } from "../models/tissue-field.js";
import { ribbons } from "../models/ribbon.js";
import { cortex } from "../models/brain.js";
import { DENDRITES, DENDRITE_CREDIT } from "../models/dendrite-model.js";
import { tooFew } from "./few.js";
import { importanceOf, special, topicName } from "../notes.js";
import { plural, clip } from "../text.js";
import { tag as own } from "../veil.js";

const S = 20;   // the brain's front-to-back half length, in world units
const POINTS = 130000, POINTS_SMALL = 60000, LASTS = 3 * 17;   // points of tissue (fewer on a phone); a patch fades over three flashes
export const LOBES = ["frontal", "parietal", "temporal", "occipital"];
const FULL = { links: 150, notes: 60 };   // up to this many, each shines at full strength
const CORE = 0.6;   // how big a note's body is drawn, against the room it takes to click
const STEPS = 6;   // pieces in a tract's curve
const SLOW = 25, MOST = 600, FLASH = 17;   // pulses run 25 times slower than in a brain, this many at once; a cell glows 17 ms (0.4 s as shown) after firing
const THICK = 400, WIDE = [0.08, 0.6];   // the busiest links are drawn as thick as the pulses they carry (world units)
const ARMS = 10, ARMED = 24, CLOSE = 28;   // close up (this many pixels a unit) the nearest notes show an arm for each link
const NAMED = 8, ALL_NAMES_AT = 1.5;   // topics named at first, and how much closer than the opening view names them all
const DEPTHS = [0.35, 0.5, 0.65, 0.8];   // how far in a slice goes, as a share of the brain from the side facing the viewer
const SIDES = [["side", "side"], ["bottom", "top"], ["back", "front"]];   // the names of the two ends of x, y and z
const INHIBITORY = "#6bb8ff";   // a pulse that quietens; one that excites has its sender's topic colour

export const neural = {
  id: "neural", name: "Neural", time: true, goal: "See which topics talk to each other, and which notes join them.", hint: "Your vault as a brain: topics are lobes, links are its wiring",
  home: { yaw: 1.15, pitch: 0.28, dist: 62, min: 14, max: 140 }, night: true, stage: { fog: [80, 220], ambient: 0.9, lit: true, sun: 2, toSun: [20, 30, 25], whole: true },
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const B = inputs.brain, byId = new Map(data.nodes.map(n => [n.id, n])), importance = importanceOf(data.nodes);
    if (!inputs.brain.ids.length) return tooFew(frame, onAction, "0 notes", ["The brain is built from the notes showing.", "No notes match the filters."]);
    // the first solid is the host's cortex: a measured one takes its place, the cerebellum and stem stay the host's
    const real = B.surface.length ? cortex(B.surface[0]) : null, solids = real ? [real.mesh, ...B.surface.slice(1)] : [];
    const ids = B.ids.filter(id => byId.has(id)), place = q => { const p = real ? real.fit(q) : q; return [p[0] * S, -p[1] * S, p[2] * S]; }, at = new Map(B.ids.map((id, i) => [id, place(B.at[i])]));
    const index = new Map(ids.map((id, i) => [id, i])), pos = ids.map(id => at.get(id)), name = i => byId.get(ids[i]).name;
    const pal = theme.palette, m = new Matrix4(), col = new Color(), white = new Color("#ffffff"), add = o => { stage.scene.add(o); return o; };
    const tint = i => (B.tint && B.tint[ids[i]]) || pal[(byId.get(ids[i]).cluster || 0) % pal.length];
    stage.sky({ top: "#01030a", haze: "#040915" });

    // points all over the skin: the opening view holds the whole brain, not only the notes in it
    const skin = solids.flatMap(g => { const out = []; for (let i = 0; i < g.p.length; i += 3 * 7) out.push([g.p[i] * S, -g.p[i + 1] * S, g.p[i + 2] * S]); return out; });

    const links = data.links.filter(l => l.kind === "link" && index.has(l.source) && index.has(l.target)).map(l => [index.get(l.source), index.get(l.target)]);
    const degree = ids.map(() => 0), near = ids.map(() => new Set());
    for (const [a, b] of links) { degree[a]++; degree[b]++; near[a].add(b); near[b].add(a); }
    // people, maps and notes to write aren't cells of this brain: the anatomy keeps them outside the skull, small and faint
    const outer = i => { return special(byId.get(ids[i])); };
    const size = i => (0.3 + 0.55 * Math.sqrt(Math.max(0, importance(byId.get(ids[i]))))) * (outer(i) ? 0.5 : 1);
    const inner = ids.map((id, i) => i).filter(i => !outer(i));
    const flesh = add(tissue(solids, inner.map(i => pos[i]), { scale: S, count: stage.canvas.clientWidth < 700 ? POINTS_SMALL : POINTS }));
    flesh.userData.licence = real && real.licence;
    const cells = add(own(copies(new SphereGeometry(1, 16, 12), new MeshBasicMaterial(), ids, () => "#ffffff"), ids));

    // tracts: within a hemisphere they dip under the cortex; between hemispheres they cross above the thalamus, as the corpus callosum does
    const bend = (a, b) => (a[0] * b[0] < 0 ? [0, 0.14 * S, (a[2] + b[2]) * 0.3] : [0, 1, 2].map(k => (a[k] + b[k]) * 0.29));
    const lines = new Float32Array(links.length * STEPS * 6), tints = new Float32Array(links.length * STEPS * 6);
    links.forEach(([a, b], e) => {
      const A = pos[a], C = bend(A, pos[b]), Z = pos[b], curve = u => [0, 1, 2].map(k => (1 - u) * (1 - u) * A[k] + 2 * u * (1 - u) * C[k] + u * u * Z[k]);
      for (let s = 0; s < STEPS; s++) lines.set([...curve(s / STEPS), ...curve((s + 1) / STEPS)], (e * STEPS + s) * 6);
    });
    const wires = new BufferGeometry();
    wires.setAttribute("position", new BufferAttribute(lines, 3)); wires.setAttribute("color", new BufferAttribute(tints, 3));
    const tracts = own(new LineSegments(wires, new LineBasicMaterial({ vertexColors: true, opacity: faint(links.length, FULL.links) ** 1.5, transparent: true, depthWrite: false, blending: AdditiveBlending })), links.map(([a, b]) => [ids[a], ids[b]]), STEPS * 2);
    tracts.userData.backdrop = true; add(tracts);

    // a pulse rides the same curve as its tract
    const spot = (a, b, u) => { const A = pos[a], Z = pos[b], C = bend(A, Z); return [0, 1, 2].map(k => (1 - u) * (1 - u) * A[k] + 2 * u * (1 - u) * C[k] + u * u * Z[k]); };
    const loop = (B.spikes && B.spikes.ms) || 0;
    const shots = (loop ? B.spikes.shots : []).map(([a, b, t0, t1, inhib]) => ({ a: index.get(B.ids[a]), b: index.get(B.ids[b]), t0, t1, inhib })).filter(s => s.a != null && s.b != null);
    const longest = shots.reduce((t, s) => Math.max(t, s.t1 - s.t0), 0);
    // how many pulses each link carries in one loop, both ways, and the busiest of them as strips that thick
    const between = (a, b) => (a < b ? a + ":" + b : b + ":" + a), carried = new Map();
    for (const s of shots) carried.set(between(s.a, s.b), (carried.get(between(s.a, s.b)) || 0) + 1);
    const paired = new Set(), busy = links.map(([a, b]) => ({ a, b, pulses: carried.get(between(a, b)) || 0 })).filter(l => l.pulses && !paired.has(between(l.a, l.b)) && paired.add(between(l.a, l.b))).sort((x, y) => y.pulses - x.pulses).slice(0, THICK);
    for (const l of busy) { l.width = WIDE[0] + (WIDE[1] - WIDE[0]) * Math.sqrt(l.pulses / busy[0].pulses) ** 3; l.strip = { points: Array.from({ length: STEPS + 1 }, (_, i) => spot(l.a, l.b, i / STEPS)), width: [l.width, l.width] }; }
    const cords = add(ribbons(busy.map(l => l.strip), { glow: true, strength: 0.55 * faint(links.length, FULL.links) })); own(cords, busy.map(l => [ids[l.a], ids[l.b]]), cords.userData.per);
    let live = [], now = 0, glow = new Set(), heat = new Float32Array(ids.length);
    const patch = new Color();
    // each patch in its note's topic colour, dimmed when something else is picked, lit as the note fires
    function soak() {
      const some = lit();
      flesh.paint(k => { const i = inner[k], shown = !some || some.has(i); patch.set(tint(i)); if (!shown) patch.multiplyScalar(0.18); return [patch, shown && !off(i) ? heat[i] : 0]; });
    }
    // each pulse is a glow in its colour with a white centre
    const at1 = i => (live[i] ? live[i].at : [0, 0, 0]);
    const halo = sparks(MOST, at1, { size: 7, opacity: 0.6 * faint(links.length, FULL.links) }), core = sparks(MOST, at1, { size: 2.2, opacity: 0.85 }), hues = new BufferAttribute(new Float32Array(MOST * 3), 3);
    halo.object.geometry.setAttribute("color", hues); halo.object.material.vertexColors = true;
    function fire() {
      live.forEach((p, i) => { col.set(p.color); hues.setXYZ(i, col.r, col.g, col.b); });
      hues.needsUpdate = true;
      for (const s of [halo, core]) { s.object.geometry.setDrawRange(0, live.length); s.tick(); }
    }
    add(halo.object); add(core.object);
    // a soft light round every note, in its lobe's colour, so it reads inside the skull from the opening view
    const auras = sparks(ids.length, i => pos[i], { size: 24, opacity: 0.28 * faint(ids.length, FULL.notes) }), auraHues = new BufferAttribute(new Float32Array(Math.max(1, ids.length) * 3), 3);
    auras.object.geometry.setAttribute("color", auraHues); auras.object.material.vertexColors = true; add(own(auras.object, ids));
    // where every pulse is at this moment of the loop (simulated ms), and which cells have just fired
    function play(ms) {
      if (!loop) return [];
      now = ((ms % loop) + loop) % loop;
      const some = lit(), found = [], fired = new Set();
      heat = levels(shots, now, LASTS, ids.length, heat);
      let lo = 0, hi = shots.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (shots[mid].t0 < now - longest - FLASH) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < shots.length && shots[i].t0 <= now; i++) {
        const s = shots[i];
        if (off(s.a) || off(s.b) || (some && !(some.has(s.a) && some.has(s.b)))) continue;
        if (now - s.t0 < FLASH) fired.add(s.a);
        if (s.t1 > now && found.length < MOST) found.push({ color: s.inhib ? INHIBITORY : tint(s.a), at: spot(s.a, s.b, (now - s.t0) / Math.max(0.001, s.t1 - s.t0)) });
      }
      live = found;
      fire();
      soak();
      if (fired.size !== glow.size || [...fired].some(i => !glow.has(i))) { glow = fired; colour(); }
      return live.map(s => s.at.map(x => Math.round(x * 100) / 100));
    }

    const lobes = B.captions.map(c => ({ ...c, at: place(c.at), name: topicName(data.clusters.find(k => k.id === c.cluster)), members: ids.map((id, i) => (byId.get(ids[i]).cluster === c.cluster ? i : -1)).filter(i => i >= 0) })).filter(c => c.name && c.members.length);
    // the note a lobe's name points at: of those not cut away, the one nearest its own place (a topic's joining notes sit deep in the middle)
    const heart = l => pos[l.members.filter(i => !off(i)).reduce((a, b) => (Math.hypot(...pos[b].map((x, k) => x - l.at[k])) < Math.hypot(...pos[a].map((x, k) => x - l.at[k])) ? b : a))];
    // the slice: { axis, sign, step }, and the plane it makes. It stops short of the picked note, so that is never cut away
    let slice = null, plane = null;
    const ends = [0, 1, 2].map(k => (skin.length ? skin : pos).reduce(([lo, hi], p) => [Math.min(lo, p[k]), Math.max(hi, p[k])], [Infinity, -Infinity]));
    let gone = () => false;   // notes the host leaves out for now (a time-lapse)
    const beyond = p => !!plane && p[0] * plane.side[0] + p[1] * plane.side[1] + p[2] * plane.side[2] > plane.at, off = i => beyond(pos[i]) || gone(ids[i]);
    function carve() {
      plane = null;
      if (slice) {
        const { axis, sign, step } = slice, [lo, hi] = ends[axis], side = [0, 0, 0]; side[axis] = sign;
        const far = (sign > 0 ? hi : -lo) - (hi - lo) * DEPTHS[step], held = selected == null ? -Infinity : pos[selected][axis] * sign + size(selected) * 1.6;
        plane = { side, at: Math.max(far, held), stopped: held >= far };
      }
      flesh.cut(plane);
    }
    // the side of the brain that faces the viewer most squarely, so a slice always opens toward whoever looks
    const facing = () => { const v = stage.camera.getWorldDirection(new Vector3()).toArray(), axis = [0, 1, 2].reduce((best, k) => (Math.abs(v[k]) > Math.abs(v[best]) ? k : best), 0); return { axis, sign: v[axis] > 0 ? -1 : 1, step: 0 }; };
    const cutTo = next => { slice = next; carve(); controls(); paint(); invalidate(); };
    function controls() {
      frame.controls({ lines: ["Pick a note or a topic"], buttons: slice
        ? [...(slice.step < DEPTHS.length - 1 && !plane.stopped ? [{ label: "Deeper", main: true, title: "Cut further in", run: () => cutTo({ ...slice, step: slice.step + 1 }) }] : []), { label: "Whole", title: "Put the cut part back", run: () => cutTo(null) }]
        : [{ label: "Slice", main: true, title: "Cut away the side facing you", run: () => cutTo(facing()) }] });
    }
    // a pick moves where the slice may go; one made of a note that is cut away puts the brain back together
    function chose() { if (!slice) return; if (selected != null && off(selected)) slice = null; carve(); controls(); }
    // the skin opens in front of what is picked: round a note, or round the middle of a topic's notes (its far-off few left aside)
    const middle = (list, share = 0.5) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * share)];
    function opening() {
      if (selected != null) return { at: pos[selected], r: 4.5 };
      if (topic == null) return null;
      const set = lobes.find(l => l.cluster === topic).members.map(i => pos[i]), c = [0, 1, 2].map(k => middle(set.map(p => p[k])));
      return { at: c, r: Math.max(4, Math.min(11, 2 + middle(set.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])), 0.75))) };
    }
    // arms (dendrites): one for each note it links with, leaving the way that link goes, in the shape of a real one (scripts/dendrite_model.cjs). Built for the nearest notes only
    let arms = null, armed = [], armedFor = null, seenFrom = "";
    const chance = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
    const unit = v => { const d = Math.hypot(...v) || 1; return v.map(x => x / d); };
    const cross = (a, b) => new Vector3(...a).cross(new Vector3(...b)).toArray();
    function branches(i) {
      const r = size(i) * (i === selected ? 1.5 : 1), P = pos[i];
      return [...near[i]].slice(0, ARMS).flatMap((j, k) => {
        const C = bend(P, pos[j]), seed = i * 31 + k * 7, way = unit([0, 1, 2].map(q => C[q] - P[q])), z = unit(way.map((x, q) => x + 0.6 * chance(seed + q)));
        // turned about its own length by chance too, so two notes with the same shape don't look alike
        const x = unit(cross(z, unit([0, 1, 2].map(q => chance(seed + 3 + q) + 1e-3)))), y = cross(z, x), root = P.map((v, q) => v + z[q] * r * 0.85);
        return DENDRITES[(i * 5 + k) % DENDRITES.length].map(piece => ({ note: i, width: piece.width.map(w => r * 0.2 * w),
          points: piece.points.map(p => root.map((v, q) => v + (x[q] * p[0] + y[q] * p[1] + z[q] * p[2]) * r * 3)) }));
      });
    }
    const armColour = () => { if (!arms) return; const some = lit(); arms.paint(({ note }) => (off(note) ? null : note === selected ? theme.fg : col.set(tint(note))), ({ note }) => (some && !some.has(note) ? 0.25 : 1)); };
    function reach() {
      if (close !== stage.zoom() >= ALL_NAMES_AT) { close = !close; paint(); }
      const cam = stage.camera, from = cam.matrixWorldInverse.elements.join() + stage.canvas.clientHeight + (plane ? plane.side + ":" + plane.at : "") + ":" + selected;
      if (from === seenFrom) return; seenFrom = from;
      const far = stage.canvas.clientHeight / (2 * Math.tan((cam.fov * Math.PI) / 360)) / CLOSE, v = new Vector3();
      const next = ids.map((id, i) => ({ i, d: -v.set(...pos[i]).applyMatrix4(cam.matrixWorldInverse).z })).filter(x => x.d > 0 && x.d < far && near[x.i].size && !off(x.i)).sort((a, b) => a.d - b.d).slice(0, ARMED).map(x => x.i).sort((a, b) => a - b);
      if (next.join() + selected === armed.join() + armedFor) return;
      if (arms) scrap(stage.scene, arms);
      armed = next; armedFor = selected; const strips = next.flatMap(branches);
      arms = strips.length ? add(ribbons(strips, { near: far })) : null;
      if (arms) { own(arms, strips.map(s => ids[s.note]), arms.userData.per); armColour(); }
    }
    let close = false;   // near enough to name every topic
    let selected = index.has(inputs.selected) ? index.get(inputs.selected) : null, hovered = null, topic = null;
    const some_of = list => (list ? new Set(list.filter(id => index.has(id)).map(id => index.get(id))) : null);
    let picked = some_of(inputs.lit);
    // lit: a note pointed at or picked, with what it links to; else a picked lobe; else what the host picks out
    const lit = () => { const f = hovered != null ? hovered : picked ? null : selected; if (f != null) return new Set([f, ...near[f]]); return topic == null ? picked : new Set(lobes.find(l => l.cluster === topic).members); };
    const all = data.nodes.filter(n => !special(n)).length, drawn = () => ids.filter((id, i) => !outer(i) && !gone(id)).length;   // a note, as the plugin counts them: not a person, a map or a note to write
    const stat = () => {
      const f = hovered != null ? hovered : selected;
      if (f != null) return `${name(f)} · ${plural(degree[f], "link")}`;
      const l = lobes.find(x => x.cluster === topic);
      if (slice) return `Cut from the ${SIDES[slice.axis][slice.sign > 0 ? 1 : 0]} · ${ids.filter((id, i) => !outer(i) && !off(i)).length} of ${plural(drawn(), "note")} showing`;
      return l ? `${l.name} · ${LOBES[l.lobe]} lobe · ${plural(l.members.length, "note")}` : `${drawn() < all ? `${drawn()} of ` : ""}${plural(all, "note")} · ${plural(links.filter(([a, b]) => !gone(ids[a]) && !gone(ids[b])).length, "link")} · ${plural(lobes.filter(x => !x.members.every(i => gone(ids[i]))).length, "lobe topic")}`;
    };
    function colour() {
      const f = hovered != null ? hovered : selected, some = lit();
      ids.forEach((id, i) => {
        const back = some && !some.has(i); col.set(i === f ? theme.fg : tint(i)); if (back) col.multiplyScalar(0.12);
        if (glow.has(i)) col.lerp(white, 0.75);
        if (outer(i) && i !== f) col.multiplyScalar(0.55);
        auraHues.setXYZ(i, ...(outer(i) || off(i) ? [0, 0, 0] : [col.r, col.g, col.b]));
        col.lerp(white, back ? 0 : 0.2); cells.setColorAt(i, col);   // whitening a note that stands back would turn it grey and bright
      });
      cells.instanceColor.needsUpdate = auraHues.needsUpdate = true;
    }
    function paint() {
      const f = hovered != null ? hovered : selected, some = lit();
      ids.forEach((id, i) => {
        const r = off(i) ? 0 : size(i) * CORE * (i === f ? 1.6 : some && !some.has(i) ? 0.55 : 1);
        cells.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...pos[i]));
      });
      colour();
      links.forEach(([a, b], e) => {
        const on = !some || (f != null ? a === f || b === f : some.has(a) && some.has(b));
        col.set(tint(a)).multiplyScalar(off(a) || off(b) ? 0 : on ? (some ? 1 : 0.5) : 0.04);
        for (let k = 0; k < STEPS * 2; k++) tints.set([col.r, col.g, col.b], (e * STEPS * 2 + k) * 3);
      });
      cords.paint((strip, i) => { const { a, b } = busy[i], on = !some || (f != null ? a === f || b === f : some.has(a) && some.has(b)); return off(a) || off(b) ? null : col.set(tint(a)).multiplyScalar(on ? 0.8 : 0.05); });
      armColour(); flesh.open(opening());
      cells.instanceMatrix.needsUpdate = true; wires.attributes.color.needsUpdate = true;
      // clean to start: the biggest topics (and a picked one); closer in, every one. Counts are of the notes there are now
      const here = lobes.map(l => ({ l, n: l.members.filter(i => !gone(ids[i])).length })).filter(x => x.n && !x.l.members.every(off)).sort((a, b) => b.n - a.n);
      const told = close ? here : here.filter((x, k) => k < NAMED || x.l.cluster === topic);
      const labels = f != null ? [{ note: ids[f], text: clip(name(f), 34), at: pos[f], strong: true, dy: -18, run: () => open(f), title: `Open ${name(f)}` }]
        : told.map(({ l, n }) => ({ stack: true, to: heart(l), text: `${clip(l.name, 24)} · ${n}`, at: l.at, strong: l.cluster === topic, color: B.tint ? theme.fg : pal[l.cluster % pal.length], run: () => pick(l.cluster), title: `Show only ${l.name}` }));
      frame.labels(labels); frame.stat(stat());
      frame.names(ids.map((id, i) => ({ id, i })).filter(({ id, i }) => !gone(id) && !off(i)).map(({ id, i }) => ({ id, title: clip(name(i), 28), at: () => pos[i], run: () => open(i) })));   // zoomed in, the middle names itself
      play(now);
    }
    function open(i) { selected = i; topic = null; chose(); paint(); invalidate(); onOpen(ids[i]); }
    function pick(cluster) { topic = topic === cluster ? null : cluster; selected = null; chose(); paint(); invalidate(); }
    const targets = ids.map((id, i) => ({ at: pos[i], r: size(i), key: { kind: "note", id, tip: `${name(i)} · ${plural(degree[i], "link")}` } }));
    const hub = ids.reduce((best, _, i) => (degree[i] > degree[best] ? i : best), 0);
    frame.explain({
      plain: "Each topic is a lobe of the brain. Notes that join many others sit deep in the middle, links run between notes as wiring, and pulses travel along it. Up close, a note has one arm for each note it links with.",
      about: "Pulses come from a model of nerve cells (leaky integrate-and-fire) run on your links, shown 25 times slower than life. The cortex is fsaverage5, the average of 40 real brains (FreeSurfer; Fischl and others, 1999). The frontal lobe holds the most notes and the occipital the fewest; studies draw the borders between lobes differently, so the shares are approximate; notes with no topic are in the cerebellum, and people and unwritten notes float outside the skull. Close up, the shapes of a note's arms are those of " + DENDRITE_CREDIT + ".",
      legend: [...(B.tint ? B.tintKey || [] : lobes.slice(0, 6).map(l => ({ color: pal[l.cluster % pal.length], text: clip(l.name, 18) }))), { color: theme.fg, text: "brightest dot = the note you picked" }, ...(busy.length ? [{ color: theme.muted || "#7d8590", text: "thicker line = carries more pulses" }] : []), ...(ids.some((id, i) => outer(i)) ? [{ color: theme.muted || "#7d8590", text: "small dots outside = people, maps, notes to write" }] : [])],
      insights: ids.length ? [{ text: `${name(hub)} has the most links (${degree[hub]})`, label: "Show it", run: () => open(hub) }] : [],
    });
    controls(); paint();
    return {
      targets: () => (plane ? targets.filter(k => !beyond(k.at)) : targets),
      frame: reach,
      tick(t) { play((t * 1000) / SLOW); },
      keep: () => skin.concat(pos, lobes.map(l => l.at)),
      click(k) { if (k.kind === "note") open(index.get(k.id)); },
      hover(k) { const h = k && k.kind === "note" ? index.get(k.id) : null; if (h !== hovered) { hovered = h; paint(); } },
      hide(hides) { gone = hides; paint(); },
      choices: { get: () => (slice ? { slice } : null), set: c => cutTo(c.slice) },
      update(next) {
        if ("lit" in next) { picked = some_of(next.lit); topic = null; }
        if ("selected" in next) { selected = index.has(next.selected) ? index.get(next.selected) : null; topic = null; chose(); }
        if ("lit" in next || "selected" in next) paint();
      },
      stat,
      today: () => null,
      api: { play: ms => { const found = play(ms); invalidate(); return found; }, loop: () => loop, live: () => live.map(s => s.at), skin: () => skin, ids: () => ids.slice(), links: () => links.length, lobes: () => lobes.map(l => ({ cluster: l.cluster, name: l.name, notes: l.members.length })), pick, topic: () => topic, selected: () => (selected == null ? null : ids[selected]), lit: () => { const s = lit(); return s ? [...s].map(i => ids[i]) : null; }, at: id => pos[index.get(id)],
        cut: () => plane && { side: plane.side, at: plane.at }, shown: () => ids.filter((id, i) => !off(i)), opening, tracts: () => busy.map(l => ({ pulses: l.pulses, width: l.width })),
        tissue: () => ({ points: flesh.owner.length, owner: Array.from({ length: flesh.owner.length }, (_, i) => (flesh.owner[i] < 0 ? null : ids[inner[flesh.owner[i]]])), at: flesh.geometry.attributes.position.array }), heat: id => heat[index.get(id)], patch: id => flesh.patch(inner.indexOf(index.get(id))),
        armParts: id => branches(ids.indexOf(id)).map(({ points, width }) => ({ points, width })), armsDrawn: () => (arms ? arms.geometry.attributes.position.count / arms.userData.per : 0),
        look: id => { const i = index.get(id), at = new Matrix4(), c = new Color(); cells.getMatrixAt(i, at); cells.getColorAt(i, c); return { r: at.getMaxScaleOnAxis(), light: c.r + c.g + c.b }; },   // how big and bright a note is drawn
        arms: () => Object.fromEntries(armed.map(i => [ids[i], Math.min(ARMS, near[i].size)])) },
      dispose() {},
    };
  },
};
