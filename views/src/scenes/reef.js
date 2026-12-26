// Reef: a coral reef built from its atoms up, one block inside the next (blocks.js). What is on screen is one block opened
// into its parts, each part drawn from its own parts; pick a part to open it, Back climbs out. It needs no notes. With
// "Show my notes" on, a colony is a topic and a polyp is a note: the notes fill the model, they don't change it.
//   data.nodes[]     cluster and what importance needs  ·  data.clusters[] names
//   onOpen(id) a note
import { Group, SphereGeometry, CylinderGeometry, MeshStandardMaterial, Vector3 } from "three";
import { BLOCKS, parts, total, count, named, recipe, arrange, room, bonds } from "../blocks.js";
import { importanceOf } from "../notes.js";
import { copies, scrap, span } from "../models/parts.js";
import { plural, clip } from "../text.js";
import { tag } from "../veil.js";

export const SIZE = 12, DEPTH = 2, TOPICS = 9, NOTES = 40;
const TOP = { kind: "reef" };
// colonies of a reef with no notes in it, told apart by colour
const CORAL = ["#fb7185", "#fb923c", "#c084fc", "#facc15", "#34d399"];
const fmt = n => n.toLocaleString("en-GB", { maximumFractionDigits: 2 });

// The vault laid into the model: the biggest topics are the colonies, each topic's most relied-on notes its polyps.
export function vaultParts(data) {
  const imp = importanceOf(data.nodes), by = new Map();
  for (const n of data.nodes) if (!n.person) (by.get(n.cluster) || by.set(n.cluster, []).get(n.cluster)).push(n);
  const label = id => { const c = data.clusters.find(c => c.id === id); return (c && (c.label || c.name)) || "No topic"; };
  const topics = [...by].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
  return { topics: topics.length, colonies: topics.slice(0, TOPICS).map(([cluster, notes]) => ({ kind: "colony", cluster, label: label(cluster), all: notes.length,
    notes: notes.sort((a, b) => imp(b) - imp(a) || (a.id < b.id ? -1 : 1)).slice(0, NOTES).map(n => ({ kind: "polyp", cluster, note: n.id, label: n.name })) })) };
}
// The parts of one item: the notes' when it holds them, else what the block is made of.
export function inside(item, vault) {
  if (vault && item.kind === "reef") return vault.colonies;
  if (vault && item.notes) return item.notes;
  return parts(item.kind).flatMap(p => Array.from({ length: p.n }, (_, i) => ({ kind: p.kind, cluster: item.cluster, tint: item.kind === "reef" ? i : item.tint })));
}
// One item's parts, placed. Pure (no GPU): { items, places [[x, y, z]], r (each part's radius) } in a ball of radius `size`.
export function lay(item, vault, size, flat) {
  const items = inside(item, vault);
  const kinds = items.map(i => i.kind), lone = kinds.length > 2 ? kinds.findIndex(k => kinds.indexOf(k) === kinds.lastIndexOf(k)) : -1;
  const unit = items.length ? arrange(BLOCKS[item.kind].look.shape, items.length, flat, lone) : [], r = room(unit) * size * 0.92;
  const reach = items.length > 1 ? size - r : 0;
  return { items, places: unit.map(p => p.map(v => v * reach)), r: items.length > 1 ? r : size * 0.6, links: bonds(BLOCKS[item.kind].look.shape, items.length, lone) };
}
// Every ball to draw for an item opened `depth` times: { at, r, kind, cluster, tint, part (which of the item's parts it is in) },
// and into `rods` what joins them: { from, to, r }.
export function balls(item, vault, size, flat, depth = DEPTH, at = [0, 0, 0], part = null, out = [], rods = []) {
  const top = lay(item, vault, size, flat);
  if (!depth || !top.items.length) { out.push({ at, r: size, kind: item.kind, cluster: item.cluster, tint: item.tint, part }); return out; }
  const place = i => top.places[i].map((v, k) => v + at[k]);
  for (const [i, j] of top.links) rods.push({ from: place(i), to: place(j), r: top.r * 0.28 });
  top.items.forEach((child, i) => balls(child, vault, top.r, flat, depth - 1, place(i), part == null ? i : part, out, rods));
  return out;
}

