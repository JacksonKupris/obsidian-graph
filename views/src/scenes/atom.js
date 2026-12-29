// Atom: one note as an atom, a model to turn in the hand. The nucleus is the note: a red ball for every note that links to it and
// a blue ball for every note it links to. Round it, each shell holds the notes that many links away (one, two, three), the most
// relied-on first, as many as an atom's second, third and fourth shells hold (8, 18, 32). Pick an electron and it becomes the nucleus.
// Every electron is drawn as its cloud: specks where it would be found, sampled from the hydrogen orbital it fills (s, then p, d, f;
// models/hydrogen.js), in its note's topic colour. A speck fades and shows again, as one more look at where the electron is.
// The note stands in a lobe of its own cloud. Each shell's size is drawn to fit; the shapes are the formula's.
//   data.nodes[]     cluster, and what importance needs · data.links  the written links (kind "link")
//   inputs.selected  the host's selected note: the nucleus, when it has links
//   onOpen(id) a note · onAction("graph") when no notes link to one another
import { Group, SphereGeometry, MeshStandardMaterial, Vector3, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, AdditiveBlending, Color } from "three";
import { adjacency } from "../network.js";
import { importanceOf } from "../notes.js";
import { copies, scrap } from "../models/parts.js";
import { sampler, orbitalOf, angular, anyway, peak } from "../models/hydrogen.js";
import { GLOW } from "../light.js";
import { plural, clip } from "../text.js";
import { tooFew } from "./few.js";
import { tag } from "../veil.js";

export const SHELLS = [8, 18, 32], RADII = [6, 10, 14.5], NUCLEONS = 40, PROTON = "#ef4444", NEUTRON = "#60a5fa";
export const SPECKS = 3000;   // to an electron's cloud
const FLOOR = 0.2;   // a cloud leaves out its thinnest parts, so its shape reads
const GOLDEN = 2.399963, BALL = 0.95, CORE = 0.6, GLIDE = 0.6;
// the same numbers every time, so a note's cloud and its place do not jump between two openings
const seeded = s => () => (s = (s * 48271) % 2147483647) / 2147483647;
// orbital space has its axis along z; the model stands it up along y
const up = ([x, y, z]) => [x, z, y];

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
  const electrons = [];
  shells.forEach((s, k) => {
    const n = k + 2, taken = [], rand = seeded(1013 * n);
    s.ids.forEach((id, j) => {
      const o = orbitalOf(n, j);
      let dir;
      if (flat) { const a = (j / s.ids.length) * Math.PI * 2 + k * 0.7; dir = [Math.cos(a), 0, Math.sin(a)]; }
      else {
        // of many places in a lobe of its orbital, the one farthest from the notes already in this shell
        const top = peak(o.l, o.m);
        let best = null, room = -1;
        for (let t = 0, found = 0; t < 4000 && found < 80; t++) {
          const d = anyway(rand);
          if (angular(o.l, o.m, d) ** 2 < 0.45 * top) continue;
          found++;
          const at = up(d), clear = taken.reduce((m, q) => Math.min(m, Math.hypot(at[0] - q[0], at[1] - q[1], at[2] - q[2])), 3);
          if (clear > room) { room = clear; best = at; }
        }
        dir = best; taken.push(best);
      }
      electrons.push({ id, shell: k, ...o, at: dir.map(v => v * RADII[k]), r: 0.3 + 0.3 * Math.sqrt(Math.max(0, imp(own.get(id)))) });
    });
  });
  // the places beside each shell for its label, a full turn of them: just outside it, then further out
  const TURN = 36, gaps = shells.map((s, k) => [0.3, 1.3, 2.3].flatMap(off => Array.from({ length: TURN }, (_, j) => {
    const r = RADII[k] + off, a = -Math.PI / 2 - 0.5 * k + (j / TURN) * Math.PI * 2;
    return flat ? [r * Math.cos(a), 0, r * Math.sin(a)] : [r * Math.cos(a), -r * Math.sin(a), 0];
  })));
  const far = reach[reach.length - 1];
  return { centre, own, protons, neutrons, shells, electrons, gaps, nucleus: nucleus.map(b => ({ ...b, at: b.at.map(v => v * CORE) })), nucleusR: nucleusR * CORE, dist: id => (dist.has(id) ? dist.get(id) : null),
    within: reach.filter(id => dist.get(id) >= 1 && dist.get(id) <= SHELLS.length).length, linked: linked.length, unreached: linked.filter(id => !dist.has(id)), far: { id: far, d: dist.get(far) } };
}

