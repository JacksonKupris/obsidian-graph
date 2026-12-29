// Slime mould network: a dish of agar with an oat flake at each hub and a living mould between them. Its veins grow thick where flow between the hubs is high and thin where it is not, leaving the
// efficient backbone of the written links (the Physarum solver). Press Play to watch it grow from tubes of equal width.
//   data.nodes[] the rest as importance needs · data.links the written links (kind "link")
//   inputs.declined [{ from, to }] links the person has declined, kept by the host so they stay gone ·
//   inputs.selected the host's selected note · onOpen(id) a note · onAction("graph")
//   Simulate: onAction("add-link", { from, to }) and onAction("decline-link", { from, to }), note ids; nothing is written by the view
// The maths is physarum.js; this only draws it.
import { InstancedMesh, BufferGeometry, BufferAttribute, Points, PointsMaterial, SphereGeometry, CircleGeometry, Mesh, Matrix4, Color, Vector3 } from "three";
import { slimeInsights } from "../insights.js";
import { plural, clip } from "../text.js";
import { vaultSlime, grow, DISH } from "../physarum.js";
import { hops, share as spread3, extent } from "../protoplasm.js";
import { hash } from "../notes.js";
import { rank, candidates, score } from "../simulate.js";
import { surface } from "../surfaces.js";
import { veins, flake, dish, fan } from "../models/mould.js";
import { tag } from "../veil.js";

export const FRAMES_PER_SECOND = 8, CARRY = 0.1;
const REACH = 1.8;   // seconds the mould takes to grow again with an offered link
const TOUR = 1.2;   // and each link's turn when Simulate plays them one after another
const GRAINS = 9000, GRAIN = "#ffeb93", SPREAD = 0.45;   // SPREAD: the share of the growth it takes to reach every note
// a vein's radius for the flow it carries, as a share of the most: flow goes with the cube of the radius (Murray's law), as measured in
// this mould, 2.53 to 3.29 (Akita and others, 2017, doi 10.1088/1361-6463/50/2/024001). Never too thin to see
export const thick = share => Math.max(0.045, 0.375 * Math.cbrt(Math.min(1, share)));
const LIVE = "#f0b000", DRY = "#6d6344", OAT = "#e3cb97", AGAR = "#2a2822", NEW = "#5eead4";
const YAW = 0.6;

