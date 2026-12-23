// Neural: the vault as a see-through brain. Each topic is a lobe, the most connecting notes sit deep in the middle where links
// between lobes pass, links are tracts, and notes with no topic are in the cerebellum.
//   data.nodes[] · data.links · data.clusters (lobe names)
//   inputs.brain  the host's anatomy, in units of the brain's front-to-back half length, y downward: { ids, at: [[x, y, z]],
//                 captions: [{ cluster, lobe 0..3, at }], surface: grids for models/shell.js, spikes: a loop of pulses (contract.js) }
//   inputs.selected the host's selected note · onOpen(id) a note
import { SphereGeometry, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial, Matrix4, Color, AdditiveBlending } from "three";
import { copies, sparks } from "../models/parts.js";
import { shell } from "../models/shell.js";
import { cortex } from "../models/brain.js";
import { tooFew } from "./few.js";
import { importanceOf, special } from "../notes.js";
import { plural, clip } from "../text.js";
import { tag as own } from "../veil.js";

const S = 20;   // the brain's front-to-back half length, in world units
const PARTS = ["#7aa2ff", "#8be0c0", "#f0b37e", "#d59cf0", "#9aa7bd", "#8a93a6"];   // the four lobes, the cerebellum, the stem
export const LOBES = ["frontal", "parietal", "temporal", "occipital"];
const STEPS = 6;   // pieces in a tract's curve
const SLOW = 25, MOST = 600, FLASH = 17;   // pulses run 25 times slower than in a brain, this many at once; a cell glows 17 ms (0.4 s as shown) after firing
const INHIBITORY = "#6bb8ff";   // a pulse that quietens; one that excites has its sender's topic colour

