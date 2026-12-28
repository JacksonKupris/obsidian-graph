// Load paths: the vault as a steel frame over a river (the direct stiffness method). Notes are joints, written links are beams, open
// tasks are iron weights hung from their note and the vault's most important notes are the ground, on stone piers. A bar's thickness is the force it carries; blue is pulled
// (tension), red is pushed (compression). Each joint is drawn where its load pulls it (the sag, not to scale), and the pushed bar closest to buckling bows. The note that sags most and the pushed bar closest to buckling are named.
//   data.nodes[]   .tasks (open tasks), the rest as importance needs · data.links  the written links (kind "link")
//   inputs.selected the host's selected note · onOpen(id) a note · onAction("graph")
// The maths is truss.js, the parts are models/truss.js; this only places them.
import { loadInsights } from "../insights.js";
import { Mesh, MeshBasicMaterial, PlaneGeometry, CylinderGeometry, Matrix4, Color, BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, AdditiveBlending } from "three";
import { sparks, copies, span, softDot } from "../models/parts.js";
import { GLOW } from "../light.js";
import { laid, beam, endPlate, pier, weight, ball, saddle } from "../models/truss.js";
import { surface } from "../surfaces.js";
import { importanceOf } from "../notes.js";
import { plural, clip } from "../text.js";
import { solveTruss, vaultTruss, readTruss, settled, piersOf, weightsOf, sagWords, DEEP } from "../truss.js";
import { tag as own } from "../veil.js";

// how much a note resists being pushed sideways, as a share of one bar: a note on a single link would otherwise sag without limit
export const SWAY = 0.01;
export const TENSION = "#60a5fa", COMPRESSION = "#f87171", GROUND = "#f59e0b";
const YAW = 0.6, SETTLE = 2.6, BOW = 0.09, BENT = 14;   // seconds the frame takes to come to rest; how far the weakest bar bows, as a share of its length, and in how many pieces

// how brightly a bar glows: its share of the heaviest load, steepened so the few that strain stand out
const strain = (carry, most) => 0.06 + 0.94 * Math.pow(carry / most, 1.5);

