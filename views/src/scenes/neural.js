// Neural: the vault as a see-through brain. Each topic is a lobe, the most connecting notes sit deep in the middle where links
// between lobes pass, links are tracts, and notes with no topic are in the cerebellum.
//   data.nodes[] · data.links · data.clusters (lobe names)
//   inputs.brain  the host's anatomy, in units of the brain's front-to-back half length, y downward: { ids, at: [[x, y, z]],
//                 captions: [{ cluster, lobe 0..3, at }], surface: grids for models/shell.js }
//   inputs.selected the host's selected note · onOpen(id) a note
import { SphereGeometry, BufferGeometry, BufferAttribute, LineSegments, LineBasicMaterial, Matrix4, Color, AdditiveBlending } from "three";
import { copies } from "../models/parts.js";
import { shell } from "../models/shell.js";
import { importanceOf } from "../notes.js";
import { plural, clip } from "../text.js";
import { tag as own } from "../veil.js";

const S = 20;   // the brain's front-to-back half length, in world units
const PARTS = ["#7aa2ff", "#8be0c0", "#f0b37e", "#d59cf0", "#9aa7bd", "#8a93a6"];   // the four lobes, the cerebellum, the stem
export const LOBES = ["frontal", "parietal", "temporal", "occipital"];
const STEPS = 6;   // pieces in a tract's curve