// Where each speck of the clouds is: per specks to an electron, from its own orbital, the shell's mean distance drawn at its
// radius. flat: the cloud pressed onto the floor, each speck as far from the nucleus as it was. { at, shell, phase, of }
export function cloudOf(L, per = SPECKS, flat = false) {
  const n = L.electrons.length * per, at = new Float32Array(n * 3), shell = new Float32Array(n), phase = new Float32Array(n), of = new Uint16Array(n);
  const made = new Map();
  L.electrons.forEach((e, i) => {
    const key = `${e.n}:${e.l}:${e.m}`, rand = seeded(7919 + i * 104729), scale = RADII[e.shell] / (1.5 * e.n * e.n);
    if (!made.has(key)) made.set(key, sampler(e.n, e.l, e.m, seeded(31 * e.n * e.n + 7 * e.l + e.m + 50), FLOOR));
    const next = made.get(key);
    for (let j = 0, p = i * per; j < per; j++, p++) {
      let [x, y, z] = up(next());
      if (flat) { const a = Math.atan2(z, x), r = Math.hypot(x, y, z); x = r * Math.cos(a); y = 0; z = r * Math.sin(a); }
      at[p * 3] = x * scale; at[p * 3 + 1] = y * scale; at[p * 3 + 2] = z * scale;
      shell[p] = e.shell; phase[p] = rand(); of[p] = i;
    }
  });
  return { at, shell, phase, of };
}

const AWAY = ["one link away", "two links away", "three links away"];

// the specks: points that fade out and back, each in its own time, added to one another's light. One in twelve is a wide, faint
// puff, so a cloud glows as a body. A full shell's clouds add up to a ball (as an atom's do), so one note's cloud is lit at a time
// and the rest stay faint: the lit one's lobes are its orbital's shape.
const SPECK = {
  vertexShader: "attribute vec3 tint; attribute float phase; attribute float shell; attribute float of; uniform float lit; uniform float time; uniform float size; uniform vec3 shown; varying vec3 col; varying float a; void main() { col = tint; float on = shell < 0.5 ? shown.x : shell < 1.5 ? shown.y : shown.z; a = on * pow(max(0.5 + 0.5 * sin(6.2831853 * phase + time * (0.6 + phase)), 0.0), 2.0); float wide = step(0.9167, fract(phase * 97.0)); a *= mix(1.0, 0.08, wide); float mine = step(abs(of - lit), 0.5); a = mix(a * 0.05, on * (0.6 + 0.4 * a) * mix(1.0, 0.08, wide) * 1.6, mine); gl_PointSize = size * mix(1.0, 8.0, wide) * mix(1.0, 1.35, mine); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "uniform float strength; varying vec3 col; varying float a; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(col, a * strength * (1.0 - d * d)); }",
};
const TURN_OF = 3.5;   // seconds each cloud stays lit before the next takes its turn
const ONLY = ["every shell", "one link away", "two links away", "three links away"];

