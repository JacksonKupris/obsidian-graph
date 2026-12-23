// Food web: which notes feed which, as layers in space: plants on an island of soil at the base and a clear floor for each level
// above it. A note feeds on the notes it links to, so the notes everything rests on
// (context, reference) sit at the base and the notes that only link out (logs, plans, task lists) sit at the top. Height is the
// note's trophic level, worked out by the host from which way each written link points. A red note is one others rest on
// that has gone stale (at the base, a dry plant): what stands above it feeds on something out of date. Threads show what rests on
// those, or on the most relied-on notes when nothing is stale. Pick a note: what it rests on and what rests on it light up.
//   data.nodes[]     cluster, inlinks, mentions, bc, recent, age, isolated, moc, person, ghost
//   inputs.web       { ids, level, edges, stats }: the host's VGScience.webForViews. level[i] is the height of ids[i]; edges are
//                    [from, to] pairs of indexes into ids (from links to to); stats { mean, maxLevel, incoherence, connectance, links }
//   inputs.selected  the host's selected note
//   onOpen(id) a note · onAction("graph") when there are too few linked notes to layer
import { Mesh, SphereGeometry, CircleGeometry, TorusGeometry, CylinderGeometry, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial, Matrix4, Color, DoubleSide } from "three";
import { copies, span, sparks } from "../models/parts.js";
import { island, plant, dry, bird, root, stone } from "../models/bed.js";
import { surface } from "../surfaces.js";
import { importanceOf, staleOf, staleWords, special, hash } from "../notes.js";
import { plural, clip } from "../text.js";
import { tag } from "../veil.js";

export const GAP = 4, TALL = 1.3, SPREAD = 1.15, RELIED = 4, RED = "#f87171", UP = "#fde047", DOWN = "#22d3ee", LEVEL = "#86efac";
export const STEPS = 12, THREADS = 200;   // straight pieces in a link's arc; the most links drawn before a note is picked
const GOLDEN = 2.399963;

// Where everything stands. Pure (no GPU), so tests check it.
//   notes [{ n, x, y, z, r, level, band, reliedOn, leansOn, endangered }] · bands [count a layer] · wide [radius a layer] · radius (of the widest layer)
//   up(id) ids of the notes that link to it (what rests on it) · down(id) ids it links to (what it rests on)
export function webLayout(data, web, tall = TALL) {
  const at = new Map(web.ids.map((id, i) => [id, i])), importance = importanceOf(data.nodes), stale = staleOf(data);
  const below = new Map(), above = new Map(), put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const [a, b] of web.edges) { put(below, web.ids[a], web.ids[b]); put(above, web.ids[b], web.ids[a]); }   // a links to b: a rests on b
  const own = data.nodes.filter(n => at.has(n.id) && !special(n) && !n.isolated);
  const bands = Math.max(2, Math.ceil(Math.max(1, ...own.map(n => web.level[at.get(n.id)])))), byBand = Array.from({ length: bands }, () => []);
  for (const n of own) byBand[Math.max(0, Math.min(bands - 1, Math.round(web.level[at.get(n.id)]) - 1))].push(n);
  const notes = [];
  byBand.forEach((list, b) => {
    list.sort((x, y) => x.cluster - y.cluster || importance(y) - importance(x));
    list.forEach((n, i) => {
      const lvl = web.level[at.get(n.id)], rad = SPREAD * Math.sqrt(i + 0.5) * 1.5, a = i * GOLDEN, reliedOn = (above.get(n.id) || []).length;
      notes.push({ n, x: rad * Math.cos(a), z: rad * Math.sin(a), y: lvl - 1, r: 0.3 + 0.9 * Math.sqrt(Math.max(0, importance(n))), level: lvl, band: b, reliedOn, leansOn: (below.get(n.id) || []).length, endangered: reliedOn >= RELIED && stale(n) });
    });
  });
  const wide = byBand.map((_, b) => Math.max(2, ...notes.filter(t => t.band === b).map(t => Math.hypot(t.x, t.z) + t.r)) + 1), radius = Math.max(6, ...wide);
  // GAP apart in a small web; a wide one spreads its levels until the stack is `tall` times the radius, so it never reads as a flat disc
  const gap = Math.max(GAP, tall * radius / (bands - 1));
  for (const t of notes) t.y *= gap;
  const rotten = new Set(notes.filter(t => t.endangered && t.band === 0).flatMap(t => above.get(t.n.id) || []));
  for (const t of notes) t.onStale = rotten.has(t.n.id) && !t.endangered;
  return { notes, bands: byBand.map(l => l.length), wide, radius, gap, up: id => above.get(id) || [], down: id => below.get(id) || [] };
}