export const reef = {
  id: "reef", name: "Reef", goal: "See how a whole is built from its smallest parts, and where your topics and notes would sit in it.", hint: "A coral reef from its atoms up: pick a part to open it, Back climbs out",
  time: false, drift: 0.06, home: { yaw: 0.3, pitch: 0.55, dist: 40, min: 12, max: 160, minPitch: -1.4 }, night: true, stage: { fog: [80, 240], ambient: 0.6, lit: true, sun: 2.2, toSun: [-0.3, 0.9, 0.4], around: 0.6 },
  actions: [],
  build({ stage, orbit, frame, data, onOpen, theme, invalidate }) {
    let flat = !orbit.tilted, path = [TOP], mine = false, model = null, now = null;
    const vault = vaultParts(data), shown = () => (mine ? vault : null);
    const here = () => path[path.length - 1];
    const title = item => item.label || BLOCKS[item.kind].name;
    const colour = b => (mine && b.cluster != null ? theme.palette[b.cluster % theme.palette.length] : b.kind === "polyp" && b.tint != null ? CORAL[b.tint % CORAL.length] : BLOCKS[b.kind].look.colour);
    const stat = () => { const it = here(), made = mine && it.kind === "reef" ? plural(vault.colonies.length, "topic") : mine && it.notes ? plural(it.notes.length, "note") : recipe(it.kind); return `${title(it)} · ${made || "a smallest part"}`; };
    function open(i) {
      const child = now.items[i]; if (!child) return;
      path.push(child); draw(); invalidate();
      if (child.note) onOpen(child.note);
    }
    function up(to = path.length - 1) {
      if (path.length < 2 || to < 1) return false;
      path = path.slice(0, to); draw(); invalidate(); return true;
    }
    function notes(on) { mine = on; path = [TOP]; draw(); invalidate(); }
    function draw() {
      if (model) scrap(stage.scene, model);
      model = new Group(); frame.tip(null);
      const it = here();
      now = lay(it, shown(), SIZE, flat);
      const rods = [], all = balls(it, shown(), SIZE, flat, DEPTH, [0, 0, 0], null, [], rods);
      const mesh = copies(new SphereGeometry(1, all.length > 200 ? 12 : 24, all.length > 200 ? 8 : 18), new MeshStandardMaterial({ color: "#ffffff", roughness: 0.45, metalness: 0.1 }), all,
        (b, i, m) => { m.makeScale(b.r, b.r, b.r).setPosition(...b.at); return colour(b); });
      model.add(tag(mesh, all.map(b => (b.part != null && now.items[b.part].note) || null)));
      if (rods.length) model.add(copies(new CylinderGeometry(1, 1, 1, 6), new MeshStandardMaterial({ color: "#d9c7b0", roughness: 0.8 }), rods, (l, i, m) => { span(m, l.from, l.to, l.r); }));
      stage.scene.add(model);
      // one name for each kind of part; with notes on, a name for each topic or the leading notes
      const seen = new Set(), labels = [];
      now.items.forEach((p, i) => {
        if (p.label ? labels.length >= TOPICS : seen.has(p.kind)) return;
        seen.add(p.kind);
        const n = now.items.filter(q => q.kind === p.kind).length;
        labels.push({ note: p.note, text: p.label ? clip(p.label, 30) : n > 1 ? `${n} ${named(p.kind, n)}` : BLOCKS[p.kind].name, at: now.places[i], dy: -16, run: () => open(i), title: `Open ${title(p)}` });
      });
      frame.labels(labels, now.items.map((_, i) => ({ at: now.places[i], r: now.r })));
      frame.stat(stat());
      explain(it);
      frame.controls({ lines: [path.map(title).join(" › ")], buttons: [
        { label: "‹ Back", title: "Back to the whole this is part of", off: path.length < 2, run: () => up() },
        ...(it.note ? [{ label: clip(it.label, 24), title: `Open ${it.label}`, wide: true, run: () => onOpen(it.note) }] : []),
        ...(vault.colonies.length ? [{ label: mine ? "Hide my notes" : "Show my notes", title: mine ? "Show the reef on its own" : "Put your topics in as colonies and your notes as polyps", run: () => notes(!mine) }] : []),
      ] });
    }
    function explain(it) {
      const block = BLOCKS[it.kind], out = [];
      if (now.items.length) out.push({ text: `${title(it)} is made of ${mine && (it.kind === "reef" || it.notes) ? plural(now.items.length, it.kind === "reef" ? "topic colony" : "note polyp", it.kind === "reef" ? "topic colonies" : "note polyps") : recipe(it.kind)}.`, label: `Open ${clip(title(now.items[0]), 24)}`, run: () => open(0) });
      const oxygen = count(it.kind, "oxygen");
      if (it.kind === "carbon" || it.kind === "oxygen" || it.kind === "calcium" || it.kind === "carbonate" || it.kind === "caco3") out.push({ text: `Weight ${fmt(total(it.kind, "mass"))} grams per mole, added up from its parts. Electric charge ${total(it.kind, "charge")}.` });
      else out.push({ text: `In this drawing one holds ${fmt(oxygen)} oxygen atoms. A real one holds vastly more.` });
      if (mine && it.kind === "reef" && vault.topics > vault.colonies.length) out.push({ text: `${vault.colonies.length} of ${vault.topics} topics are shown, the biggest ones.` });
      if (mine && it.notes && it.all > it.notes.length) out.push({ text: `${it.notes.length} of ${plural(it.all, "note")} are shown, the most relied-on first.` });
      frame.explain({
        plain: "Picture a model kit. Atoms click into a molecule, molecules stack into a crystal, a coral animal lays down crystals, and animals together make the reef.",
        about: `${title(it)}: ${block.what} Each ball is drawn from its own parts, two levels deep.`,
        legend: mine ? [{ color: theme.palette[0], text: "colour = topic" }, { color: theme.palette[1], text: "in a colony, each cluster of balls = a note" }]
          : it.kind === "reef" ? [{ color: CORAL[1], text: "colour = which colony" }, { color: CORAL[2], text: "a ball = one polyp" }] : [...new Set(balls(it, null, SIZE, flat).map(b => b.kind))].map(k => ({ color: BLOCKS[k].look.colour, text: `${BLOCKS[k].name.toLowerCase()}` })),
        insights: out,
      });
    }
    stage.sky({ top: "#03131f", haze: "#0b3a4a" });   // deep water
    draw();
    return {
      targets: () => now.items.map((p, i) => ({ at: now.places[i], r: now.r, key: p.note ? { kind: "note", id: p.note, part: i, tip: p.label } : { kind: "part", id: String(i), part: i, notes: null, tip: p.label || BLOCKS[p.kind].name } })),
      click(k) { if (k.part != null) open(k.part); },
      update() {},
      stat, today: () => null,
      api: { path: () => path.map(title), open, up: () => up(), notes, items: () => now.items.length },
      relabel() { flat = !orbit.tilted; draw(); },
      keep: () => [[SIZE, 0, 0], [-SIZE, 0, 0], [0, 0, SIZE], [0, 0, -SIZE]].map(p => new Vector3(...p).toArray()),
      tick() {},
      dispose() { if (model) scrap(stage.scene, model); },
    };
  },
};
