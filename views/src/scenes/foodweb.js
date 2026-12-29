// Food web: which notes feed which, as depths of a sea. A note feeds on the notes it links to, so the notes everything rests on
// (context, reference) float just under the sunlit surface, where food is made, and the notes that only link out (logs, plans,
// task lists) live down in the dark. Depth is the note's trophic level, worked out by the host from which way each written link
// points (checked in the tests against Tuesday Lake, a published real food web). A red note with a ring is one others rest on
// that has gone stale (near the surface, an empty husk): what lives under it feeds on something out of date. Threads show what
// rests on those, or on the most relied-on notes when nothing is stale. Pick a note: what it rests on and what rests on it light up.
//   data.nodes[]     cluster, inlinks, mentions, bc, recent, age, isolated, moc, person, ghost
//   inputs.web       { ids, level, edges, stats }: the host's VGScience.webForViews. level[i] is the height of ids[i]; edges are
//                    [from, to] pairs of indexes into ids (from links to to); stats { mean, maxLevel, incoherence, connectance, links }
//   inputs.keystones the host's endangered notes, { id: how many depend on it } (optional: worked out here without it)
//   inputs.selected  the host's selected note
//   onOpen(id) a note · onAction("graph") when there are too few linked notes to layer
import { Mesh, CircleGeometry, TorusGeometry, CylinderGeometry, MeshBasicMaterial, ShaderMaterial, BufferGeometry, Float32BufferAttribute, LineSegments, LineBasicMaterial, Matrix4, Color, DoubleSide, AdditiveBlending } from "three";
import { copies, span, sparks } from "../models/parts.js";
import { plankton, husk, jelly, angler, living } from "../models/sea.js";
import { GLOW } from "../light.js";
import { surface } from "../surfaces.js";
import { island, stone } from "../models/bed.js";
import { importanceOf, staleOf, staleWords, special, hash } from "../notes.js";
import { plural, clip } from "../text.js";
import { tag } from "../veil.js";

export const GAP = 4, TALL = 1.3, SPREAD = 1.15, RELIED = 3, RED = "#f87171", UP = "#fde047", DOWN = "#22d3ee", LEVEL = "#7dd3fc";
export const STEPS = 12, THREADS = 200;   // straight pieces in a link's arc; the most links drawn before a note is picked
const FLAKES = 420, SHAFTS = 9, DARK = "#04121d";   // the marine snow, the shafts of light, the colour of deep water
const GOLDEN = 2.399963;