// The point u (0 to 1) along the link from the note rested on (low) to the note resting on it (high): an arc that bows out of the stack.
export function arcAt(low, high, u) {
  const mx = (low.x + high.x) / 2, mz = (low.z + high.z) / 2, out = Math.hypot(mx, mz) || 1, bow = 0.22 * Math.hypot(high.x - low.x, high.y - low.y, high.z - low.z), k = 2 * u * (1 - u), v = 1 - u;
  const at = (a, m, b) => v * v * a + k * m + u * u * b;
  return [at(low.x, mx + (mx / out) * bow, high.x), at(low.y, (low.y + high.y) / 2, high.y), at(low.z, mz + (mz / out) * bow, high.z)];
}
// The links shown before a note is picked, [low, high] each: what rests on the stale notes, or on the five most relied-on when none is stale.
export function threadsOf(L) {
  const byId = new Map(L.notes.map(t => [t.n.id, t])), most = (a, b) => b.reliedOn - a.reliedOn, stale = L.notes.filter(t => t.endangered).sort(most);
  const from = stale.length ? stale : L.notes.filter(t => t.reliedOn).sort(most).slice(0, 5);
  return { stale: stale.length > 0, links: from.flatMap(t => L.up(t.n.id).filter(id => byId.has(id)).map(id => [t, byId.get(id)])).slice(0, THREADS) };
}

const mix = (a, b, f) => new Color(a).lerp(new Color(b), f);