export const slime = {
  id: "slime", name: "Slime mould", goal: "Find the links that matter most, and the ones nothing uses.", hint: "Which written links carry the vault, and which fade away",
  time: true, home: { yaw: YAW, pitch: 0.85, dist: 46, min: 10, max: 110 }, night: true, stage: { fog: [80, 220], ambient: 0.6, lit: true, sun: 2.4, toSun: [Math.sin(YAW - 1) * 0.8, 0.9, Math.cos(YAW - 1) * 0.8], around: 0.55, glow: { strength: 0.25, radius: 0.5, threshold: 0.92 } },
  actions: ["graph", "add-link", "decline-link"],
  build({ stage, frame, data, inputs, onOpen, onAction, theme, invalidate, play }) {
    const S = vaultSlime(data.nodes, data.links, { max: 80 }), n = S.ids.length, T = S.frames.length - 1;
    if (n < 3 || S.hubs.length < 2) {
      const stat = () => plural(n, "linked note");
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["Slime mould needs a set of notes joined by written links.", `${plural(n, "note")} joined so far.`], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const byId = new Map(data.nodes.map(x => [x.id, x])), name = i => byId.get(S.ids[i]).name, at = new Map(S.ids.map((id, i) => [id, i]));
    const hop = hops(S.ids.length, S.bars, S.hubs), OUT = Math.max(...hop) + 1;
    const FOOD = "main notes";   // what the mould is fed at, in words
    const hub = new Set(S.hubs), peak = Math.max(...S.D, 1e-12), add = o => { stage.scene.add(o); return o; };
    const place = i => S.pos[i], scenery = o => { o.userData.backdrop = true; return add(o); };
    // the veins with most flow lie over the others, so where two cross it is plain which one goes on
    const RISE = 1.5, high = new Float64Array(n), pins = [], lift = i => [place(i)[0], high[i], place(i)[1]];
    const heights = () => { const through = new Float64Array(n); S.bars.forEach(([i, j], e) => { const w = current[e] / peak; through[i] += w; through[j] += w; }); const top = Math.max(...through, 1e-9); for (let i = 0; i < n; i++) high[i] = 0.12 + RISE * Math.sqrt(through[i] / top); };
    const one3 = new Vector3(), m = new Matrix4(), col = new Color(), dry = new Color(DRY), live = new Color(LIVE), oat = new Color(OAT), ink = new Color("#fff6da");
    const agar = stage.material("matte", AGAR); agar.roughness = 0.34; surface(agar, "plaster", { units: 9, strength: 0.35 });
    const glass = stage.material("glass", "#8fa9b5"); glass.opacity = 0.1; glass.roughness = 0.4; glass.depthWrite = false;
    add(dish(DISH + 2.2, { agar, glass }));
    const bench = scenery(new Mesh(new CircleGeometry(150, 64).rotateX(-Math.PI / 2), stage.material("matte", "#14171d"))); bench.position.y = -0.7; bench.receiveShadow = true;
    const own = S.ids.map((id, i) => ({ seed: (hash(id) % 628) / 100, turn: (hash(id + "t") % 628) / 100, at: i }));
    const wander = S.bars.map(([i, j]) => { const long = Math.hypot(place(i)[0] - place(j)[0], place(i)[1] - place(j)[1]), h = hash(S.ids[i] + S.ids[j]); return { seed: (h % 628) / 100, bend: ((h >> 4) % 2 ? 1 : -1) * Math.min(1.5, long * (0.05 + ((h >> 6) % 50) / 700)) }; });
    const skin = colour => { const k = stage.material("matte", colour); k.roughness = 0.38; return k; };   // wet: it catches the lamp
    const tubes = veins(S.bars.length, skin("#ffffff")), beads = add(new InstancedMesh(new SphereGeometry(1, 18, 12), skin("#ffffff"), n));
    const flakes = add(new InstancedMesh(flake(), surface(stage.material("matte", "#ffffff"), "plaster", { units: 1.4, strength: 0.6, own: true }), S.hubs.length));
    // the mould spreads over its food: wider the more flow reaches it
    const FAN = [1.6, 3], film = skin("#ffffff"); film.vertexColors = true;
    const fans = add(new InstancedMesh(fan(), film, S.hubs.length));
    // feelers: the fine threads a mould puts out while it searches. They end in nothing, and are gone once it has settled, so none is taken for a link
    const FEEL = 3, feel = veins(n * FEEL, skin("#c79a1c"), { tip: true, rings: 6, sides: 5 });
    // the links Simulate offers, laid over the mould in a colour nothing else here has
    const OFFERS = 5, offers = veins(OFFERS, skin(NEW)); offers.mesh.count = 0;
    for (const v of [tubes, feel, offers]) add(v.mesh);
    for (const o of [tubes.mesh, beads, flakes, fans, offers.mesh]) o.castShadow = o.receiveShadow = true;
    // the grains in its fluid: each vein holds its share of them by the flow it carries
    const spot = new Float32Array(GRAINS * 3), grit = new BufferGeometry(); grit.setAttribute("position", new BufferAttribute(spot, 3)); grit.setDrawRange(0, 0);
    const speck = new PointsMaterial({ color: GRAIN, size: 0.13, transparent: true, opacity: 0.8, depthWrite: false });
    speck.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n  if (length(gl_PointCoord - 0.5) > 0.5) discard;"); };
    const specks = scenery(new Points(grit, speck)); specks.frustumCulled = false;
    const phase = Float32Array.from({ length: GRAINS }, (_, k) => (k * 0.6180339887) % 1), aside = Float32Array.from({ length: GRAINS }, (_, k) => ((k * 0.7548776662) % 1) * 2 - 1);
    const path = S.bars.map(() => null);   // each vein as last drawn: { a, b, r }
    let held = S.bars.map(() => 0), clock = 0;
    const barOf = e => S.bars[e].map(i => S.ids[i]);
    tag(tubes.mesh, S.bars.map((_, e) => barOf(e))).frustumCulled = tag(beads, S.ids).frustumCulled = tag(flakes, S.hubs.map(i => S.ids[i])).frustumCulled = tag(fans, S.hubs.map(i => S.ids[i])).frustumCulled = false;
    tag(feel.mesh, Array.from({ length: n * FEEL }, (_, k) => S.ids[Math.floor(k / FEEL)]));
    let t = play.on ? 0 : T, growing = play.on, selected = inputs.selected && at.has(inputs.selected) ? at.get(inputs.selected) : null, hovered = null, link = null;   // link: the picked vein
    const widths = () => { const trial = tried(); if (trial) return S.bars.map((_, e) => from[e] + (trial[e] - from[e]) * reach); const a = S.frames[Math.floor(t)], b = S.frames[Math.min(T, Math.floor(t) + 1)], f = t - Math.floor(t); return Array.from(a, (x, e) => x + (b[e] - x) * f); };
    const carrying = w => w.filter(x => x / peak >= CARRY).length;
    const size = i => (hub.has(i) ? 1.05 : 0.42);
    let sim = null, shown = null, reach = 1, current = null;   // sim: what Simulate found · shown: the offer looked at · reach: how far it has grown
    let upto = null, from = S.D;   // upto: how many offers the run through them has added so far · from: the widths it grows from
    const still = () => { upto = null; from = S.D; };
    const offered = () => (sim ? rowsFor().map(r => ({ ...r, ij: [at.get(r.from), at.get(r.to)] })) : []);
    // trying links: the mould grown again with them in, the same way it was grown the first time
    const trying = () => (shown === "all" ? offered().slice(0, upto ?? OFFERS).map(r => r.ij) : shown != null && offered()[shown] ? [offered()[shown].ij] : []);
    const pairs = S.hubs.flatMap((a, k) => S.hubs.slice(k + 1).map(b => [a, b])), trials = new Map();
    function tried() {
      const more = trying(); if (!more.length) return null;
      const key = String(more);
      if (!trials.has(key)) trials.set(key, grow(n, [...S.bars, ...more], { pairs, steps: Math.max(200, pairs.length) }).D);
      return trials.get(key);
    }
    const shorter = more => 1 - score(n, [...S.bars, ...more], S.hubs) / score(n, S.bars, S.hubs);
    const percent = x => Math.max(1, Math.round(x * 100));
    // a note rises and sinks as the mould grows: the camera is framed for the highest and lowest each one gets, so growth never leaves the room
    const tallest = new Float64Array(n), lowest = new Float64Array(n).fill(Infinity);
    for (let k = 0; k <= T; k++) { current = S.frames[k]; heights(); high.forEach((y, i) => { tallest[i] = Math.max(tallest[i], y); lowest[i] = Math.min(lowest[i], y); }); }
    current = widths(); heights();
    stage.sky({ top: "#05070c", haze: "#10141b" });
    const share = e => current[e] / peak, carries = e => (share(e) >= CARRY ? `carries ${Math.round(share(e) * 100)}% as much as the busiest link` : "fading: no short way between main notes runs along it");
    const stat = () => {
      const f = hovered != null ? hovered : selected;
      if (link != null && hovered == null) return `${name(S.bars[link][0])} to ${name(S.bars[link][1])} · ${carries(link)}`;
      if (f != null) { const own = S.bars.map((b, e) => (b[0] === f || b[1] === f ? e : -1)).filter(e => e >= 0), keep = own.filter(e => current[e] / peak >= CARRY).length; return `${name(f)} · ${hub.has(f) ? "hub · " : ""}${keep} of ${plural(own.length, "link")} used`; }
      if (upto != null) { const [a, b] = offered()[upto - 1].ij; return `Trying link ${upto} of ${rowsFor().length}: ${name(a)} to ${name(b)}`; }
      if (shown != null && trying().length) {
        const more = trying(), D = tried(), added = D.slice(S.bars.length).filter(w => w / peak >= CARRY).length;
        return `With ${plural(more.length, "new link")}: routes between your ${FOOD} get ${percent(shorter(more))}% shorter · ${carrying(D.slice(0, S.bars.length)) + added} links used, ${carrying(S.D)} now`;
      }
      return `${carrying(current)} of ${plural(S.bars.length, "link")} used · step ${Math.round(t)} of ${T}`;
    };
    function controls() {
      const done = t >= T;
      frame.controls({ lines: [done ? `The links your ${FOOD} rely on` : "Lines thicken where they are used a lot and fade where they are not"], buttons: [
        { label: "Start over", title: play.on ? "Grow it again from tubes of equal width" : "Back to tubes of equal width", off: t === 0, run: () => { still(); shown = null; t = 0; growing = play.on; refresh(); play.hold(false); } },
        { label: "End", title: "Jump to the finished picture", off: t >= T, run: finish },
        ...(shown != null ? [{ label: "Back to now", title: "Put the mould back as your links are now", run: () => { still(); shown = null; redraw(); } }] : []),
        { label: "Simulate", main: true, title: `Find links that would shorten the routes between your ${FOOD}, and test each against random links`, run: runSim },
      ] });
    }
    function labels() {
      const out = [], f = hovered != null ? hovered : selected; pins.length = 0;
      const pin = (i, l) => { l.at = lift(i); l.note = S.ids[i]; pins.push([i, l.at]); out.push(l); };   // shape() moves the point as the note rises
      const ends = link != null ? S.bars[link] : [...new Set(trying().flat())];
      for (const i of ends) if (i !== f) pin(i, { text: clip(name(i), 34), strong: true, dy: -20, run: () => open(i), title: `Open ${name(i)}` });
      const offer = shown != null ? offered()[shown] : null;
      if (offer) { const [a, b] = offer.ij.map(lift); out.push({ at: [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.9, (a[2] + b[2]) / 2], text: "Add this link", strong: true, color: NEW, run: () => addOffer(offer), title: `Add a link between ${name(offer.ij[0])} and ${name(offer.ij[1])}` }); }
      for (const i of S.hubs.slice(0, 4)) if (i !== f && !ends.includes(i)) pin(i, { text: clip(name(i), 30), dy: -30, color: OAT });
      if (f != null) pin(f, { text: clip(name(f), 34), strong: true, dy: -20, run: () => open(f), title: `Open ${name(f)}` });
      frame.labels(out);
    }
    function finish() { still(); shown = null; t = T; growing = false; refresh(); invalidate(); }
    const front = () => Math.min(1, t / (T * SPREAD)) * OUT;
    const grown = e => { const [i, j] = S.bars[e]; return extent(front(), Math.min(hop[i], hop[j]), Math.max(hop[i], hop[j])); };
    // the point v of the way along a vein from a to b, the bend the graphics card gives it included
    function along(e, a, b, v) {
      const dx = b[0] - a[0], dz = b[2] - a[2], flat = Math.hypot(dx, dz) || 1, { bend, seed } = wander[e], by = bend * Math.sin(Math.PI * v) * (1 + 0.55 * Math.sin(5 * v + seed));
      return [a[0] + dx * v - dz / flat * by, a[1] + (b[1] - a[1]) * v, a[2] + dz * v + dx / flat * by];
    }
    // the fluid rushes one way and back again, as a real mould's does, farther where more flows
    function stream() {
      let k = 0;
      held.forEach((count, e) => {
        if (!count) return;
        const { a, b, r } = path[e], dx = b[0] - a[0], dz = b[2] - a[2], flat = Math.hypot(dx, dz) || 1;
        const rush = (0.7 + 1.8 * Math.min(1, share(e))) * Math.sin(clock * 1.3 - hop[S.bars[e][0]] * 0.8) / Math.max(0.5, flat);
        for (let c = 0; c < count; c++, k++) {
          const v = (((phase[k] + rush) % 1) + 1) % 1, p = along(e, a, b, v), side = aside[k] * r * 0.8;
          spot[k * 3] = p[0] - dz / flat * side; spot[k * 3 + 1] = p[1] + r * (1.25 - 0.4 * Math.abs(aside[k])); spot[k * 3 + 2] = p[2] + dx / flat * side;
        }
      });
      grit.setDrawRange(0, k); grit.attributes.position.needsUpdate = true;
    }
    function refresh() { current = widths(); shape(); labels(); controls(); frame.stat(stat()); }
    const spread = (i, w) => FAN[0] + (FAN[1] - FAN[0]) * Math.cbrt(Math.min(1, w));
    function shape() {
      heights();
      const f = hovered != null ? hovered : selected, girth = new Float64Array(n), busiest = new Float64Array(n);
      S.bars.forEach(([i, j], e) => {
        const w = Math.min(1, share(e)), r = thick(w), [a, b] = high[i] <= high[j] ? [i, j] : [j, i], mine = link === e || (f != null && (i === f || j === f));
        for (const k of [i, j]) { girth[k] = Math.max(girth[k], r); busiest[k] = Math.max(busiest[k], w); }
        // it grows from the end nearer the food
        const u = grown(e), tip = (from, to) => [0, 1, 2].map(x => lift(from)[x] + (lift(to)[x] - lift(from)[x]) * u);
        const [p, q] = hop[a] <= hop[b] ? [lift(a), tip(a, b)] : [tip(b, a), lift(b)];
        path[e] = { a: p, b: q, r };
        tubes.set(e, p, q, r, { bend: wander[e].bend, seed: wander[e].seed, flow: w >= CARRY ? Math.min(1, 0.35 + w) : 0 });
        col.copy(dry).lerp(live, w >= CARRY ? Math.min(1, 0.45 + Math.sqrt(w)) : w / CARRY * 0.35); if (mine) col.lerp(ink, 0.45); tubes.mesh.setColorAt(e, col);
      });
      tubes.done();
      held = spread3(GRAINS, S.bars.map((_, e) => (grown(e) > 0 ? current[e] : 0)));
      stream();
      for (let i = 0; i < n; i++) {   // where veins meet, the mould pools: as thick as the thickest of them, and under a flake it spreads round it
        const [x, y, z] = lift(i), on = i === f, r = Math.max(hub.has(i) ? 0.5 : 0.3, girth[i] * 1.45) * (on ? 1.4 : 1), wide = hub.has(i) ? 1.5 : 1;
        const there = hop[i] <= front() ? 1 : 1e-4;
        m.makeScale(r * wide * there, r * (hub.has(i) ? 0.45 : 0.8) * there, r * wide * there).setPosition(x, y, z); beads.setMatrixAt(i, m);
        col.copy(dry).lerp(live, busiest[i] >= CARRY ? Math.min(1, 0.5 + Math.sqrt(busiest[i])) : 0.3); if (on) col.copy(ink); beads.setColorAt(i, col);
      }
      S.hubs.forEach((i, k) => {
        const [x, y, z] = lift(i), r = size(i) * (i === f ? 1.3 : 1);
        m.makeRotationY(own[i].turn).scale(one3.set(r, r, r)).setPosition(x, y + Math.max(0.24, girth[i] * 1.2), z); flakes.setMatrixAt(k, m);
        flakes.setColorAt(k, i === f ? ink : oat);
        const wide = spread(i, busiest[i]) * (0.35 + 0.65 * Math.min(1, front()));
        m.makeRotationY(own[i].turn).scale(one3.set(wide, 0.55, wide)).setPosition(x, 0.02, z); fans.setMatrixAt(k, m);
        col.copy(dry).lerp(live, busiest[i] >= CARRY ? Math.min(1, 0.5 + Math.sqrt(busiest[i])) : 0.3); fans.setColorAt(k, col);
      });
      const search = Math.max(0, 1 - t / T) ** 1.5;
      for (let i = 0; i < n; i++) for (let k = 0; k < FEEL; k++) {
        const a = own[i].turn + k * 2.1 + own[i].seed * k, long = search * (1.1 + ((own[i].seed * 10 + k * 3) % 5) / 3), [x, y, z] = lift(i);
        feel.set(i * FEEL + k, [x, y * 0.6, z], [x + Math.cos(a) * long, 0.05, z + Math.sin(a) * long], search < 0.02 || hop[i] > front() ? 1e-5 : 0.09 * (0.5 + search / 2), { bend: long * 0.2 * (k - 1), seed: own[i].seed + k });
      }
      feel.done(); feel.mesh.visible = search >= 0.02;
      const rows = offered(); offers.mesh.count = Math.min(OFFERS, rows.length);
      rows.slice(0, OFFERS).forEach(({ ij: [a, b] }, k) => {
        const on = shown === "all" ? k < (upto ?? OFFERS) : k === shown, A = lift(a), B = lift(b), up = 0.7;
        const u = upto != null && k >= upto ? 0 : on && (upto == null || k === upto - 1) ? reach : 1;   // not yet tried: not drawn
        const flows = on ? tried()[S.bars.length + (shown === "all" ? k : 0)] / peak : 0;
        offers.set(k, [A[0], A[1] + up, A[2]], [0, 1, 2].map(x => A[x] + (B[x] - A[x]) * u + (x === 1 ? up : 0)), u === 0 && upto != null ? 1e-5 : on ? Math.max(0.12, thick(Math.min(1, flows))) : shown == null ? 0.12 : 0.05, { bend: 0.8, seed: k, flow: on ? 1 : 0.3 });
      });
      offers.done(); fans.instanceMatrix.needsUpdate = fans.instanceColor.needsUpdate = true; flakes.instanceMatrix.needsUpdate = true; if (flakes.instanceColor) flakes.instanceColor.needsUpdate = true;
      for (const [i, a] of pins) a[1] = high[i];
      beads.instanceMatrix.needsUpdate = true; if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
    }
    function open(i) { selected = i; link = shown = null; refresh(); invalidate(); onOpen(S.ids[i]); }
    const rim = Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8) * (DISH + 2.6), 0, Math.sin(k * Math.PI / 8) * (DISH + 2.6)]);
    const framing = () => [...S.ids.flatMap((_, i) => [tallest[i], lowest[i]].map(y => [place(i)[0], y, place(i)[1]])), ...rim];
    const targets = () => [...S.bars.flatMap(([i, j], e) => {   // a vein is picked along its middle, so its notes stay easy to hit
      const A = lift(i), B = lift(j), key = { kind: "link", id: String(e), tip: `${name(i)} to ${name(j)} · ${carries(e)}` };
      return [0.35, 0.5, 0.65].map(u => ({ at: bent(e, A, B, u), r: Math.max(0.22, thick(share(e))), key }));
    }), ...S.ids.map((id, i) => ({ at: lift(i), r: size(i) * 1.3, key: { kind: "note", id, tip: `${name(i)}${hub.has(i) ? " · hub" : ""}` } }))];
    // where vein e is at u (0 to 1) along it, the bend that the graphics card gives it included
    function bent(e, A, B, u) {
      return A[1] <= B[1] ? along(e, A, B, u) : along(e, B, A, 1 - u);
    }
    const I = slimeInsights({ n, bars: S.bars, kept: S.kept, hubs: S.hubs, order: S.ids.map((_, i) => i) }, name);
    // Simulate: the engine (simulate.js) on this view's own notes. Each row is one link, tested against random links; it leaves
    // the list when it is added or declined, so the card moves on to the next. The view never writes: the host adds the link.
    const gone = new Set(), kept = () => { gone.clear(); for (const d of inputs.declined || []) gone.add(d.from + ">" + d.to); };
    kept();
    const rowsFor = () => (sim ? sim.rows.filter(r => !gone.has(r.from + ">" + r.to)).slice(0, OFFERS) : []);   // decline one and the next best takes its place
    const simRow = r => {
      const k = r.from + ">" + r.to, ij = [at.get(r.from), at.get(r.to)], one = `about 1 in ${Math.max(2, Math.round(1 / r.p))}`;
      return { text: `Link ${name(ij[0])} to ${name(ij[1])}: routes between your ${FOOD} get ${Math.max(1, Math.round(r.pct * 100))}% shorter. A random link would do this ${one} times.`, label: "Add link", title: `Add a link between ${name(ij[0])} and ${name(ij[1])}`,
        run: () => addOffer(r),
        extra: [{ label: "Decline", title: "Skip this link", run: () => { still(); gone.add(k); shown = null; explain(); redraw(); onAction("decline-link", { from: r.from, to: r.to }); } }, { label: "Show", title: `Grow the mould again with the link ${name(ij[0])} to ${name(ij[1])}`, run: () => look(k) }] };
    };
    function addOffer(r) { still(); gone.add(r.from + ">" + r.to); shown = null; explain(); redraw(); onAction("add-link", { from: r.from, to: r.to }); }
    const redraw = () => { refresh(); invalidate(); };
    function look(k) { shown = rowsFor().findIndex(r => r.from + ">" + r.to === k); if (shown < 0) shown = null; showOff(); }
    function showOff() { still(); t = T; growing = false; selected = link = null; reach = play.running ? 0 : 1; frame.card(false); redraw(); }
    function findLinks() {
      // every link is measured on its own, against your links as they are and against random ones, so the rows are alternatives
      const skip = S.fed === "hubs" ? S.hubs : null, base = score(n, S.bars, S.hubs);   // a hub is a generated map: a link is only offered between two notes
      const rows = rank(n, S.bars, S.hubs, candidates(n, S.bars, { max: 200, seed: 1, skip }), { shuffles: 50, seed: 1, skip })
        .map(a => ({ from: S.ids[a.link[0]], to: S.ids[a.link[1]], p: a.p, pct: a.gain / base }));
      sim = { rows }; still(); shown = null; kept(); explain();
    }
    function runSim() {
      findLinks();
      // with motion on the suggestions are played: the links join one at a time, best first, and the list opens after the last
      if (play.running && rowsFor().length) { upto = 1; shown = "all"; t = T; growing = false; selected = link = null; reach = 0; frame.card(false); redraw(); }
      else { redraw(); frame.card(true); }
    }
    function explain() {
      const rows = rowsFor(), head = sim && !rows.length ? [{ text: sim.rows.length ? "No more links to test." : `No link does better than a random one would. Your ${FOOD} already reach each other about as well as links can.`, label: "Show it", run: () => { selected = null; finish(); } }] : [];
      const all = rows.length > 1 ? [{ text: `All ${rows.length} links together: routes between your ${FOOD} get ${percent(shorter(offered().map(r => r.ij)))}% shorter.`, label: "Try all", title: "Grow the mould again with every one of these links", run: () => { shown = "all"; showOff(); } }] : [];
      frame.explain({ plain: I.plain, about: I.about, legend: LEGEND, insights: [...rows.map(simRow), ...all, ...head, ...I.insights.map(it => ({ text: it.text, label: it.label, run: () => { if (it.note != null) open(it.note); else { selected = null; finish(); } } }))] });
    }
    const LEGEND = [{ color: LIVE, text: "yellow line = a link your notes rely on, thicker = more", means: "A yellow line is a link on a short way between your main notes. The thicker it is, the more those ways use it." },
      { color: DRY, text: "faint line = a link little used", means: "A faint line is a link that is rarely the short way anywhere." },
      { color: OAT, text: "pale spot = a main note, many link to it", means: "A pale flake is a main note: one many others link to." },
      { color: GRAIN, text: "moving specks = the mould's fluid, more where a link carries more", means: "The specks are the fluid inside the mould. It rushes one way and back again, and a link that carries more holds more of it." },
      { color: NEW, text: "green line = a link worth adding", means: "A green line is a link you do not have yet. Simulate looks for ones that would shorten the way." }];
    explain();
    refresh();
    return {
      targets, framing,
      keep: () => [...rim, ...S.hubs.flatMap(i => [[place(i)[0], tallest[i], place(i)[1]], [place(i)[0], lowest[i], place(i)[1]]])],   // the whole dish stands clear of the hint and buttons, and no hub is cut off as a stray
      click(key) { if (key.kind === "note") open(at.get(key.id)); else if (key.kind === "link") { still(); link = link === +key.id ? null : +key.id; selected = shown = null; redraw(); } },
      hover(key) { const h = key && key.kind === "note" ? at.get(key.id) : null; if (h !== hovered) { hovered = h; refresh(); } },
      choices: { get: () => (sim || t < T ? { found: !!sim, t } : null), set(c) { if (c.found) findLinks(); t = c.t; growing = growing && t < T; redraw(); } },
      update(next) { if ("declined" in next) { still(); inputs = { ...inputs, declined: next.declined }; if (sim) { kept(); explain(); refresh(); } } if ("selected" in next) { selected = next.selected && at.has(next.selected) ? at.get(next.selected) : null; if (selected != null) { still(); link = shown = null; } refresh(); } },
      tick(now, dt) {
        for (const v of [tubes, feel, offers]) v.time.value = now;
        if (!dt) return;
        clock = now;
        const reaching = shown != null && reach < 1;
        if (reaching) {
          reach = Math.min(1, reach + dt / (upto != null ? TOUR : REACH)); current = widths();
          if (reach === 1) {
            if (upto != null && upto < rowsFor().length) { from = tried(); upto++; reach = 0; }
            else if (upto != null) { still(); frame.card(true); }
            refresh(); return;
          }
        }
        if (growing && t < T) { t = Math.min(T, t + dt * FRAMES_PER_SECOND); if (t >= T) { growing = false; refresh(); return; } current = widths(); frame.stat(stat()); } else if (!reaching) { stream(); return; }
        shape();
      },
      stat,
      today: () => ({ text: `${carrying(S.frames[T]) === 1 ? "1 link is" : `${carrying(S.frames[T])} links are`} a short way between your ${S.hubs.length} ${FOOD}`, label: "Show it", run: () => { selected = null; finish(); } }),
      api: {
        ids: () => S.ids, rim: () => rim, hubs: () => S.hubs.map(i => S.ids[i]), step: () => t, steps: () => T, playing: () => play.running && growing && t < T, widths: () => Array.from(current), final: () => Array.from(S.D),
        setStep(v) { t = Math.max(0, Math.min(T, v)); growing = false; refresh(); invalidate(); }, selected: () => (selected == null ? null : S.ids[selected]),
        carrying: () => carrying(current), links: () => S.bars.length, hubAt: () => S.hubs.map(lift), link: () => link, offers: () => offered().map(r => [r.from, r.to]), shown: () => shown, touring: () => upto,
        extents: () => S.bars.map((_, e) => grown(e)), light: () => tubes.time.value, grains: () => held.slice(), grainAt: k => Array.from(spot.slice(k * 3, k * 3 + 3)),
        girths: () => { const e = new Matrix4(), a = new Vector3(); return S.bars.map((_, k) => { tubes.mesh.getMatrixAt(k, e); return a.setFromMatrixColumn(e, 0).length(); }); }, fans: () => { const e = new Matrix4(), a = new Vector3(); return S.hubs.map((_, k) => { fans.getMatrixAt(k, e); return a.setFromMatrixColumn(e, 0).length(); }); }, feelers: () => (feel.mesh.visible ? feel.mesh.count : 0),
      },
      dispose() { for (const v of [tubes, feel, offers]) { stage.scene.remove(v.mesh); v.dispose(); }
      stage.scene.remove(specks); grit.dispose(); speck.dispose(); for (const o of [beads, flakes, fans]) { o.material.dispose(); o.geometry.dispose(); o.dispose(); } },
    };
  },
};