export const neural = {
  id: "neural", name: "Neural", hint: "Your vault as a brain: topics are lobes, links are its wiring",
  home: { yaw: 1.15, pitch: 0.22, dist: 62, min: 14, max: 140 }, night: true, stage: { fog: [80, 220], ambient: 0.9, lit: true, sun: 2, toSun: [20, 30, 25], whole: true },
  build({ stage, frame, data, inputs, onOpen, theme, invalidate }) {
    const B = inputs.brain, byId = new Map(data.nodes.map(n => [n.id, n])), importance = importanceOf(data.nodes);
    const ids = B.ids.filter(id => byId.has(id)), at = new Map(B.ids.map((id, i) => [id, [B.at[i][0] * S, -B.at[i][1] * S, B.at[i][2] * S]]));
    const index = new Map(ids.map((id, i) => [id, i])), pos = ids.map(id => at.get(id)), name = i => byId.get(ids[i]).name;
    const pal = theme.palette, m = new Matrix4(), col = new Color(), add = o => { stage.scene.add(o); return o; };
    stage.sky({ top: "#030611", haze: "#0a1222" });
    for (const mesh of shell(B.surface, { scale: S, colour: part => PARTS[part] })) add(mesh);

    // points all over the skin: the opening view holds the whole brain, not only the notes in it
    const skin = B.surface.flatMap(g => { const out = []; for (let i = 0; i < g.p.length; i += 3 * 7) out.push([g.p[i] * S, -g.p[i + 1] * S, g.p[i + 2] * S]); return out; });

    const links = data.links.filter(l => l.kind === "link" && index.has(l.source) && index.has(l.target)).map(l => [index.get(l.source), index.get(l.target)]);
    const degree = ids.map(() => 0), near = ids.map(() => new Set());
    for (const [a, b] of links) { degree[a]++; degree[b]++; near[a].add(b); near[b].add(a); }
    const size = i => 0.22 + 0.42 * Math.sqrt(Math.max(0, importance(byId.get(ids[i]))));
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

    const lobes = B.captions.map(c => ({ ...c, at: [c.at[0] * S, -c.at[1] * S, c.at[2] * S], name: (data.clusters.find(k => k.id === c.cluster) || {}).name, members: ids.map((id, i) => (byId.get(ids[i]).cluster === c.cluster ? i : -1)).filter(i => i >= 0) })).filter(c => c.name && c.members.length);
    let selected = index.has(inputs.selected) ? index.get(inputs.selected) : null, hovered = null, topic = null;
    const lit = () => { const f = hovered != null ? hovered : selected; if (f != null) return new Set([f, ...near[f]]); return topic == null ? null : new Set(lobes.find(l => l.cluster === topic).members); };
    const stat = () => {
      const f = hovered != null ? hovered : selected;
      if (f != null) return `${name(f)} · ${plural(degree[f], "link")}`;
      const l = lobes.find(x => x.cluster === topic);
      return l ? `${l.name} · ${LOBES[l.lobe]} lobe · ${plural(l.members.length, "note")}` : `${plural(ids.length, "note")} · ${plural(links.length, "link")} · ${plural(lobes.length, "lobe topic")}`;
    };
    function paint() {
      const f = hovered != null ? hovered : selected, some = lit();
      ids.forEach((id, i) => {
        const r = size(i) * (i === f ? 1.5 : 1), n = byId.get(id);
        cells.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...pos[i]));
        col.set(i === f ? theme.fg : pal[(n.cluster || 0) % pal.length]); if (some && !some.has(i)) col.multiplyScalar(0.22);
        cells.setColorAt(i, col);
      });
      links.forEach(([a, b], e) => {
        const on = !some || (f != null ? a === f || b === f : some.has(a) && some.has(b));
        col.set(pal[(byId.get(ids[a]).cluster || 0) % pal.length]).multiplyScalar(on ? (some ? 0.9 : 0.28) : 0.04);
        for (let k = 0; k < STEPS * 2; k++) tints.set([col.r, col.g, col.b], (e * STEPS * 2 + k) * 3);
      });
      cells.instanceMatrix.needsUpdate = true; cells.instanceColor.needsUpdate = true; wires.attributes.color.needsUpdate = true;
      const labels = f != null ? [{ note: ids[f], text: clip(name(f), 34), at: pos[f], strong: true, dy: -18, run: () => open(f), title: `Open ${name(f)}` }]
        : lobes.map(l => ({ text: `${clip(l.name, 24)} · ${l.members.length}`, at: l.at, strong: l.cluster === topic, color: pal[l.cluster % pal.length], run: () => pick(l.cluster), title: `Show only ${l.name}` }));
      frame.labels(labels); frame.stat(stat());
    }
    function open(i) { selected = i; topic = null; paint(); invalidate(); onOpen(ids[i]); }
    function pick(cluster) { topic = topic === cluster ? null : cluster; selected = null; paint(); invalidate(); }
    const targets = ids.map((id, i) => ({ at: pos[i], r: size(i), key: { kind: "note", id, tip: `${name(i)} · ${plural(degree[i], "link")}` } }));
    const hub = ids.reduce((best, _, i) => (degree[i] > degree[best] ? i : best), 0);
    frame.explain({
      plain: "Each topic is a lobe of the brain. Notes that join many others sit deep in the middle, and links run between notes as wiring.",
      about: "Lobes are sized by their real share of the cortex; notes with no topic are in the cerebellum, and people and unwritten notes float outside the skull.",
      legend: [...lobes.slice(0, 6).map(l => ({ color: pal[l.cluster % pal.length], text: clip(l.name, 18) })), { color: theme.fg, text: "picked" }],
      insights: ids.length ? [{ text: `${name(hub)} has the most links (${degree[hub]})`, label: "Show it", run: () => open(hub) }] : [],
    });
    paint();
    return {
      targets: () => targets,
      keep: () => skin.concat(pos, lobes.map(l => l.at)),
      click(k) { if (k.kind === "note") open(index.get(k.id)); },
      hover(k) { const h = k && k.kind === "note" ? index.get(k.id) : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = index.has(next.selected) ? index.get(next.selected) : null; topic = null; paint(); } },
      stat,
      today: () => null,
      api: { skin: () => skin, ids: () => ids.slice(), links: () => links.length, lobes: () => lobes.map(l => ({ cluster: l.cluster, name: l.name, notes: l.members.length })), pick, topic: () => topic, selected: () => (selected == null ? null : ids[selected]), lit: () => { const s = lit(); return s ? [...s].map(i => ids[i]) : null; }, at: id => pos[index.get(id)] },
      dispose() {},
    };
  },
};
