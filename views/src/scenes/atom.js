// Atom: one note as an atom, a model to turn in the hand. The nucleus is the note: a red ball for every note that links to it and
// a blue ball for every note it links to. Round it, each shell holds the notes that many links away (one, two, three), the most
// relied-on first, as many as an atom's second, third and fourth shells hold (8, 18, 32). Pick an electron and it becomes the nucleus.
// It is drawn as a desk teaching model: brass rings jointed by pins on an arm and a wooden base (laid flat: the atom on paper).
// The haze on a ring is thicker the more notes are that many links away.
//   data.nodes[]     cluster, and what importance needs · data.links  the written links (kind "link")
//   inputs.selected  the host's selected note: the nucleus, when it has links
//   onOpen(id) a note · onAction("graph") when no notes link to one another
import { Mesh, Group, SphereGeometry, MeshStandardMaterial, MeshBasicMaterial, Vector3, Euler, Box3, DoubleSide } from "three";
import { adjacency } from "../network.js";
import { importanceOf } from "../notes.js";
import { copies, scrap, sparks } from "../models/parts.js";
import { BRASS, WOOD, EMPTY, ring, jointed, stand, trails } from "../models/atom-model.js";
import { plural, clip } from "../text.js";
import { tooFew } from "./few.js";
import { tag } from "../veil.js";

export const SHELLS = [8, 18, 32], RADII = [6, 9, 12], NUCLEONS = 40, PROTON = "#ef4444", NEUTRON = "#60a5fa";
// each ring leans 1.15 from facing the home view, the three turned a third of a half-turn apart: the atom of the textbook picture
const TILT = [[1.15, 0, 0.3, "ZXY"], [1.15, 0, 0.3 + Math.PI / 3, "ZXY"], [1.15, 0, 0.3 + (2 * Math.PI) / 3, "ZXY"]], GOLDEN = 2.399963, BALL = 0.95;
// seen flat, from straight above, the shells lie on the floor as circles round the nucleus, like the atom drawn on paper
const LAID = SHELLS.map(() => [Math.PI / 2, 0, 0]);
const leans = flat => (flat ? LAID : TILT);
const PIN = [0.2, 0.17, 0.15], CLOUD = 720, GLIDE = 0.6;
// The line two tilted rings cross on: a pin along it joints them. Laid flat they share a plane and there is nothing to joint.
const AXES = (() => { const n = TILT.map(t => new Vector3(0, 0, 1).applyEuler(new Euler(...t))); return [0, 1].map(k => n[k].clone().cross(n[k + 1]).normalize()); })();
const JOINTS = [[AXES[0]], [AXES[0], AXES[1]], [AXES[1]]];
// how far round ring k the first of n electrons sits, so that they stand as clear of its joints as they can
function phase(k, n, flat) {
  if (flat || !n) return 0;
  const back = new Euler(...TILT[k]), axisX = new Vector3(1, 0, 0).applyEuler(back), axisY = new Vector3(0, 1, 0).applyEuler(back), step = (Math.PI * 2) / n;
  const angles = JOINTS[k].flatMap(d => { const a = Math.atan2(d.dot(axisY), d.dot(axisX)); return [a, a + Math.PI]; });
  let best = 0, room = -1;
  for (let i = 0; i < 24; i++) {
    const off = (i / 24) * step, clear = Math.min(...angles.map(a => { const r = (((a - k * 0.7 - off) % step) + step) % step; return Math.min(r, step - r); }));
    if (clear > room) { room = clear; best = off; }
  }
  return best;
}
// n balls of radius BALL drawn together until they touch, without sinking into one another: [x, y, z] each, the first nearest the middle
export function packed(n) {
  const at = Array.from({ length: n }, (_, i) => {
    const rho = n > 1 ? BALL * Math.cbrt(i + 0.35) : 0, y = 1 - 2 * ((i * 0.618034 + 0.5) % 1), flat = Math.sqrt(1 - y * y), a = i * GOLDEN;
    return new Vector3(rho * flat * Math.cos(a), rho * y, rho * flat * Math.sin(a));
  });
  const gap = new Vector3(), apart = BALL * 1.8;
  for (let round = 0; round < 140; round++) {
    if (round < 110) for (const p of at) p.multiplyScalar(0.975);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      gap.subVectors(at[j], at[i]); const d = gap.length();
      if (d >= apart) continue;
      gap.multiplyScalar((apart - d) / 2 / (d || 1)); at[i].sub(gap); at[j].add(gap);
    }
  }
  return at.map(p => p.toArray());
}