export const foodweb = {
  id: "foodweb", name: "Food web", goal: "Find the old notes that many others still rest on, and update those first.", hint: "Which notes feed which: the notes everything rests on at the base, logs and plans on top, stale ones others rest on in red",
  time: true, home: { yaw: 0.6, pitch: 0.27, dist: 46, min: 10, max: 130 }, stage: { fog: [60, 190], ambient: 0.8, lit: true, sun: 2.4, toSun: [Math.sin(-0.1) * 0.7, 0.9, Math.cos(-0.1) * 0.7], around: 0.7 },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const box = stage.canvas.getBoundingClientRect(), upright = box.width ? Math.max(1, Math.min(1.8, box.height / box.width)) : 1;   // a phone held upright has room for a taller stack
    const L = webLayout(data, inputs.web, TALL * upright), T = L.notes, S = inputs.web.stats, add = o => { stage.scene.add(o); return o; };
    if (T.length < 3) {
      const stat = () => plural(T.length, "note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["The Food web needs notes that link to one another.", `${plural(T.length, "note")} so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(T.map(t => [t.n.id, t])), name = t => t.n.name, m4 = new Matrix4(), colour = t => (t.endangered ? RED : theme.palette[(t.n.cluster || 0) % theme.palette.length]);
    const endangered = T.filter(t => t.endangered);
    const scenery = o => { o.userData.backdrop = true; o.frustumCulled = false; return add(o); }, ids = list => list.map(t => t.n.id);
    // a clear floor and its rim for each level above the base, as wide as that level's own notes
    const floors = L.bands.map((c, b) => {
      if (!c || !b) return null;
      const y = b * L.gap;
      const glass = scenery(new Mesh(new CircleGeometry(L.wide[b], 72).rotateX(-Math.PI / 2).translate(0, y, 0), new MeshBasicMaterial({ color: mix(LEVEL, theme.fg, 0.4), transparent: true, opacity: 0.05, side: DoubleSide, depthWrite: false })));
const rim = Array.from({ length: 121 }, (_, i) => [Math.cos(i * Math.PI / 60) * L.wide[b], y, Math.sin(i * Math.PI / 60) * L.wide[b]]);
      scenery(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(rim.slice(1).flatMap((p, i) => [...rim[i], ...p]), 3)), new LineBasicMaterial({ color: mix(LEVEL, theme.bg, 0.3) })));
      return glass;
    });
    // The base grows from an island of soil: a stem as tall as the note's level, a plant on it, and a root as long as the note is relied on.
    const plants = T.filter(t => t.band === 0), low = Math.min(0, ...plants.map(t => t.y - t.r)) - 0.6, wide = L.wide[0] + 1, depth = Math.min(L.gap * 0.45, wide * 0.4);
    const relied = Math.max(1, ...plants.map(t => t.reliedOn)), rooted = plants.filter(t => t.reliedOn).sort((a, b) => b.reliedOn - a.reliedOn).slice(0, 40);
    if (plants.length) {
      const soil = stage.material("matte", "#ffffff"); soil.vertexColors = true;
      add(new Mesh(island(wide, depth).translate(0, low, 0), surface(soil, "grass", { units: 9 }))).frustumCulled = false;
      const bits = Array.from({ length: Math.round(18 + wide) }, (_, i) => ({ a: i * GOLDEN, h: hash("stone" + i) / 4294967296 }));
      scenery(copies(stone(), stage.material("matte", "#8a8275"), bits, (s, i, m) => { const size = wide * (0.012 + 0.022 * s.h); m.makeRotationY(s.a * 3).scale({ x: size, y: size * 0.8, z: size }).setPosition(Math.cos(s.a) * wide * (0.97 - 0.1 * s.h), low - depth * (0.2 + 0.36 * s.h), Math.sin(s.a) * wide * (0.97 - 0.1 * s.h)); return null; }));
      add(tag(copies(new CylinderGeometry(1, 1, 1, 6), stage.material("matte", "#5f7f4a"), plants, (t, i, m) => { span(m, [t.x, low, t.z], [t.x, t.y, t.z], 0.07 + t.r * 0.08); return t.endangered ? "#7a6a55" : null; }), ids(plants)));
      add(tag(copies(root(), stage.material("matte", "#9a7f5e"), rooted, (t, i, m) => { const thick = 0.1 + 0.22 * Math.sqrt(t.reliedOn / relied); m.makeScale(thick, depth * (0.95 + 0.9 * (t.reliedOn / relied)), thick).setPosition(t.x * 0.8, low - 0.05, t.z * 0.8); return null; }), ids(rooted)));
    }
    // every note: a plant at the base (dry when it is stale and relied on), above it a sphere, or a bird when nothing rests on it
    const kinds = [[plant(), t => t.band === 0 && !t.endangered], [dry(), t => t.band === 0 && t.endangered], [new SphereGeometry(1, 16, 12), t => t.band > 0 && t.reliedOn], [bird(), t => t.band > 0 && !t.reliedOn]].map(([geometry, is]) => {
      const list = T.filter(is), material = stage.material("hull", "#ffffff"); material.metalness = 0.1;
      return { list, mesh: add(tag(copies(geometry, material, list, (t, i, m) => { m.makeScale(t.r, t.r, t.r).setPosition(t.x, t.y, t.z); return "#ffffff"; }), ids(list))) };
    });
    if (endangered.length) scenery(tag(copies(new TorusGeometry(1.65, 0.12, 6, 40).rotateX(Math.PI / 2 - 0.6), stage.material("light", RED), endangered, (t, i, m) => { m.makeScale(t.r, t.r, t.r).setPosition(t.x, t.y, t.z); return null; }), ids(endangered)));
    // links: thin threads until a note is picked, then its own as rods; the dots run the way the food does, up from the note rested on
    const threads = threadsOf(L), points = [], threadColour = threads.stale ? RED : LEVEL;
    for (const [a, b] of threads.links) for (let i = 0; i < STEPS; i++) points.push(...arcAt(a, b, i / STEPS), ...arcAt(a, b, (i + 1) / STEPS));
    const faint = scenery(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)), new LineBasicMaterial({ color: threadColour, transparent: true, opacity: 0.4, depthWrite: false })));
    tag(faint, threads.links.map(l => ids(l)), STEPS * 2);
    const most = Math.max(1, ...T.map(t => t.reliedOn + t.leansOn)), slots = Array.from({ length: most * STEPS }, () => null), rod = Math.max(0.05, L.radius * 0.0026);
    const rods = scenery(copies(new CylinderGeometry(1, 1, 1, 5, 1, true), stage.material("light", "#ffffff"), slots, () => "#ffffff"));
    Object.assign(rods.material, { depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }); rods.renderOrder = 2;   // the picked note's links show through whatever stands before them
    let running = threads.links;
    const dots = sparks(Math.max(most, threads.links.length), (i, t) => (i < running.length ? arcAt(running[i][0], running[i][1], (i * 0.618 + t * 0.22) % 1) : [1e7, 1e7, 1e7]), { color: theme.fg, size: 2.6, opacity: 0.85 });
    add(dots.object);
    let selected = inputs.selected && byId.has(inputs.selected) ? inputs.selected : null, hovered = null;
    const focus = () => hovered || selected, lit = new Set(), word = t => (t.endangered ? " · stale, others rest on it" : "");
    const stat = () => {
      const f = focus() && byId.get(focus());
      if (f) return `${name(f)} · rests on ${plural(f.leansOn, "note")} · ${plural(f.reliedOn, "note")} rest on it${word(f)}`;
      return `mean level ${S.mean.toFixed(1)} · top ${S.maxLevel.toFixed(1)} · incoherence ${S.incoherence.toFixed(2)} · ${plural(endangered.length, "endangered note")}`;
    };
    let clock = 0;
    function paint() {
      const f = focus() && byId.get(focus()), known = list => list.filter(id => byId.has(id)).map(id => byId.get(id));
      const up = f ? known(L.up(f.n.id)).map(t => [f, t]) : [], down = f ? known(L.down(f.n.id)).map(t => [t, f]) : [];
      lit.clear(); if (f) for (const l of [...up, ...down]) for (const t of l) lit.add(t.n.id); if (f) lit.add(f.n.id);
      for (const { list, mesh } of kinds) { list.forEach((t, i) => mesh.setColorAt(i, mix(colour(t), theme.bg, f ? (lit.has(t.n.id) ? 0 : 0.8) : t.onStale ? 0.6 : 0))); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
      running = f ? [...up, ...down] : threads.links; faint.visible = !f && threads.links.length > 0;
      const notes = [];
      let k = 0;
      for (const [links, c] of [[up, UP], [down, DOWN]]) for (const [a, b] of links) { const long = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) || 1, from = Math.min(0.4, a.r / long), to = 1 - Math.min(0.4, b.r / long), u = i => from + (to - from) * i / STEPS; for (let i = 0; i < STEPS; i++) { rods.setMatrixAt(k, span(m4, arcAt(a, b, u(i)), arcAt(a, b, u(i + 1)), rod)); rods.setColorAt(k++, new Color(c)); notes.push([a.n.id, b.n.id]); } }
      rods.count = k; rods.visible = k > 0; rods.instanceMatrix.needsUpdate = true; rods.instanceColor.needsUpdate = true; tag(rods, notes);
      tag(dots.object, running.map(l => ids(l))); dots.tick(clock);
      const labels = L.bands.map((c, b) => (c ? { text: `${b === 0 ? "Level 1 · the base" : "Level " + (b + 1)} (${c})`, at: [-L.wide[b], b * L.gap, 0], color: "#bbf7d0" } : null)).filter(Boolean);
      if (f) labels.unshift({ note: f.n.id, text: clip(name(f), 34), at: [f.x, f.y + f.r, f.z], strong: true, dy: -18, run: () => open(f.n.id), title: `Open ${name(f)}` });
      frame.labels(labels); frame.stat(stat());
    }
    function open(id) { selected = id; paint(); invalidate(); onOpen(id); }
    const keystone = [...endangered].sort((a, b) => b.reliedOn - a.reliedOn)[0], base = [...T].filter(t => t.band === 0).sort((a, b) => b.reliedOn - a.reliedOn)[0];
    const insights = [];
    if (keystone) insights.push({ text: `${name(keystone)} holds up ${plural(keystone.reliedOn, "note")} and has not been edited in ${keystone.n.age} days. Open it and decide whether it is still true.`, label: "Open note", run: () => open(keystone.n.id) });
    if (base && base.reliedOn) insights.push({ text: `${name(base)} is the most relied-on note at the base: ${plural(base.reliedOn, "note")} rest on it.`, label: "Open note", run: () => open(base.n.id) });
    frame.explain({
      plain: "Picture a food chain. The notes everything rests on are the plants at the bottom; logs and plans that mostly point at other notes are the animals at the top. If a note at the bottom goes out of date, everything standing on it is built on something stale.",
      about: `A note rests on the notes it links to, so each note gets a level: the more links lead up from the base to it, the higher it sits. Level is worked out so that every link climbs by about one; incoherence ${S.incoherence.toFixed(2)} is how far the links are from a clean hierarchy (0 is a clean one, 1 shows no direction at all). A red note with a ring round it is one that ${RELIED} or more notes link to and that has not been edited within the vault's stale limit. A note nothing rests on is drawn as a bird, and what stands straight on a stale base note is dimmed. Notes at the base are drawn as plants, dry ones when stale, and the longer a root under the soil, the more notes rest on its plant. Pick a note: yellow links go to the notes resting on it, blue to the notes it rests on, and the dots run from a note to what rests on it.`,
      legend: [{ color: "#bbf7d0", text: "bottom = other notes link to it, top = it links to others" }, { color: RED, text: `red ring = ${staleWords(data)}, and others link to it` }, { color: UP, text: "yellow line = a note that links to the picked one" }, { color: DOWN, text: "blue line = a note the picked one links to" }, { color: threadColour, text: threads.stale ? `thin line = links to a note ${staleWords(data)}` : "thin line = links to one of the five most linked notes" }, ...(T.some(t => t.onStale) ? [{ color: mix(RED, theme.bg, 0.6).getStyle(), text: `dimmed = links to a bottom note ${staleWords(data)}` }] : []), { color: theme.muted, text: "plant = at the bottom, bird = nothing links to it, ball = the rest" }], insights,
    });
    frame.controls({ lines: ["Pick a note to see what rests on it"] });
    paint();
    return {
      targets: () => T.map(t => ({ at: [t.x, t.y, t.z], r: Math.max(t.r * 1.2, 0.9), key: { kind: "note", id: t.n.id, tip: `${name(t)} · level ${t.level.toFixed(1)}${word(t)}` } })),
      keep: () => [...T.map(t => [t.x, t.y, t.z]), ...(plants.length ? [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i) * wide, low - depth * 0.6, Math.sin(i) * wide]) : [])],   // the whole stack, base and all
      click(k) { if (k.kind === "note") open(k.id); },
      hover(k) { const h = k && k.kind === "note" ? k.id : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = next.selected && byId.has(next.selected) ? next.selected : null; paint(); } },
      tick(t) { clock = t; dots.tick(t); },
      stat,
      today: () => (keystone ? { text: `${name(keystone)} is stale and ${plural(keystone.reliedOn, "note")} rest on it`, label: "Open note", run: () => open(keystone.n.id) } : null),
      api: { layout: () => L, selected: () => selected, hold() {}, step: by => { clock += by; dots.tick(clock); invalidate(); }, notes: () => T.length, floors: () => floors.map(m => m && { radius: m.geometry.parameters.radius, opacity: m.material.opacity }),
        drawn: () => ({ plants: kinds[0].list.length, dry: kinds[1].list.length, spheres: kinds[2].list.length, birds: kinds[3].list.length, roots: rooted.length, threads: faint.visible ? threads.links.length : 0, stale: threads.stale, links: rods.count / STEPS }),
        dots: () => running.map(([a, b], i) => ({ low: a.n.id, high: b.n.id, at: Array.from(dots.object.geometry.getAttribute("position").array.slice(i * 3, i * 3 + 3)) })) },
      dispose() {},
    };
  },
};