export const loadpaths = {
  id: "loadpaths", name: "Load paths", goal: "Find the links that hold your notes together, and the note under most strain.", hint: "Which links carry the vault, and which note sags first",
  time: true, home: { yaw: YAW, pitch: 0.36, dist: 46, min: 8, max: 110 }, night: true, stage: { fog: [60, 190], ambient: 0.75, lit: true, sun: 1.8, toSun: [Math.sin(YAW - 0.7) * 0.7, 0.8, Math.cos(YAW - 0.7) * 0.7], around: 0.6, glow: GLOW },
  actions: ["graph"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate }) {
    const T = vaultTruss(data.nodes, data.links);
    if (T.ids.length < 4) {
      const stat = () => plural(T.ids.length, "linked note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["Load paths needs a set of notes joined by written links.", `${plural(T.ids.length, "note")} joined so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const S = solveTruss(T, { sway: SWAY }), R = readTruss(T, S), byId = new Map(data.nodes.map(n => [n.id, n])), importance = importanceOf(data.nodes);
    const n = T.ids.length, name = i => byId.get(T.ids[i]).name, at = new Map(T.ids.map((id, i) => [id, i]));
    const size = i => 0.3 + 0.55 * Math.sqrt(Math.max(0, importance(byId.get(T.ids[i])))), maxCarry = Math.max(...R.carry, 1e-9);
    const pal = theme.palette, m = new Matrix4(), col = new Color(), add = o => { stage.scene.add(o); return o; };
    const grounded = new Set(T.fixed), rest = settled(T, S), piers = piersOf(T), hung = weightsOf(T, data.nodes);
    const thick = b => 0.03 + 0.31 * Math.pow(R.carry[b] / maxCarry, 0.8), pair = ([i, j]) => [T.ids[i], T.ids[j]];
    let P = rest.pos;   // where the joints are drawn now: at rest, or on the way there
    // the place a share f along bar b; the weakest bar bows to the side
    const bow = b => { const [i, j] = T.bars[b], x = P[j][0] - P[i][0], z = P[j][2] - P[i][2], flat = Math.hypot(x, z) || 1; return [(-z / flat) * R.len[b] * BOW, (x / flat) * R.len[b] * BOW]; };
    const along = (b, f) => { const [i, j] = T.bars[b], a = P[i], c = P[j], p = [0, 1, 2].map(k => a[k] + (c[k] - a[k]) * f); if (b === R.weakest) { const o = bow(b), u = Math.sin(Math.PI * f); p[0] += o[0] * u; p[2] += o[1] * u; } return p; };

    // night over still water: scenery, never framed or clicked
    stage.sky({ top: "#01020a", haze: "#0a1224", stars: true, allRound: true });
    const wide = Math.max(12, ...T.pos.map(p => Math.hypot(p[0], p[2]))) + 3, foot = piers[0].foot, water = foot + DEEP * 0.3;
    const scenery = o => { o.userData.backdrop = true; return add(o); };
    scenery(new Mesh(new PlaneGeometry(wide * 18, wide * 18).rotateX(-Math.PI / 2).translate(0, water, 0), new MeshBasicMaterial({ color: "#02050c", transparent: true, opacity: 0.55, depthWrite: false })));

    // piers under the ground notes, weights under the notes with open tasks (beside the pier when the note is ground)
    const stone = surface(stage.material("matte", "#8b8a86"), "cobble", { units: 1.6 }), iron = stage.material("metal", "#5b6472"), ids = list => list.map(o => T.ids[o.i]);
    add(own(copies(pier(), stone, piers, (o, _, at) => { at.makeScale(1, o.top - o.foot, 1).setPosition(o.at[0], o.foot, o.at[1]); }), ids(piers)));
    add(own(copies(saddle(), iron, piers, (o, _, at) => { at.makeTranslation(o.at[0], o.top, o.at[1]); }), ids(piers)));
    const weights = add(own(copies(weight(), stage.material("hull", "#ffffff"), hung, () => "#394150"), ids(hung))), cables = add(own(copies(new CylinderGeometry(1, 1, 1, 6), iron, hung, () => null), ids(hung)));
    const aside = i => (grounded.has(i) ? 1.5 : 0), eye = w => [P[w.i][0] + aside(w.i), P[w.i][1] - size(w.i) - 0.7, P[w.i][2]];   // where a weight hangs from

    const joints = add(own(copies(ball(), stage.material("hull", "#ffffff"), T.ids, () => "#ffffff"), T.ids));
    const painted = stage.material("matte", "#ffffff"); painted.roughness = 0.62;   // painted steel: matte enough for its colour to say pulled or pushed from every side
    const rods = add(own(copies(beam(), painted, T.bars, () => "#ffffff"), T.bars.map(pair)));
    const ends = T.bars.flatMap((p, b) => [[b, p[0], p[1]], [b, p[1], p[0]]]);
    const plates = add(own(copies(endPlate(), stage.material("metal", "#aab4c3"), ends, () => null), ends.map(([b]) => pair(T.bars[b]))));
    const bent = R.weakest < 0 ? null : add(own(copies(beam(), painted, Array(BENT).fill(0), () => "#ffffff"), Array(BENT).fill(pair(T.bars[R.weakest]))));

    // strain made visible: a halo along every bar, as bright as the load it carries, and again upside down in the water
    const spots = T.bars.flatMap((p, b) => { const k = Math.max(3, Math.ceil(R.len[b] / 0.7)); return Array.from({ length: k }, (_, u) => ({ b, f: (u + 0.5) / k })); });
    const halos = [false, true].map(under => {
      const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(new Float32Array(spots.length * 3), 3)).setAttribute("color", new Float32BufferAttribute(new Float32Array(spots.length * 3), 3));
      const o = new Points(geo, new PointsMaterial({ map: softDot(), size: under ? 3.6 : 2.6, vertexColors: true, transparent: true, opacity: under ? 0.28 : 0.5, blending: AdditiveBlending, depthWrite: false }));
      o.frustumCulled = false; o.userData.backdrop = true;
      return add(own(o, spots.map(s => pair(T.bars[s.b]))));
    });
    const lamp = new Color();
    let breath = 1;   // the weakest bar's pulse
    function shine(mine, some) {
      const [up, down] = halos.map(o => o.geometry.getAttribute("position")), tints = halos.map(o => o.geometry.getAttribute("color"));
      spots.forEach((s, k) => {
        const p = along(s.b, s.f);
        up.setXYZ(k, p[0], p[1], p[2]); down.setXYZ(k, p[0], 2 * water - p[1], p[2]);
        lamp.set(S.force[s.b] < 0 ? COMPRESSION : TENSION);
        const g = strain(R.carry[s.b], maxCarry) * (s.b === R.weakest ? breath : 1) * (some && !mine.has(s.b) ? 0.12 : 1);
        for (const c of tints) c.setXYZ(k, lamp.r * g, lamp.g * g, lamp.b * g);
      });
      for (const a of [up, down, ...tints]) a.needsUpdate = true;
    }
    // a bar's glow as drawn: the brightest channel of its halo
    const halo = b => { const c = halos[0].geometry.getAttribute("color"), k = spots.findIndex(s => s.b === b); return Math.max(c.getX(k), c.getY(k), c.getZ(k)); };

    // load made visible: points of light run along the bars that carry a fair share. They run toward the joint a pulled bar pulls
    // on, and away from the one a pushed bar pushes against, so a heavy path reads as a river of light.
    const rivers = [false, true].map(push => {
      const lanes = [];
      T.bars.forEach((p, b) => { if ((S.force[b] < 0) !== push) return; const k = Math.round(6 * R.carry[b] / maxCarry); for (let u = 0; u < k; u++) lanes.push({ b, phase: ((b * 0.618 + u / k) % 1), dir: push ? -1 : 1 }); });
      const s = sparks(lanes.length, (i, t) => { const l = lanes[i]; return along(l.b, ((l.phase + l.dir * t * 0.12) % 1 + 1) % 1); }, { color: push ? "#ffd2c9" : "#cfe5ff", size: 3.4, opacity: 0.9 });
      add(own(s.object, lanes.map(l => pair(T.bars[l.b])))); return s;
    });

    let selected = inputs.selected && at.has(inputs.selected) ? at.get(inputs.selected) : null, bar = null, hovered = null;
    const barsOf = i => T.bars.map((p, b) => (p[0] === i || p[1] === i ? b : -1)).filter(b => b >= 0);
    // a link's load in words: which way it is loaded, and how it compares (the force itself has no unit a person knows)
    const heavier = b => Math.floor(100 * R.carry.filter(c => c < R.carry[b]).length / R.carry.length);
    const loaded = b => `${S.force[b] < 0 ? "pressed down" : "pulled tight"}, ${b === R.busiest ? "carries the most of any link" : `carries more than ${heavier(b)}% of links`}`;
    const stands = i => (grounded.has(i) ? "holds the rest up" : `droops ${sagWords(R.sag, i)}`);
    const stat = () => {
      if (bar != null) return `${name(T.bars[bar][0])} – ${name(T.bars[bar][1])} · ${loaded(bar)}`;
      const f = hovered != null ? hovered : selected;
      if (f != null) return `${name(f)} · ${stands(f)} · ${plural(barsOf(f).length, "link")}`;
      return `${plural(n, "note")} · ${plural(T.bars.length, "link")} · ${T.ground.length} hold${T.ground.length === 1 ? "s" : ""} the rest up`;
    };
    // puts every part where its joints are, in its colour; what is picked is bigger, and what has nothing to do with it dimmer
    function place() {
      const f = hovered != null ? hovered : selected, mine = new Set(f != null ? barsOf(f) : bar != null ? [bar] : []), lit = new Set(mine.size ? [...mine].flatMap(b => T.bars[b]) : []), some = f != null || bar != null;
      T.ids.forEach((id, i) => {
        const r = size(i) * (i === f ? 1.4 : 1);
        joints.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...P[i]));
        col.set(i === f ? theme.fg : grounded.has(i) ? GROUND : pal[(byId.get(id).cluster || 0) % pal.length]); if (some && i !== f && !lit.has(i)) col.multiplyScalar(0.25);
        joints.setColorAt(i, col);
      });
      T.bars.forEach(([i, j], b) => {
        const w = thick(b) * (mine.has(b) ? 1.5 : 1);
        col.set(S.force[b] < 0 ? COMPRESSION : TENSION).multiplyScalar(0.22 + 0.78 * Math.sqrt(R.carry[b] / maxCarry)); if (some && !mine.has(b)) col.multiplyScalar(0.25);
        rods.setMatrixAt(b, b === R.weakest ? m.makeScale(0, 0, 0).setPosition(...along(b, 0.5)) : laid(m, P[i], P[j], w)); rods.setColorAt(b, col);
        if (b === R.weakest) for (let k = 0; k < BENT; k++) { bent.setMatrixAt(k, laid(m, along(b, k / BENT), along(b, (k + 1.04) / BENT), w)); bent.setColorAt(k, col); }
        [[i, j], [j, i]].forEach(([from, to], e) => {
          const off = Math.min(0.4, (size(from) * 0.92) / R.len[b]), a = P[from], c = P[to];
          plates.setMatrixAt(b * 2 + e, laid(m, a.map((x, k) => x + (c[k] - x) * off), c, w, Math.min(0.3, w * 1.2)));
        });
      });
      hung.forEach((w, k) => {
        const e = eye(w), p = P[w.i];
        cables.setMatrixAt(k, span(m, [p[0] + aside(w.i) * 0.2, p[1], p[2]], [e[0], e[1] - 0.2 * w.r, e[2]], 0.035)); weights.setMatrixAt(k, m.makeScale(w.r, w.r, w.r).setPosition(...e));
        col.set("#394150"); if (some && w.i !== f && !lit.has(w.i)) col.multiplyScalar(0.4); weights.setColorAt(k, col);
      });
      shine(mine, some);
      for (const o of [joints, rods, plates, weights, cables, bent]) if (o) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    }
    // with motion, the frame opens unloaded, drops under its weights and swings to rest
    let since = null;
    function settle(t) {
      if (since === false) return;
      if (since == null) since = t;
      const u = t - since, share = u >= SETTLE ? 1 : 1 - Math.exp(-2.4 * u) * Math.cos(5.5 * u);
      P = share === 1 ? rest.pos : T.pos.map((p, i) => p.map((x, k) => x + (rest.pos[i][k] - x) * share)); if (share === 1) since = false;
      place();
    }
    function paint() {
      place();
      const f = hovered != null ? hovered : selected;
      const labels = [];
      const tag = (i, says, color) => labels.push({ note: T.ids[i], text: clip(name(i), says ? 24 : 34) + says, at: rest.pos[i], dy: -14, color });   // plain text: a button here would sit over notes and take a finger's tap
      if (f != null) labels.push({ note: T.ids[f], text: clip(name(f), 34), at: rest.pos[f], strong: true, dy: -18, run: () => open(f), title: `Open ${name(f)}` });
      else if (bar == null) {
        if (R.sag[R.sagging] > 0) tag(R.sagging, " · droops most", theme.fg);
        if (R.weakest >= 0) { const [i, j] = T.bars[R.weakest]; const at = R.sag[i] >= R.sag[j] ? i : j; tag(at, " · its link is under most strain", COMPRESSION); }
      } else for (const i of T.bars[bar]) tag(i, "", theme.fg);
      frame.labels(labels); frame.stat(stat());
    }
    function open(i) { selected = i; bar = null; paint(); invalidate(); onOpen(T.ids[i]); }
    const mid = b => [0, 1, 2].map(k => (rest.pos[T.bars[b][0]][k] + rest.pos[T.bars[b][1]][k]) / 2 + (b === R.weakest && k !== 1 ? bow(b)[k / 2] : 0));
    const targets = [...T.ids.map((id, i) => ({ at: rest.pos[i], r: size(i), key: { kind: "note", id, tip: `${name(i)} · ${stands(i)}` } })),
      ...T.bars.map((p, b) => ({ at: mid(b), r: Math.max(thick(b) * 2, 0.35), key: { kind: "bar", id: String(b), notes: p.map(i => T.ids[i]), tip: `${name(p[0])} – ${name(p[1])} · ${loaded(b)}` } })),
      ...hung.map(w => { const e = eye(w); return { at: [e[0], e[1] - 1.3 * w.r, e[2]], r: w.r, key: { kind: "weight", id: T.ids[w.i], tip: `${plural(w.tasks, "open task")} on ${name(w.i)}` } }; })];
    const explain = () => {
      const I = loadInsights({ n, bars: T.bars, ground: T.ground, sag: R.sag, sagging: R.sagging, weakest: R.weakest, busiest: R.busiest, carry: R.carry }, name);
      frame.explain({ plain: I.plain, about: I.about, legend: [{ color: TENSION, text: "blue link = pulled tight by the notes it holds up" }, { color: COMPRESSION, text: "red link = pressed down by the notes on top of it" }, { color: GROUND, text: "amber note = one of the most linked, holds the rest up" }, { color: theme.muted, text: "thick, bright link = carries more notes" }, ...(hung.length ? [{ color: "#64748b", text: "hanging weight = open tasks" }] : []), { color: theme.muted, text: "droop = a note held by few links (not to scale)" }],
        insights: I.insights.map(it => ({ text: it.text, label: it.label, run: () => { if (it.bar != null) { bar = it.bar; selected = null; paint(); invalidate(); } else open(it.note); } })) });
    };
    explain(); paint();
    return {
      targets: () => targets,
      keep: () => piers.map(p => [p.at[0], water, p.at[1]]).concat(rest.pos),   // no note and no pier is cut off by the edge
      tick(t) { settle(t); if (R.weakest >= 0) { breath = 0.6 + 0.4 * Math.sin(t * 4); place(); } for (const r of rivers) r.tick(t); },
      click(k) { if (k.kind === "note" || k.kind === "weight") open(at.get(k.id)); else if (k.kind === "bar") { bar = +k.id; selected = null; paint(); invalidate(); } },
      hover(k) { const h = k && k.kind === "note" ? at.get(k.id) : null; if (h !== hovered) { hovered = h; paint(); } },
      update(next) { if ("selected" in next) { selected = next.selected && at.has(next.selected) ? at.get(next.selected) : null; bar = null; paint(); } },
      stat,
      today: () => R.busiest < 0 ? null : { text: `${name(T.bars[R.busiest][0])} – ${name(T.bars[R.busiest][1])} is the link that carries the most`, label: "Show it", run: () => { bar = R.busiest; selected = null; paint(); invalidate(); } },
      api: { truss: () => T, solved: () => S, read: () => R, rest: () => rest, hung: () => hung, drawn: () => P, selected: () => (selected == null ? null : T.ids[selected]), bar: () => bar, halo, water: () => water, mirror: on => { halos[1].visible = on; invalidate(); },
        reflection: () => { const [a, b] = halos.map(o => o.geometry.getAttribute("position")); return spots.map((_, k) => [a.getY(k), b.getY(k)]); }, notes: () => T.ids },
      dispose() {},
    };
  },
};