// Who is where. Pure (no GPU), so tests check it.
//   centre (id, or null when nothing links) · protons (notes linking to it) · neutrons (notes it links to)
//   shells [{ all (how many notes are that many links away), ids (the ones shown) }] · dist(id) links from the centre
//   within (notes within three links) · linked (notes with any link) · unreached [ids no chain of links reaches] · far { id, d }
//   (flat: the shells lie level, for the picture from straight above)
//   electrons [{ id, shell, at: [x, y, z], r }] · nucleus [{ at, proton }] · nucleusR
export function atomLayout(data, want, flat = false) {
  const { own, adj } = adjacency(data.nodes, data.links), imp = importanceOf(data.nodes);
  const rank = (p, q) => imp(own.get(q)) - imp(own.get(p)) || (p < q ? -1 : 1);
  const linked = [...own.keys()].filter(id => adj.get(id).size).sort(rank);
  if (!linked.length) return { centre: null, linked: 0 };
  const centre = want && own.has(want) && adj.get(want).size ? want : linked[0];
  const dist = new Map([[centre, 0]]), reach = [centre];
  for (let i = 0; i < reach.length; i++) for (const nb of adj.get(reach[i])) if (!dist.has(nb)) { dist.set(nb, dist.get(reach[i]) + 1); reach.push(nb); }
  const shells = SHELLS.map((cap, k) => { const all = reach.filter(id => dist.get(id) === k + 1).sort(rank); return { all: all.length, ids: all.slice(0, cap) }; });
  const ins = new Set(), outs = new Set();
  for (const l of data.links) if (l.kind === "link" && l.source !== l.target && own.has(l.source) && own.has(l.target)) { if (l.target === centre) ins.add(l.source); if (l.source === centre) outs.add(l.target); }
  const protons = ins.size, neutrons = outs.size, total = protons + neutrons, shown = Math.min(total, NUCLEONS);
  // the balls of the nucleus, packed till they touch; red and blue are dealt evenly, in the share the note has of each
  const redShown = total ? Math.max(protons ? 1 : 0, Math.min(shown - (neutrons ? 1 : 0), Math.round((shown * protons) / total))) : 0, places = packed(shown);
  let red = 0;
  const nucleus = places.map((at, i) => { const proton = Math.floor(((i + 1) * redShown) / shown) > red; if (proton) red++; return { at, proton }; });
  const nucleusR = places.reduce((m, p) => Math.max(m, Math.hypot(...p)), 0) + BALL;
  const starts = shells.map((s, k) => phase(k, s.ids.length, flat));
  const v = new Vector3(), electrons = [];
  shells.forEach((s, k) => {
    const e = new Euler(...leans(flat)[k]);
    s.ids.forEach((id, j) => {
      const a = (j / s.ids.length) * Math.PI * 2 + k * 0.7 + starts[k]; v.set(RADII[k] * Math.cos(a), RADII[k] * Math.sin(a), 0).applyEuler(e);
      electrons.push({ id, shell: k, at: [v.x, v.y, v.z], r: 0.5 + 0.5 * Math.sqrt(Math.max(0, imp(own.get(id)))) });
    });
  });
  // the places beside each ring for its label, a full turn of them from opposite the first electron: just outside it, then further out
  const TURN = 36, gaps = shells.map((s, k) => {
    const e = new Euler(...leans(flat)[k]), from = Math.PI * (1 + 1 / Math.max(1, s.ids.length)) + k * 0.7 + starts[k];
    return [0.3, 1.3, 2.3].flatMap(off => Array.from({ length: TURN }, (_, j) => {
      const r = RADII[k] + off, a = from + (j / TURN) * Math.PI * 2;
      v.set(r * Math.cos(a), r * Math.sin(a), 0).applyEuler(e); return [v.x, v.y, v.z];
    }));
  });
  const far = reach[reach.length - 1];
  const pins = flat ? [] : [1, -1].flatMap(side => [[0, nucleusR - BALL, RADII[0]], [0, RADII[0], RADII[1]], [1, RADII[1], RADII[2]]].map(([axis, from, to]) => ({ dir: AXES[axis].clone().multiplyScalar(side), from, to })));
  // the haze on each ring: as many of its points as that shell's share of the notes within three links
  const inAll = shells.reduce((m, s) => m + s.all, 0), haze = shells.map(s => (s.all ? Math.max(12, Math.round((CLOUD * s.all) / inAll)) : 0));
  return { centre, own, protons, neutrons, shells, electrons, gaps, nucleus, nucleusR, pins, haze, dist: id => (dist.has(id) ? dist.get(id) : null),
    within: reach.filter(id => dist.get(id) >= 1 && dist.get(id) <= SHELLS.length).length, linked: linked.length, unreached: linked.filter(id => !dist.has(id)), far: { id: far, d: dist.get(far) } };
}