export const atom = {
  id: "atom", name: "Atom", goal: "See how well one note is tied in, and which notes sit just out of its reach.", hint: "One note as an atom: its links are the nucleus, the notes one, two and three links away its clouds",
  time: true, drift: 0.08, home: { yaw: 0.25, pitch: 0.2, dist: 34, min: 8, max: 160, minPitch: -1.4 }, night: true, stage: { fog: [90, 260], ambient: 0.5, lit: true, sun: 2.2, toSun: [-0.45, 0.85, 0.6], around: 0.6, glow: GLOW },
  actions: ["graph"],
  build({ stage, orbit, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    let flat = !orbit.tilted, L = atomLayout(data, inputs.selected, flat), model = null, core = null, cloud = null, made = null, glide = null, only = 0, lit = 0, held = null, since = null;
    if (!L.centre) return tooFew(frame, onAction, plural(data.nodes.length, "note"), ["The Atom needs notes that link to one another.", "No written links yet."]);
    const name = id => L.own.get(id).name, colour = id => theme.palette[(L.own.get(id).cluster || 0) % theme.palette.length], back = [];
    const phone = !!globalThis.matchMedia?.("(pointer: coarse)").matches, per = phone ? SPECKS / 2 : SPECKS;
    // the line at the top, the lit note included: what the screen shows and what stat() answers are one
    const stat = () => { const e = L.electrons[lit]; return e ? `${tied()} · lit: ${name(e.id)}, a ${e.n}${"spdf"[e.l]} cloud` : tied(); };
    const tied = () => `${name(L.centre)} · ${plural(L.protons, "link")} in · ${L.neutrons} out · ${L.shells.map(s => s.all).join(", ")} notes one, two and three links away`;
    const show = () => cloud.material.uniforms.shown.value.set(...[1, 2, 3].map(k => (!only || only === k ? 1 : 0.08)));
    const shownOf = () => L.electrons.map((e, i) => i).filter(i => !only || L.electrons[i].shell === only - 1);
    // light one note's cloud and say whose it is
    function light(i) {
      lit = i; if (!L.electrons[i]) return;
      cloud.material.uniforms.lit.value = i;
      frame.stat(stat());
    }
    // from: where the new nucleus was, as an electron; it comes to the middle from there
    function draw(from = null) {
      if (model) scrap(stage.scene, model);
      model = new Group(); frame.tip(null);   // what was said about the old atom goes with it
      const ball = () => new SphereGeometry(1, 28, 20);
      core = new Group(); glide = from ? { from: new Vector3(...from), since: null } : null;
      const lamp = color => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 });
      for (const [proton, color] of [[true, PROTON], [false, NEUTRON]]) {
        const some = L.nucleus.filter(b => b.proton === proton);
        if (some.length) core.add(copies(ball(), lamp(color), some, (p, i, m) => { m.makeScale(BALL * CORE, BALL * CORE, BALL * CORE).setPosition(...p.at); return "#ffffff"; }));
      }
      model.add(core);
      made = cloudOf(L, per, flat);
      const tint = new Float32Array(made.at.length), c = new Color(), tints = L.electrons.map(e => c.set(colour(e.id)).toArray());
      made.of.forEach((i, p) => tint.set(tints[i], p * 3));
      const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(made.at, 3)).setAttribute("tint", new Float32BufferAttribute(tint, 3))
        .setAttribute("phase", new Float32BufferAttribute(made.phase, 1)).setAttribute("shell", new Float32BufferAttribute(made.shell, 1))
        .setAttribute("of", new Float32BufferAttribute(Float32Array.from(made.of), 1));
      cloud = new Points(geo, new ShaderMaterial({ ...SPECK, transparent: true, depthWrite: false, blending: AdditiveBlending,
        uniforms: { time: { value: 0 }, size: { value: 2.6 * Math.min(globalThis.devicePixelRatio || 1, 2) }, strength: { value: 0.5 }, shown: { value: new Vector3(1, 1, 1) }, lit: { value: 0 } } }));
      cloud.frustumCulled = false; cloud.userData.backdrop = true; show();
      model.add(cloud);
      model.add(tag(copies(ball(), new MeshStandardMaterial({ color: "#ffffff", emissive: "#404040", roughness: 0.3, metalness: 0.15 }), L.electrons, (e, i, m) => { m.makeScale(e.r, e.r, e.r).setPosition(...e.at); return colour(e.id); }), L.electrons.map(e => e.id)));
      stage.scene.add(model);
      const labels = [{ text: clip(name(L.centre), 34), at: flat ? [0, 0, -L.nucleusR] : [0, L.nucleusR, 0], strong: true, dy: -18, run: () => onOpen(L.centre), title: `Open ${name(L.centre)}` }];
      L.shells.forEach((s, k) => { if (s.ids.length) labels.push({ text: `${AWAY[k]} (${s.ids.length < s.all ? `${s.ids.length} of ${s.all}` : s.all})`, at: L.gaps[k][0], spots: L.gaps[k], from: [0, 0, 0], color: theme.muted }); });
      for (const e of L.electrons.filter(e => e.shell === 0).slice(0, flat ? SHELLS[0] : 4)) labels.push({ note: e.id, text: clip(name(e.id), 32), at: e.at, dy: -16, run: () => pick(e.id), title: `Open ${name(e.id)}` });
      frame.labels(labels, L.electrons);
      held = null; since = null; lit = 0; frame.stat(stat()); if (shownOf().length) light(shownOf()[0]);
      const loose = L.unreached[0], out = [];
      out.push({ text: `${L.within} of ${plural(L.linked - 1, "other linked note")} are within three links of ${name(L.centre)}.${L.far.d > 3 ? ` The farthest, ${name(L.far.id)}, is ${L.far.d} links away.` : ""}`, ...(L.far.d > 3 ? { label: "Open farthest", run: () => pick(L.far.id) } : {}) });
      if (L.shells[0].all === 1) out.push({ text: `One link holds ${name(L.centre)} to the rest of the vault. A second link from a related note keeps it reachable if that one goes.`, label: "Open its neighbour", run: () => pick(L.shells[0].ids[0]) });
      if (loose) out.push({ text: `${plural(L.unreached.length, "linked note")} can't be reached from here by any chain of links. ${name(loose)} is the most relied-on of them.`, label: "Open note", run: () => pick(loose) });
      frame.explain({
        plain: "Picture one note as an atom. Its own links are packed in the middle. The notes one link away circle closest, the notes two links away further out, and so on. A thick, close cloud means the note is well tied in.",
        about: `The nucleus is ${name(L.centre)}: a red ball for each note that links to it and a blue ball for each note it links to (at most ${NUCLEONS} are drawn, in the same share). Each shell holds the notes that many written links away, the most relied-on first; a shell shows at most ${SHELLS.join(", ")} of them, as an atom's shells do, and its label says how many there are in all. Each note has a cloud of its topic's colour: the places an electron of a hydrogen atom would be found, worked out from the orbital it fills (first the round s, then p, d and f, two notes to each). The thinnest fifth of each shape is left out, so its lobes show. Each shell's size is drawn to fit. A note's ball is bigger the more the vault leans on it.`,
        legend: [{ color: PROTON, text: "red ball = a note that links to it" }, { color: NEUTRON, text: "blue ball = a note it links to" }, { color: theme.palette[0], text: "dot and its cloud = a note, further out = more links away, colour = topic" }], insights: out,
      });
      frame.controls({ lines: ["Pick a note to put it in the middle"], buttons: [
        { label: "‹ Back", title: "Back to the note before", off: !back.length, run: () => { centreOn(back.pop(), false); invalidate(); } },
        { label: name(L.centre), main: true, title: `Open ${name(L.centre)}`, wide: true, run: () => onOpen(L.centre) },
        { label: `Clouds: ${ONLY[only]}`, title: "Show the clouds of one shell at a time", run: () => { only = (only + 1) % ONLY.length; draw(); invalidate(); } },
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
    stage.sky({ top: "#02030a", haze: "#0a0d1e" });   // empty dark, so nothing competes with the specks
    draw();
    return {
      targets: () => [{ at: [0, 0, 0], r: L.nucleusR, key: { kind: "note", id: L.centre, notes: null, tip: `${name(L.centre)} · ${plural(L.protons, "link")} in, ${L.neutrons} out` } },
        ...L.electrons.map(e => ({ at: e.at, r: Math.max(e.r * 1.3, 0.9), key: { kind: "note", id: e.id, tip: `${name(e.id)} · ${AWAY[e.shell]}` } }))],
      click(k) { if (k.kind === "note") pick(k.id); },
      // the pointer on a note holds its cloud lit; off it, the turns go on
      hover(k) { const i = k ? L.electrons.findIndex(e => e.id === k.id) : -1; held = i >= 0 ? i : null; if (held != null) light(held); since = null; },
      update(next) { if ("selected" in next && next.selected) centreOn(next.selected); },
      stat, today: () => null,
      api: { layout: () => L, centre: () => L.centre, back: () => back.length, gliding: () => (glide ? core.position.length() : 0),
        // the clouds as drawn: how many specks, how far off the floor they reach, and which shells are bright
        cloud: () => ({ specks: cloud.geometry.getAttribute("position").count, height: made.at.reduce((m, v, i) => (i % 3 === 1 ? Math.max(m, Math.abs(v)) : m), 0), shown: cloud.material.uniforms.shown.value.toArray(), lit: L.electrons[lit] ? L.electrons[lit].id : null, time: cloud.material.uniforms.time.value }) },
      relabel() { flat = !orbit.tilted; L = atomLayout(data, L.centre, flat); draw(); },   // laid flat or stood up: the clouds are pressed down or filled out
      // the whole outermost filled shell is always in the opening view
      keep: () => { const R = 1.08 * RADII[Math.max(0, L.shells.filter(s => s.ids.length).length - 1)]; return Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, x = R * Math.cos(a), y = R * Math.sin(a); return flat ? [x, 0, y] : [x, y, 0]; }); },
      tick(t, dt, unseen) {
        cloud.material.uniforms.time.value = t;
        if (since == null) since = t;
        else if (held == null && t - since > TURN_OF) { since = t; const all = shownOf(); if (all.length) light(all[(all.indexOf(lit) + 1) % all.length]); }
        if (!glide) return;
        if (glide.since == null) glide.since = t;
        const u = unseen ? 1 : Math.min(1, (t - glide.since) / GLIDE), e = u * u * (3 - 2 * u);
        core.position.copy(glide.from).multiplyScalar(1 - e); core.scale.setScalar(0.25 + 0.75 * e);
        if (u === 1) glide = null;
      },
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