export const neural = {
  id: "neural", name: "Neural", goal: "See which topics talk to each other, and which notes join them.", hint: "Your vault as a brain: topics are lobes, links are its wiring",
  home: { yaw: 1.15, pitch: 0.28, dist: 62, min: 14, max: 140 }, night: true, stage: { fog: [80, 220], ambient: 0.9, lit: true, sun: 2, toSun: [20, 30, 25], whole: true },
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const B = inputs.brain, byId = new Map(data.nodes.map(n => [n.id, n])), importance = importanceOf(data.nodes);
    if (!inputs.brain.ids.length) return tooFew(frame, onAction, "0 notes", ["The brain is built from the notes showing.", "No notes match the filters."]);
    // the first solid is the host's cortex: a measured one takes its place, the cerebellum and stem stay the host's
    const real = B.surface.length ? cortex(B.surface[0]) : null, solids = real ? [real.mesh, ...B.surface.slice(1)] : [];
    const ids = B.ids.filter(id => byId.has(id)), place = q => { const p = real ? real.fit(q) : q; return [p[0] * S, -p[1] * S, p[2] * S]; }, at = new Map(B.ids.map((id, i) => [id, place(B.at[i])]));
    const index = new Map(ids.map((id, i) => [id, i])), pos = ids.map(id => at.get(id)), name = i => byId.get(ids[i]).name;
    const pal = theme.palette, m = new Matrix4(), col = new Color(), white = new Color("#ffffff"), add = o => { stage.scene.add(o); return o; };
    stage.sky({ top: "#030611", haze: "#0a1222" });
    for (const mesh of shell(solids, { scale: S, colour: part => PARTS[part] })) { mesh.userData.licence = real && real.licence; add(mesh); }

    // points all over the skin: the opening view holds the whole brain, not only the notes in it
    const skin = solids.flatMap(g => { const out = []; for (let i = 0; i < g.p.length; i += 3 * 7) out.push([g.p[i] * S, -g.p[i + 1] * S, g.p[i + 2] * S]); return out; });

    const links = data.links.filter(l => l.kind === "link" && index.has(l.source) && index.has(l.target)).map(l => [index.get(l.source), index.get(l.target)]);
    const degree = ids.map(() => 0), near = ids.map(() => new Set());
    for (const [a, b] of links) { degree[a]++; degree[b]++; near[a].add(b); near[b].add(a); }
    // people, maps and notes to write aren't cells of this brain: the anatomy keeps them outside the skull, small and faint
    const outer = i => { return special(byId.get(ids[i])); };
    const size = i => (0.3 + 0.55 * Math.sqrt(Math.max(0, importance(byId.get(ids[i]))))) * (outer(i) ? 0.5 : 1);
    const cells = add(own(copies(new SphereGeometry(1, 16, 12), stage.material("hull", "#ffffff"), ids, () => "#ffffff"), ids));

    // tracts: within a hemisphere they dip under the cortex; between hemispheres they cross above the thalamus, as the corpus callosum does
    const bend = (a, b) => (a[0] * b[0] < 0 ? [0, 0.14 * S, (a[2] + b[2]) * 0.3] : [0, 1, 2].map(k => (a[k] + b[k]) * 0.29));
    const lines = new Float32Array(links.length * STEPS * 6), tints = new Float32Array(links.length * STEPS * 6);
    links.forEach(([a, b], e) => {
      const A = pos[a], C = bend(A, pos[b]), Z = pos[b], curve = u => [0, 1, 2].map(k => (1 - u) * (1 - u) * A[k] + 2 * u * (1 - u) * C[k] + u * u * Z[k]);
      for (let s = 0; s < STEPS; s++) lines.set([...curve(s / STEPS), ...curve((s + 1) / STEPS)], (e * STEPS + s) * 6);
    });
    const wires = new BufferGeometry();
    wires.setAttribute("position", new BufferAttribute(lines, 3)); wires.setAttribute("color", new BufferAttribute(tints, 3));
    const tracts = new LineSegments(wires, new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    tracts.userData.backdrop = true; add(tracts);

    // a pulse rides the same curve as its tract
    const spot = (a, b, u) => { const A = pos[a], Z = pos[b], C = bend(A, Z); return [0, 1, 2].map(k => (1 - u) * (1 - u) * A[k] + 2 * u * (1 - u) * C[k] + u * u * Z[k]); };
    const loop = (B.spikes && B.spikes.ms) || 0;
    const shots = (loop ? B.spikes.shots : []).map(([a, b, t0, t1, inhib]) => ({ a: index.get(B.ids[a]), b: index.get(B.ids[b]), t0, t1, inhib })).filter(s => s.a != null && s.b != null);
    const longest = shots.reduce((t, s) => Math.max(t, s.t1 - s.t0), 0);
    let live = [], now = 0, glow = new Set();
    // each pulse is a glow in its colour with a white centre
    const at1 = i => (live[i] ? live[i].at : [0, 0, 0]);
    const halo = sparks(MOST, at1, { size: 8, opacity: 0.75 }), core = sparks(MOST, at1, { size: 2.6 }), hues = new BufferAttribute(new Float32Array(MOST * 3), 3);
    halo.object.geometry.setAttribute("color", hues); halo.object.material.vertexColors = true;
    function fire() {
      live.forEach((p, i) => { col.set(p.color); hues.setXYZ(i, col.r, col.g, col.b); });
      hues.needsUpdate = true;
      for (const s of [halo, core]) { s.object.geometry.setDrawRange(0, live.length); s.tick(); }
    }
    add(halo.object); add(core.object);
    // a soft light round every note, in its lobe's colour, so it reads inside the skull from the opening view
    const auras = sparks(ids.length, i => pos[i], { size: 26, opacity: 0.4 }), auraHues = new BufferAttribute(new Float32Array(Math.max(1, ids.length) * 3), 3);
    auras.object.geometry.setAttribute("color", auraHues); auras.object.material.vertexColors = true; add(auras.object);
    // where every pulse is at this moment of the loop (simulated ms), and which cells have just fired
    function play(ms) {
      if (!loop) return [];
      now = ((ms % loop) + loop) % loop;
      const some = lit(), found = [], fired = new Set();
      let lo = 0, hi = shots.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (shots[mid].t0 < now - longest - FLASH) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < shots.length && shots[i].t0 <= now; i++) {
        const s = shots[i];
        if (some && !(some.has(s.a) && some.has(s.b))) continue;
        if (now - s.t0 < FLASH) fired.add(s.a);
        if (s.t1 > now && found.length < MOST) found.push({ color: s.inhib ? INHIBITORY : pal[(byId.get(ids[s.a]).cluster || 0) % pal.length], at: spot(s.a, s.b, (now - s.t0) / Math.max(0.001, s.t1 - s.t0)) });
      }
      live = found;
      fire();
      if (fired.size !== glow.size || [...fired].some(i => !glow.has(i))) { glow = fired; colour(); }
      return live.map(s => s.at.map(x => Math.round(x * 100) / 100));
    }

    const lobes = B.captions.map(c => ({ ...c, at: place(c.at), name: (data.clusters.find(k => k.id === c.cluster) || {}).name, members: ids.map((id, i) => (byId.get(ids[i]).cluster === c.cluster ? i : -1)).filter(i => i >= 0) })).filter(c => c.name && c.members.length);
    let selected = index.has(inputs.selected) ? index.get(inputs.selected) : null, hovered = null, topic = null;
    const lit = () => { const f = hovered != null ? hovered : selected; if (f != null) return new Set([f, ...near[f]]); return topic == null ? null : new Set(lobes.find(l => l.cluster === topic).members); };
    const all = data.nodes.filter(n => !special(n)).length, drawn = ids.filter((id, i) => !outer(i)).length;   // a note, as the plugin counts them: not a person, a map or a note to write
    const stat = () => {
      const f = hovered != null ? hovered : selected;
      if (f != null) return `${name(f)} · ${plural(degree[f], "link")}`;
      const l = lobes.find(x => x.cluster === topic);
      return l ? `${l.name} · ${LOBES[l.lobe]} lobe · ${plural(l.members.length, "note")}` : `${drawn < all ? `${drawn} of ` : ""}${plural(all, "note")} · ${plural(links.length, "link")} · ${plural(lobes.length, "lobe topic")}`;
    };
    function colour() {
      const f = hovered != null ? hovered : selected, some = lit();
      ids.forEach((id, i) => {
        col.set(i === f ? theme.fg : pal[(byId.get(id).cluster || 0) % pal.length]); if (some && !some.has(i)) col.multiplyScalar(0.22);
        if (glow.has(i)) col.lerp(white, 0.75);
        if (outer(i) && i !== f) col.multiplyScalar(0.55);
        cells.setColorAt(i, col); auraHues.setXYZ(i, ...(outer(i) ? [0, 0, 0] : [col.r, col.g, col.b]));
      });
      cells.instanceColor.needsUpdate = auraHues.needsUpdate = true;
    }
    function paint() {
      const f = hovered != null ? hovered : selected, some = lit();
      ids.forEach((id, i) => {
        const r = size(i) * (i === f ? 1.5 : 1);
        cells.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...pos[i]));
      });
      colour();
      links.forEach(([a, b], e) => {
        const on = !some || (f != null ? a === f || b === f : some.has(a) && some.has(b));
        col.set(pal[(byId.get(ids[a]).cluster || 0) % pal.length]).multiplyScalar(on ? (some ? 1 : 0.5) : 0.04);
        for (let k = 0; k < STEPS * 2; k++) tints.set([col.r, col.g, col.b], (e * STEPS * 2 + k) * 3);
      });
      cells.instanceMatrix.needsUpdate = true; wires.attributes.color.needsUpdate = true;
      const labels = f != null ? [{ note: ids[f], text: clip(name(f), 34), at: pos[f], strong: true, dy: -18, run: () => open(f), title: `Open ${name(f)}` }]
        : lobes.map(l => ({ text: `${clip(l.name, 24)} · ${l.members.length}`, at: l.at, strong: l.cluster === topic, color: pal[l.cluster % pal.length], run: () => pick(l.cluster), title: `Show only ${l.name}` }));
      frame.labels(labels); frame.stat(stat());
      play(now);
    }
    function open(i) { selected = i; topic = null; paint(); invalidate(); onOpen(ids[i]); }
    function pick(cluster) { topic = topic === cluster ? null : cluster; selected = null; paint(); invalidate(); }
    const targets = ids.map((id, i) => ({ at: pos[i], r: size(i), key: { kind: "note", id, tip: `${name(i)} · ${plural(degree[i], "link")}` } }));
    const hub = ids.reduce((best, _, i) => (degree[i] > degree[best] ? i : best), 0);
    frame.explain({
      plain: "Each topic is a lobe of the brain. Notes that join many others sit deep in the middle, links run between notes as wiring, and pulses travel along it.",
      about: "Pulses come from a model of nerve cells (leaky integrate-and-fire) run on your links, shown 25 times slower than life. The cortex is fsaverage5, the average of 40 real brains (FreeSurfer; Fischl and others, 1999). The frontal lobe holds the most notes and the occipital the fewest; studies draw the borders between lobes differently, so the shares are approximate; notes with no topic are in the cerebellum, and people and unwritten notes float outside the skull.",
      legend: [...lobes.slice(0, 6).map(l => ({ color: pal[l.cluster % pal.length], text: clip(l.name, 18) })), { color: theme.fg, text: "brightest dot = the note you picked" }, ...(ids.some((id, i) => outer(i)) ? [{ color: theme.muted || "#7d8590", text: "small dots outside = people, maps, notes to write" }] : [])],
      insights: ids.length ? [{ text: `${name(hub)} has the most links (${degree[hub]})`, label: "Show it", run: () => open(hub) }] : [],
    });
    paint();
    return {
      targets: () => targets,
      tick(t) { play((t * 1000) / SLOW); },
      keep: () => skin.concat(pos, lobes.map(l => l.at)),
      click(k) { if (k.kind === "note") open(index.get(k.id)); },
      hover(k) { const h = k && k.kind === "note" ? index.get(k.id) : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = index.has(next.selected) ? index.get(next.selected) : null; topic = null; paint(); } },
      stat,
      today: () => null,
      api: { play: ms => { const found = play(ms); invalidate(); return found; }, loop: () => loop, live: () => live.map(s => s.at), skin: () => skin, ids: () => ids.slice(), links: () => links.length, lobes: () => lobes.map(l => ({ cluster: l.cluster, name: l.name, notes: l.members.length })), pick, topic: () => topic, selected: () => (selected == null ? null : ids[selected]), lit: () => { const s = lit(); return s ? [...s].map(i => ids[i]) : null; }, at: id => pos[index.get(id)] },
      dispose() {},
    };
  },
};