const AWAY = ["one link away", "two links away", "three links away"];

export const atom = {
  id: "atom", name: "Atom", goal: "See how well one note is tied in, and which notes sit just out of its reach.", hint: "One note as an atom: its links are the nucleus, the notes one, two and three links away its shells",
  time: true, drift: 0.08, home: { yaw: 0.25, pitch: 0.2, dist: 33, min: 10, max: 160, minPitch: -1.4 }, night: true, stage: { fog: [70, 240], ambient: 0.5, lit: true, sun: 2.4, toSun: [-0.45, 0.85, 0.6], around: 0.6, glow: { strength: 0.35, radius: 0.5, threshold: 0.9 } },
  actions: ["graph"],
  build({ stage, orbit, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    let flat = !orbit.tilted, L = atomLayout(data, inputs.selected, flat), model = null, fx = null, cloud = null, core = null, rings = [], glide = null;
    if (!L.centre) return tooFew(frame, onAction, plural(data.nodes.length, "note"), ["The Atom needs notes that link to one another.", "No written links yet."]);
    const name = id => L.own.get(id).name, colour = id => theme.palette[(L.own.get(id).cluster || 0) % theme.palette.length], back = [];
    const gloss = () => new MeshStandardMaterial({ color: "#ffffff", roughness: 0.34, metalness: 0.15 });
    const brass = (color = BRASS) => stage.material("metal", color);
    const stat = () => `${name(L.centre)} · ${plural(L.protons, "link")} in · ${L.neutrons} out · ${L.shells.map(s => s.all).join(", ")} notes one, two and three links away`;
    // from: where the new nucleus was, as an electron; it comes to the middle from there
    function draw(from = null) {
      if (model) scrap(stage.scene, model);
      model = new Group(); frame.tip(null);   // what was said about the old atom goes with it
      const ball = () => new SphereGeometry(1, 28, 20);
      core = new Group(); glide = from ? { from: new Vector3(...from), since: null } : null;
      core.add(copies(ball(), gloss(), L.nucleus, (p, i, m) => { m.makeScale(BALL, BALL, BALL).setPosition(...p.at); return p.proton ? PROTON : NEUTRON; }));
      // a glass case round the nucleus
      core.add(new Mesh(new SphereGeometry(L.nucleusR * 1.08, 40, 28), new MeshStandardMaterial({ color: "#cfe4ff", roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.13, depthWrite: false })));
      model.add(core);
      rings = L.shells.map((s, k) => ring(RADII[k], leans(flat)[k], { flat, width: flat ? PIN[k] * 0.7 : PIN[k], material: flat ? new MeshBasicMaterial({ color: s.ids.length ? BRASS : EMPTY, side: DoubleSide }) : brass(s.ids.length ? BRASS : EMPTY) }));
      model.add(...rings);
      if (!flat) {
        model.add(jointed(L.pins, brass()));
        // the arm holds the outer ring at its lowest point
        const n = new Vector3(0, 0, 1).applyEuler(new Euler(...TILT[2])), down = new Vector3(0, -1, 0);
        model.add(stand(down.addScaledVector(n, -down.dot(n)).normalize().multiplyScalar(RADII[2]).toArray(), -RADII[2] - 1.8, { brass: brass(), wood: stage.material("matte", WOOD) }));
      }
      // lights running round each shell, three to a shell, quicker the closer in, each with a tail that fades along the ring
      const rot = leans(flat).map(t => new Euler(...t)), lamp = new Vector3();
      let now = 0;
      const lit = (i, back) => { const k = Math.floor(i / 3), a = now * (0.9 - 0.25 * k) + ((i % 3) * Math.PI * 2) / 3 - back; return lamp.set(RADII[k] * Math.cos(a), RADII[k] * Math.sin(a), 0).applyEuler(rot[k]).toArray(); };
      const heads = sparks(9, (i, t) => { now = t; return lit(i, 0); }, { size: 3.4, color: "#ffe7b8" }), tail = trails(9, lit);
      fx = { tick(t) { heads.tick(t); tail.tick(); } };
      model.add(heads.object, tail.object);
      // the electron cloud: a haze of faint points on each shell, shimmering, as thick as the shell is full
      const shellOf = L.haze.flatMap((n, k) => Array(n).fill(k)), pick = i => [(((i * 2654435761) >>> 0) % 10007) / 10007, (((i * 40503) >>> 0) % 7919) / 7919, (((i * 69069) >>> 0) % 6007) / 6007];
      cloud = sparks(shellOf.length, (i, t) => { const [u, w, v] = pick(i), r = RADII[shellOf[i]] + 1.5 * (w - 0.5) * (v + 0.3), a = u * Math.PI * 2 + 0.05 * t * (1 + (i % 3)); return lamp.set(r * Math.cos(a), r * Math.sin(a), (v - 0.5) * 1.4 + 0.1 * Math.sin(t * 2 + i)).applyEuler(rot[shellOf[i]]).toArray(); }, { size: 1.5, color: "#7fb6ff", opacity: 0.45 });
      cloud.object.visible = shellOf.length > 0;
      model.add(cloud.object);
      model.add(tag(copies(ball(), gloss(), L.electrons, (e, i, m) => { m.makeScale(e.r, e.r, e.r).setPosition(...e.at); return colour(e.id); }), L.electrons.map(e => e.id)));
      stage.scene.add(model);
      const labels = [{ text: clip(name(L.centre), 34), at: flat ? [0, 0, -L.nucleusR] : [0, L.nucleusR, 0], strong: true, dy: -18, run: () => onOpen(L.centre), title: `Open ${name(L.centre)}` }];
      L.shells.forEach((s, k) => { if (s.ids.length) labels.push({ text: `${AWAY[k]} (${s.ids.length < s.all ? `${s.ids.length} of ${s.all}` : s.all})`, at: L.gaps[k][0], spots: L.gaps[k], from: [0, 0, 0], color: theme.muted }); });
      for (const e of L.electrons.filter(e => e.shell === 0).slice(0, flat ? SHELLS[0] : 4)) labels.push({ note: e.id, text: clip(name(e.id), 32), at: e.at, dy: -16, run: () => pick(e.id), title: `Open ${name(e.id)}` });
      frame.labels(labels, L.electrons); frame.stat(stat());
      const loose = L.unreached[0], out = [];
      out.push({ text: `${L.within} of ${plural(L.linked - 1, "other linked note")} are within three links of ${name(L.centre)}.${L.far.d > 3 ? ` The farthest, ${name(L.far.id)}, is ${L.far.d} links away.` : ""}`, ...(L.far.d > 3 ? { label: "Open farthest", run: () => pick(L.far.id) } : {}) });
      if (L.shells[0].all === 1) out.push({ text: `One link holds ${name(L.centre)} to the rest of the vault. A second link from a related note keeps it reachable if that one goes.`, label: "Open its neighbour", run: () => pick(L.shells[0].ids[0]) });
      if (loose) out.push({ text: `${plural(L.unreached.length, "linked note")} can't be reached from here by any chain of links. ${name(loose)} is the most relied-on of them.`, label: "Open note", run: () => pick(loose) });
      frame.explain({
        plain: "Picture one note as an atom. Its own links are packed in the middle. The notes one link away circle closest, the notes two links away further out, and so on. A full, close shell means the note is well tied in.",
        about: `The nucleus is ${name(L.centre)}: a red ball for each note that links to it and a blue ball for each note it links to (at most ${NUCLEONS} are drawn, in the same share). Each shell holds the notes that many written links away, the most relied-on first; a shell shows at most ${SHELLS.join(", ")} of them, as an atom's shells do, and its label says how many there are in all. An electron takes its topic's colour and is bigger the more the vault leans on it. The haze on a ring is thicker the more notes are that many links away.`,
        legend: [{ color: PROTON, text: "red ball = a note that links to it" }, { color: NEUTRON, text: "blue ball = a note it links to" }, { color: theme.palette[0], text: "dot = a note, further out = more links away, colour = topic" }], insights: out,
      });
      frame.controls({ lines: ["Pick a note to put it in the middle"], buttons: [
        { label: "‹ Back", title: "Back to the note before", off: !back.length, run: () => { centreOn(back.pop(), false); invalidate(); } },
        { label: name(L.centre), title: `Open ${name(L.centre)}`, wide: true, run: () => onOpen(L.centre) },
      ] });
    }
    // an electron (or any linked note the host selects) becomes the nucleus
    function centreOn(id, keep = true) {
      if (id === L.centre || !L.own.has(id)) return;
      const next = atomLayout(data, id, flat), was = L.electrons.find(e => e.id === id);
      if (next.centre !== id) return;
      if (keep) back.push(L.centre);
      L = next; draw(was && was.at);
    }
    function pick(id) { centreOn(id); invalidate(); onOpen(id); }
    stage.sky({ top: "#0b0a10", haze: "#2b2430" });   // a dim room behind the model
    draw();
    return {
      targets: () => [{ at: [0, 0, 0], r: L.nucleusR, key: { kind: "note", id: L.centre, notes: null, tip: `${name(L.centre)} · ${plural(L.protons, "link")} in, ${L.neutrons} out` } },
        ...L.electrons.map(e => ({ at: e.at, r: Math.max(e.r * 1.3, 0.9), key: { kind: "note", id: e.id, tip: `${name(e.id)} · ${AWAY[e.shell]}` } }))],
      click(k) { if (k.kind === "note") pick(k.id); },
      update(next) { if ("selected" in next && next.selected) centreOn(next.selected); },
      stat, today: () => null,
      api: { layout: () => L, centre: () => L.centre, back: () => back.length, gliding: () => (glide ? core.position.length() : 0),
        // how thick each ring is from top to bottom, as drawn
        rings: () => { model.updateMatrixWorld(true); return rings.map(r => { const b = new Box3().setFromObject(r, true); return b.max.y - b.min.y; }); } },
      relabel() { flat = !orbit.tilted; L = atomLayout(data, L.centre, flat); draw(); },   // laid flat or stood up: the shells change their lean
      // the whole outer ring and the stand under it are always in the opening view
      keep: () => { const R = RADII[2] * 1.03; return Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return new Vector3(R * Math.cos(a), R * Math.sin(a), 0).applyEuler(new Euler(...leans(flat)[2])).toArray(); }).concat(flat ? [] : [[-6, -R - 3.2, 0], [6, -R - 3.2, 0]]); },
      tick(t) {
        if (fx) fx.tick(t); if (cloud) cloud.tick(t);
        if (!glide) return;
        if (glide.since == null) glide.since = t;
        const u = Math.min(1, (t - glide.since) / GLIDE), e = u * u * (3 - 2 * u);
        core.position.copy(glide.from).multiplyScalar(1 - e); core.scale.setScalar(0.25 + 0.75 * e);
        if (u === 1) glide = null;
      },
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