// Where everything stands. Pure (no GPU), so tests check it.
//   notes [{ n, x, y, z, r, level, band, reliedOn, leansOn, endangered }] (y is 0 at level 1 and falls with depth) · bands [count a layer] · wide [radius a layer] · radius (of the widest layer)
//   up(id) ids of the notes that link to it (what rests on it) · down(id) ids it links to (what it rests on)
// `told` is the host's list of endangered notes, { id: how many notes depend on it }: the plugin's keystones, so the view and the
// host never disagree. Without it the same rule is worked out here: stale, and RELIED or more notes depend on it, directly or
// through others higher up.
export function webLayout(data, web, tall = TALL, told) {
  const at = new Map(web.ids.map((id, i) => [id, i])), importance = importanceOf(data.nodes), stale = staleOf(data);
  const below = new Map(), above = new Map(), put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const [a, b] of web.edges) { put(below, web.ids[a], web.ids[b]); put(above, web.ids[b], web.ids[a]); }   // a links to b: a rests on b
  const own = data.nodes.filter(n => at.has(n.id) && !special(n) && !n.isolated);
  const bands = Math.max(2, Math.ceil(Math.max(1, ...own.map(n => web.level[at.get(n.id)])))), byBand = Array.from({ length: bands }, () => []);
  for (const n of own) byBand[Math.max(0, Math.min(bands - 1, Math.round(web.level[at.get(n.id)]) - 1))].push(n);
  // how many notes depend on this one: every note above it that links to it, and what links to those, and so on
  const dependsOn = id => {
    const seen = new Set([id]), q = [id];
    while (q.length) { const x = q.shift(); for (const m of above.get(x) || []) if (!seen.has(m) && web.level[at.get(m)] > web.level[at.get(x)]) { seen.add(m); q.push(m); } }
    return seen.size - 1;
  };
  const notes = [];
  byBand.forEach((list, b) => {
    list.sort((x, y) => x.cluster - y.cluster || importance(y) - importance(x));
    list.forEach((n, i) => {
      const lvl = web.level[at.get(n.id)], rad = SPREAD * Math.sqrt(i + 0.5) * 1.5, a = i * GOLDEN, reliedOn = (above.get(n.id) || []).length;
      const holds = told && told[n.id] != null ? told[n.id] : dependsOn(n.id), endangered = told ? told[n.id] != null : holds >= RELIED && stale(n);
      notes.push({ n, x: rad * Math.cos(a), z: rad * Math.sin(a), y: 1 - lvl, r: 0.3 + 0.9 * Math.sqrt(Math.max(0, importance(n))), level: lvl, band: b, reliedOn, leansOn: (below.get(n.id) || []).length, holds, endangered });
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
  const byId = new Map(L.notes.map(t => [t.n.id, t])), most = (a, b) => b.reliedOn - a.reliedOn, stale = L.notes.filter(t => t.endangered).sort((a, b) => b.holds - a.holds);
  const from = stale.length ? stale : L.notes.filter(t => t.reliedOn).sort(most).slice(0, 5);
  return { stale: stale.length > 0, links: from.flatMap(t => L.up(t.n.id).filter(id => byId.has(id)).map(id => [t, byId.get(id)])).slice(0, THREADS) };
}

const mix = (a, b, f) => new Color(a).lerp(new Color(b), f);

// The surface seen from the water: moving ripples of light, fading out with distance.
const SEA_AT = "varying vec3 at; varying vec2 uvs; void main() { uvs = uv; vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
const END = "#include <tonemapping_fragment>\n#include <colorspace_fragment>";
const SURFACE = `varying vec3 at; uniform float time, wide, strength;
  float waves(vec2 p) {
    float a = sin(p.x * 1.3 + time * 0.9 + 1.7 * sin(p.y * 0.8 - time * 0.5)), b = sin(p.y * 1.5 - time * 0.7 + 1.9 * sin(p.x * 0.7 + time * 0.4));
    return pow(max(1.0 - abs(a + b) * 0.5, 0.0), 6.0);
  }
  void main() {
    float out_ = length(at.xz) / wide, fade = smoothstep(1.0, 0.15, out_);
    vec2 p = at.xz * (9.0 / wide);
    float light = waves(p) + 0.6 * waves(p * 2.1 + 3.0);
    gl_FragColor = vec4(vec3(0.16, 0.62, 0.72) * light * fade * strength + vec3(0.0, 0.05, 0.08) * fade * strength * 2.0, 1.0);
    ${END}
  }`;
// a shaft of sunlight: brightest at the surface and through its middle, gone before the floor
const SHAFT = `varying vec3 at; varying vec2 uvs; uniform float time, strength;
  void main() {
    float down = pow(max(uvs.y, 0.0), 1.7), band = 0.55 + 0.45 * sin(uvs.x * 25.13 + time * 0.6 + at.y * 0.05) * sin(uvs.x * 43.98 - time * 0.4);
    gl_FragColor = vec4(vec3(0.3, 0.75, 0.85) * down * band * strength, 1.0);
    ${END}
  }`;

export const foodweb = {
  id: "foodweb", name: "Food web", goal: "Find the old notes that many others still rest on, and update those first.", hint: "Which notes feed which, by depth: what everything rests on near the sunlit surface, logs and plans in the deep, stale ones others rest on in red",
  time: true, night: true, home: { yaw: 0.6, pitch: 0.27, dist: 42, min: 10, max: 130 }, stage: { fog: [60, 190], ambient: 0.6, lit: true, sun: 1.8, toSun: [-0.1, 0.95, 0.3], around: 0.5, glow: GLOW },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const box = stage.canvas.getBoundingClientRect(), upright = box.width ? Math.max(1, Math.min(1.8, box.height / box.width)) : 1;   // a phone held upright has room for a taller stack
    const L = webLayout(data, inputs.web, TALL * upright, inputs.keystones), T = L.notes, S = inputs.web.stats, add = o => { stage.scene.add(o); return o; };
    if (T.length < 3) {
      const stat = () => plural(T.length, "note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["The Food web needs notes that link to one another.", `${plural(T.length, "note")} so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(T.map(t => [t.n.id, t])), name = t => t.n.name, m4 = new Matrix4(), colour = t => (t.endangered ? RED : theme.palette[(t.n.cluster || 0) % theme.palette.length]);
    const endangered = T.filter(t => t.endangered), time = { value: 0 };
    const scenery = o => { o.userData.backdrop = true; o.frustumCulled = false; return add(o); }, ids = list => list.map(t => t.n.id);
    // the water: its surface over the shallowest note, a floor under the deepest, shafts of light and sinking snow between
    const surfaceY = Math.max(...T.map(t => t.y + t.r)) + 2.5, floorY = Math.min(...T.map(t => t.y - t.r)) - 4.5, wide = L.radius + 1, deep = surfaceY - floorY;
    stage.sky({ top: "#0b4f66", haze: "#020a12", allRound: true });
    const added = { transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide };
    const water = (fragmentShader, uniforms) => new ShaderMaterial({ vertexShader: SEA_AT, fragmentShader, uniforms: { time, ...uniforms }, ...added });
    scenery(new Mesh(new CircleGeometry(wide * 2.6, 72).rotateX(-Math.PI / 2).translate(0, surfaceY, 0), water(SURFACE, { wide: { value: wide * 2.6 }, strength: { value: 0.5 } })));
    scenery(new Mesh(new CircleGeometry(wide * 1.3, 72).rotateX(-Math.PI / 2).translate(0, floorY + 0.06, 0), water(SURFACE, { wide: { value: wide * 1.3 }, strength: { value: 0.08 } })));
    const shafts = Array.from({ length: SHAFTS }, (_, i) => ({ a: i * GOLDEN, out: Math.sqrt((i + 0.5) / SHAFTS), h: hash("shaft" + i) / 4294967296 }));
    for (const f of shafts) {
      const mouth = wide * (0.035 + 0.06 * f.h), long = deep * (0.7 + 0.3 * f.h);
      const beam = scenery(new Mesh(new CylinderGeometry(mouth, mouth * 2.6, long, 20, 1, true), water(SHAFT, { strength: { value: 0.05 + 0.05 * f.h } })));
      beam.position.set(Math.cos(f.a) * wide * f.out, surfaceY - long / 2, Math.sin(f.a) * wide * f.out); beam.rotation.z = 0.12;
    }
    const flakes = Array.from({ length: FLAKES }, (_, i) => { const h = k => hash("snow" + k + ":" + i) / 4294967296; return { x: Math.sqrt(h("r")) * wide * 1.4 * Math.cos(i * GOLDEN), z: Math.sqrt(h("r")) * wide * 1.4 * Math.sin(i * GOLDEN), start: h("y"), speed: 0.008 + 0.022 * h("v") }; });
    const snow = sparks(FLAKES, (i, t) => { const f = flakes[i]; return [f.x + 0.3 * Math.sin(t * 0.5 + i), surfaceY - ((f.start + t * f.speed) % 1) * deep, f.z]; }, { color: "#cfeff7", size: 0.8, opacity: 0.45 });
    add(snow.object);
    const sand = new MeshBasicMaterial({ vertexColors: true });   // no sunlight reaches down here: only the ripples above light it
    scenery(new Mesh(island(wide, Math.min(5, wide * 0.16), { grass: "#06161d", soil: "#040f15", deep: "#02070b" }).translate(0, floorY, 0), surface(sand, "plaster", { units: 7 })));
    const rocks = Array.from({ length: Math.round(24 + wide) }, (_, i) => ({ a: i * GOLDEN, out: Math.sqrt(hash("rock" + i) / 4294967296), h: hash("stone" + i) / 4294967296 }));
    scenery(copies(stone(), stage.material("matte", "#0a1c23"), rocks, (k, i, m) => { const size = wide * (0.012 + 0.05 * k.h * k.h); m.makeRotationY(k.a * 3).scale({ x: size, y: size * (0.6 + k.h), z: size }).setPosition(Math.cos(k.a) * wide * 0.92 * k.out, floorY, Math.sin(k.a) * wide * 0.92 * k.out); return null; }));
    // a faint ring and floor of water at each depth below the surface layer, as wide as that depth's own notes
    const floors = L.bands.map((c, b) => {
      if (!c || !b) return null;
      const y = -b * L.gap;
      const glass = scenery(new Mesh(new CircleGeometry(L.wide[b], 72).rotateX(-Math.PI / 2).translate(0, y, 0), new MeshBasicMaterial({ color: mix(LEVEL, "#ffffff", 0.2), transparent: true, opacity: 0.025, side: DoubleSide, depthWrite: false })));
      const rim = Array.from({ length: 121 }, (_, i) => [Math.cos(i * Math.PI / 60) * L.wide[b], y, Math.sin(i * Math.PI / 60) * L.wide[b]]);
      scenery(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(rim.slice(1).flatMap((p, i) => [...rim[i], ...p]), 3)), new LineBasicMaterial({ color: mix(LEVEL, DARK, 0.6) })));
      return glass;
    });
    // every note: plankton near the surface (an empty husk when it is stale and relied on), under it a jellyfish, or an anglerfish when nothing rests on it
    const kinds = [[plankton(), t => t.band === 0 && !t.endangered, {}], [husk(), t => t.band === 0 && t.endangered, {}], [jelly(), t => t.band > 0 && t.reliedOn, { pulse: 0.09, thin: 0.55 }], [angler(), t => t.band > 0 && !t.reliedOn, { pulse: 0.02 }]].map(([geometry, is, life]) => {
      const list = T.filter(is);
      return { list, mesh: add(tag(copies(geometry, living(time, life), list, (t, i, m) => { m.makeRotationY(t.x || t.z ? Math.atan2(-t.z, t.x) : 0).scale({ x: t.r, y: t.r, z: t.r }).setPosition(t.x, t.y, t.z); return "#ffffff"; }), ids(list))) };
    });
    if (endangered.length) scenery(tag(copies(new TorusGeometry(1.65, 0.12, 6, 40).rotateX(Math.PI / 2 - 0.6), stage.material("light", RED), endangered, (t, i, m) => { m.makeScale(t.r, t.r, t.r).setPosition(t.x, t.y, t.z); return null; }), ids(endangered)));
    // links: thin threads until a note is picked, then its own as rods; the dots run the way the food does, up from the note rested on
    const threads = threadsOf(L), points = [], threadColour = threads.stale ? RED : LEVEL;
    for (const [a, b] of threads.links) for (let i = 0; i < STEPS; i++) points.push(...arcAt(a, b, i / STEPS), ...arcAt(a, b, (i + 1) / STEPS));
    const faint = scenery(new LineSegments(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)), new LineBasicMaterial({ color: threadColour, transparent: true, opacity: 0.3, depthWrite: false })));
    tag(faint, threads.links.map(l => ids(l)), STEPS * 2);
    const most = Math.max(1, ...T.map(t => t.reliedOn + t.leansOn)), slots = Array.from({ length: most * STEPS }, () => null), rod = Math.max(0.05, L.radius * 0.0026);
    const rods = scenery(copies(new CylinderGeometry(1, 1, 1, 5, 1, true), stage.material("light", "#ffffff"), slots, () => "#ffffff"));
    Object.assign(rods.material, { depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }); rods.renderOrder = 2;   // the picked note's links show through whatever stands before them
    let running = threads.links;
    const dots = sparks(Math.max(most, threads.links.length), (i, t) => (i < running.length ? arcAt(running[i][0], running[i][1], (i * 0.618 + t * 0.22) % 1) : [1e7, 1e7, 1e7]), { color: "#e0fbff", size: 2.6, opacity: 0.9 });
    add(dots.object);
    let selected = inputs.selected && byId.has(inputs.selected) ? inputs.selected : null, hovered = null;
    const focus = () => hovered || selected, lit = new Set(), word = t => (t.endangered ? " · stale, others rest on it" : "");
    const stat = () => {
      const f = focus() && byId.get(focus());
      if (f) return `${name(f)} · rests on ${plural(f.leansOn, "note")} · ${plural(f.reliedOn, "note")} rest on it${word(f)}`;
      return `mean level ${S.mean.toFixed(1)} · deepest ${S.maxLevel.toFixed(1)} · incoherence ${S.incoherence.toFixed(2)} · ${plural(endangered.length, "endangered note")}`;
    };
    let clock = 0;
    function paint() {
      const f = focus() && byId.get(focus()), known = list => list.filter(id => byId.has(id)).map(id => byId.get(id));
      const up = f ? known(L.up(f.n.id)).map(t => [f, t]) : [], down = f ? known(L.down(f.n.id)).map(t => [t, f]) : [];
      lit.clear(); if (f) for (const l of [...up, ...down]) for (const t of l) lit.add(t.n.id); if (f) lit.add(f.n.id);
      for (const { list, mesh } of kinds) { list.forEach((t, i) => mesh.setColorAt(i, mix(colour(t), DARK, f ? (lit.has(t.n.id) ? 0 : 0.85) : t.onStale ? 0.65 : 0))); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
      running = f ? [...up, ...down] : threads.links; faint.visible = !f && threads.links.length > 0;
      const notes = [];
      let k = 0;
      for (const [links, c] of [[up, UP], [down, DOWN]]) for (const [a, b] of links) { const long = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) || 1, from = Math.min(0.4, a.r / long), to = 1 - Math.min(0.4, b.r / long), u = i => from + (to - from) * i / STEPS; for (let i = 0; i < STEPS; i++) { rods.setMatrixAt(k, span(m4, arcAt(a, b, u(i)), arcAt(a, b, u(i + 1)), rod)); rods.setColorAt(k++, new Color(c)); notes.push([a.n.id, b.n.id]); } }
      rods.count = k; rods.visible = k > 0; rods.instanceMatrix.needsUpdate = true; rods.instanceColor.needsUpdate = true; tag(rods, notes);
      tag(dots.object, running.map(l => ids(l))); dots.tick(clock);
      const labels = L.bands.map((c, b) => (c ? { text: `${b === 0 ? "Level 1 · sunlit" : "Level " + (b + 1)} (${c})`, at: [-L.wide[b], -b * L.gap, 0], color: "#bae6fd" } : null)).filter(Boolean);
      if (f) labels.unshift({ note: f.n.id, text: clip(name(f), 34), at: [f.x, f.y + f.r, f.z], strong: true, dy: -18, run: () => open(f.n.id), title: `Open ${name(f)}` });
      frame.labels(labels); frame.stat(stat());
      frame.names(L.notes.map(t => ({ id: t.n.id, title: clip(name(t), 28), at: () => [t.x, t.y + t.r, t.z], run: () => open(t.n.id) })));
    }
    function open(id) { selected = id; paint(); invalidate(); onOpen(id); }
    const keystone = [...endangered].sort((a, b) => b.holds - a.holds)[0], base = [...T].filter(t => t.band === 0).sort((a, b) => b.reliedOn - a.reliedOn)[0];
    const insights = [];
    if (keystone) insights.push({ text: `${name(keystone)} holds up ${plural(keystone.holds, "note")} and has not been edited in ${keystone.n.age} days. Open it and decide whether it is still true.`, label: "Open note", run: () => open(keystone.n.id) });
    if (base && base.reliedOn) insights.push({ text: `${name(base)} is the most relied-on note near the surface: ${plural(base.reliedOn, "note")} rest on it.`, label: "Open note", run: () => open(base.n.id) });
    frame.explain({
      plain: "Picture the sea. Food is made in the sunlit water at the top and sinks to what lives deeper. The notes everything rests on drift just under the surface; logs and plans that mostly point at other notes live down in the dark. If a note near the surface goes out of date, everything feeding on it below is built on something stale.",
      about: `A note rests on the notes it links to, so each note gets a level: the more links lead down from the surface to it, the deeper it lives. Level is worked out so that every link climbs by about one; incoherence ${S.incoherence.toFixed(2)} is how far the links are from a clean hierarchy (0 is a clean one, 1 shows no direction at all). A red note with a ring round it is one that ${RELIED} or more notes link to and that has not been edited within the vault's stale limit. Notes near the surface are drawn as plankton, an empty husk when stale. Below them a note others rest on is a jellyfish and a note nothing rests on is an anglerfish; what feeds straight on a stale surface note is dimmed. Pick a note: yellow links go to the notes resting on it, blue to the notes it rests on, and the dots run from a note to what rests on it.`,
      legend: [{ color: "#bae6fd", text: "top = other notes link to it, deep = it links to others" }, { color: RED, text: `red ring = ${staleWords(data)}, and ${RELIED} or more notes depend on it` }, { color: UP, text: "yellow line = a note that links to the picked one" }, { color: DOWN, text: "blue line = a note the picked one links to" }, { color: threadColour, text: threads.stale ? `thin line = links to a note ${staleWords(data)}` : "thin line = links to one of the five most linked notes" }, ...(T.some(t => t.onStale) ? [{ color: mix(RED, theme.bg, 0.6).getStyle(), text: `dimmed = links to a surface note ${staleWords(data)}` }] : []), { color: theme.muted, text: "plankton = top level, anglerfish = nothing links to it, jellyfish = the rest" }], insights,
    });
    frame.controls({ lines: ["Pick a note to see what rests on it"] });
    paint();
    return {
      targets: () => T.map(t => ({ at: [t.x, t.y, t.z], r: Math.max(t.r * 1.2, 0.9), key: { kind: "note", id: t.n.id, tip: `${name(t)} · level ${t.level.toFixed(1)}${word(t)}` } })),
      keep: () => [...T.map(t => [t.x, t.y, t.z]), ...[0, 1, 2, 3, 4, 5].map(i => [Math.cos(i) * wide * 0.45, floorY, Math.sin(i) * wide * 0.45]), [0, surfaceY, 0]],   // the whole column, surface to floor
      click(k) { if (k.kind === "note") open(k.id); },
      hover(k) { const h = k && k.kind === "note" ? k.id : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = next.selected && byId.has(next.selected) ? next.selected : null; paint(); } },
      tick(t) { clock = t; time.value = t; dots.tick(t); snow.tick(t); },
      stat,
      today: () => (keystone ? { text: `${name(keystone)} is stale and ${plural(keystone.holds, "note")} ${keystone.holds === 1 ? "depends" : "depend"} on it`, label: "Open note", run: () => open(keystone.n.id) } : null),
      api: { layout: () => L, selected: () => selected, step: by => { clock += by; time.value = clock; dots.tick(clock); snow.tick(clock); invalidate(); }, notes: () => T.length, floors: () => floors.map(m => m && { radius: m.geometry.parameters.radius, opacity: m.material.opacity }),
        sea: () => ({ surface: surfaceY, floor: floorY, flakes: FLAKES, shafts: shafts.length }), snow: () => Array.from(snow.object.geometry.getAttribute("position").array).filter((v, i) => i % 3 === 1),
        drawn: () => ({ plankton: kinds[0].list.length, husks: kinds[1].list.length, jellies: kinds[2].list.length, anglers: kinds[3].list.length, threads: faint.visible ? threads.links.length : 0, stale: threads.stale, links: rods.count / STEPS }),
        dots: () => running.map(([a, b], i) => ({ low: a.n.id, high: b.n.id, at: Array.from(dots.object.geometry.getAttribute("position").array.slice(i * 3, i * 3 + 3)) })) },
      dispose() {},
    };
  },
};
