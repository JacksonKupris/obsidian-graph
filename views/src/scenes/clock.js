// Heat clock: when each topic comes up in your daily notes, and how long its open tasks have waited, as a sun and its
// flares. One sun at a time: the days of the week, the months of the year, or Waiting. Each slot round the limb (a day, a
// month, a span of waiting) throws an arch of magnetic loops, one per topic, the busiest topic's outermost. On Week and Year
// a loop burns brighter, has more strands and, tilted, stands taller the more the topic comes up then. On Waiting a loop
// holds the notes whose oldest open task has waited that long; past 90 days it is red. A yellow hand marks right now.
//   data.rhythm       { [clusterId]: { wd: [7 counts, Monday first], mo: [12 counts, January first] } } (what the plugin's engine writes)
//   data.nodes[]      cluster, inlinks, outlinks (the busiest note of a topic is the one to open from its ring),
//                     tasks (open tasks), taskAge (days the oldest has waited; age when the data has none)
//   data.timeline     { clusters: { [clusterId]: [mentions per week, oldest first] } }, for a picked topic's this week
//   inputs.now        a Date, for tests; today when left out · inputs.selected the host's selected note
//   onOpen(id) a note · onAction("triage") to go through the tasks one by one · onAction("graph") when there is nothing to show
import { Points, PointsMaterial, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, LineSegments, LineBasicMaterial, SphereGeometry, Color } from "three";
import { makeSun, loopShape, loopPoint, strandsOf, ribbonMaterial, strandMaterial, sunTime } from "../models/sun.js";
import { special, topicName } from "../notes.js";
import { plural, clip } from "../text.js";

export const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const SUN = 6, STEP = 0.62, HMAX = 2.6, MAX_RINGS = 12, MIN_MENTIONS = 3, NOW = "#fde047", RED = "#f87171", HOLD_DAYS = 90, OTHER = -1;
export const reachOf = ring => SUN + 0.9 + ring * STEP;   // how far out a topic's loops arch, the same in every slot
// the Waiting dial's bands: each runs up to and including its number of days
export const AGES = [{ upTo: 7, short: "≤1 wk", long: "up to a week" }, { upTo: 30, short: "≤1 mo", long: "1 to 4 weeks" }, { upTo: HOLD_DAYS, short: "≤3 mo", long: "1 to 3 months" },
  { upTo: 365, short: "≤1 yr", long: "3 to 12 months" }, { upTo: Infinity, short: "1 yr+", long: "over a year" }];
export const ageSlot = days => AGES.findIndex(a => days <= a.upTo);
export const waited = n => (n.taskAge != null ? n.taskAge : n.age) || 0;
const TIME_DIALS = [{ key: "wd", n: 7, name: "WEEK", labels: WD }, { key: "mo", n: 12, name: "YEAR", labels: MO }];
const AGE_DIAL = { key: "age", n: AGES.length, name: "WAITING", labels: AGES.map(a => a.short) };
const ang = (s, n) => (s / n) * 2 * Math.PI - Math.PI / 2;

// the topics: one ring each for those mentioned often enough or holding open tasks. Past MAX_RINGS, or for tasks in no named
// topic, one "Other topics" ring takes the rest, so the Waiting dial counts every open task
function ringsOf(data) {
  const names = new Map(data.clusters.map(c => [c.id, topicName(c)])), tasked = data.nodes.filter(n => !special(n) && n.tasks > 0);
  const make = (cluster, name, v, notes) => ({ cluster, name, wd: v ? v.wd : new Array(7).fill(0), mo: v ? v.mo : new Array(12).fill(0), tot: v ? v.wd.reduce((a, b) => a + b, 0) : 0,
    tasked: [...notes].sort((a, b) => waited(b) - waited(a) || (a.id < b.id ? -1 : 1)), tasks: notes.reduce((s, n) => s + n.tasks, 0) });
  const rhythm = data.rhythm || {}, all = [...names.keys()].map(c => make(c, names.get(c), rhythm[c], tasked.filter(n => n.cluster === c)))
    .filter(r => r.tot >= MIN_MENTIONS || r.tasks).sort((a, b) => a.tot - b.tot || a.tasks - b.tasks || a.cluster - b.cluster);
  const orphans = tasked.filter(n => !names.has(n.cluster));
  const other = orphans.length > 0 || all.slice(0, -MAX_RINGS).some(r => r.tasks), keep = all.slice(-(other ? MAX_RINGS - 1 : MAX_RINGS));
  if (!other) return keep;
  const held = new Set(keep.map(r => r.cluster));
  return [make(OTHER, "Other topics", null, tasked.filter(n => !held.has(n.cluster))), ...keep];
}

// Where everything stands. Pure (no GPU), so tests check it.
//   rings [{ cluster, name, tot, wd, mo, tasks, tasked (notes, longest waiting first) }] busiest last (outermost)
//   dials [{ key, n, name, labels, totals, peak }] (a dial with nothing to show is left out)
//   cells [{ dial, ring, s, v, t (share of the ring's fullest slot), cluster, a0, a1, half (the angle from the slot's middle to
//            a foot), r0, r1 (the limb and the arch's top), h; on Waiting also tasks, holding }]
//   rOut · now { wd, mo, frac { wd, mo } } · tasks · notes · holding (notes waiting past HOLD_DAYS)
export function clockLayout(data, now = new Date()) {
  const rings = ringsOf(data), rOut = reachOf(Math.max(0, rings.length - 1)) + 0.5;
  const rhythm = rings.some(r => r.tot >= MIN_MENTIONS), tasked = rings.flatMap(r => r.tasked);
  const kinds = [...(rhythm ? TIME_DIALS : []), ...(tasked.length ? [AGE_DIAL] : [])];
  const cells = [], dials = kinds.map((d, di) => {
    const totals = new Array(d.n).fill(0);
    rings.forEach((r, ri) => {
      const here = d.key === "age" ? AGES.map((_, s) => r.tasked.filter(n => ageSlot(waited(n)) === s)) : null;
      const values = here ? here.map(x => x.length) : r[d.key], mx = Math.max(1, ...values);
      for (let s = 0; s < d.n; s++) { const v = values[s], t = v / mx; totals[s] += v;
        cells.push({ dial: di, ring: ri, s, v, t, cluster: r.cluster, a0: ang(s, d.n), a1: ang(s + 1, d.n), half: ((2 * Math.PI) / d.n) * (0.08 + (0.27 * (ri + 1)) / rings.length),
          r0: SUN, r1: reachOf(ri), h: v ? 0.3 + HMAX * t : 0.1, ...(here ? { tasks: here[s].reduce((a, n) => a + n.tasks, 0), holding: v > 0 && AGES[s].upTo > HOLD_DAYS } : {}) }); }
    });
    return { ...d, totals, peak: totals.indexOf(Math.max(...totals)) };
  });
  const wd = (now.getDay() + 6) % 7, dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), mo = now.getMonth();
  return { rings: dials.length ? rings : [], dials, cells, rOut, now: { wd, mo, frac: { wd: (wd + (now.getHours() + now.getMinutes() / 60) / 24) / 7, mo: (mo + (now.getDate() - 1 + now.getHours() / 24) / dim) / 12 } },
    tasks: tasked.reduce((s, n) => s + n.tasks, 0), notes: tasked.length, holding: tasked.filter(n => waited(n) > HOLD_DAYS).length };
}

// the busiest weekday and month of one ring (the first when two tie)
export const peakOf = (r, key) => r[key].indexOf(Math.max(...r[key]));

export const clock = {
  id: "clock", name: "Heat clock", goal: "See when you work on each topic, and where tasks have waited longest.", hint: "When topics come up, and how long their open tasks have waited",
  home: { yaw: 0, pitch: 1.5, dist: 46, fill: 0.9, min: 18, max: 110, minPitch: 0.3, maxPitch: 1.5, pan: true }, night: true, stage: { fog: false, ambient: 1, glow: { strength: 0.45, radius: 0.45, threshold: 0.72 } },
  actions: ["graph", "triage"],
  build({ stage, frame, orbit, tilting, data, inputs, onOpen, onAction, theme, invalidate }) {
    const L = clockLayout(data, inputs.now ? new Date(inputs.now) : new Date()), add = o => { stage.scene.add(o); return o; };
    if (L.rings.length < 1) {
      const stat = () => "Nothing to show yet";
      frame.stat(stat());
      frame.controls({ at: "centre", lines: ["The Heat clock shows when each topic comes up in your daily notes, and how long open tasks have waited.", "There is nothing to show yet."], buttons: [{ label: "Open the graph", title: "Open the graph", run: () => onAction("graph") }] });
      return { targets: () => [], click() {}, update() {}, stat, today: () => null, api: { empty: true } };
    }
    const colorOf = c => (c === OTHER ? "#94a3b8" : theme.palette[Math.max(0, data.clusters.findIndex(k => k.id === c)) % theme.palette.length]);
    const timed = L.dials.filter(d => d.key !== "age");   // the dials with a hand: right now means nothing on Waiting
    const base = new Color("#2a1a14"), idle = new Color("#0e0a08"), tint = new Color(), col = new Color();
    const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    stage.sky({ top: "#010207", haze: "#05060d" });   // space, so the sun, its flares and the hand are the brightest things in it

    // the sun with its corona, and the stars behind: scenery, never picked
    const sun = makeSun(SUN, SUN * 2.3); add(sun.face); add(sun.halo);
    const chance = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); }, stars = [];
    for (let i = 0; i < 900; i++) stars.push((chance(i) - 0.5) * 220, -8 - 25 * chance(i + 7), (chance(i + 3) - 0.5) * 220);
    const sky = add(new Points(new BufferGeometry().setAttribute("position", new Float32BufferAttribute(stars, 3)), new PointsMaterial({ color: "#cbd5e1", size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0.55 })));
    sky.userData.backdrop = true;

    // one group of loops a dial, coloured per corner so a focus can dim the rest; looked at from above they lie flat
    const groups = L.dials.map((d, di) => {
      const pos = [], way = [], lines = [], lineWay = [], ranges = [];
      L.cells.forEach((c, i) => { if (c.dial !== di) return; const made = loopShape(c, i); ranges.push([i, pos.length / 3, made.at.length / 3, lines.length / 3, made.lines.length / 3]);
        for (const v of made.at) pos.push(v); for (const v of made.along) way.push(v); for (const v of made.lines) lines.push(v); for (const v of made.lineAlong) lineWay.push(v); });
      const tinted = (points, along) => new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3)).setAttribute("along", new Float32BufferAttribute(along, 2)).setAttribute("color", new Float32BufferAttribute(new Float32Array(points.length), 3));
      const ribbon = new Mesh(tinted(pos, way), ribbonMaterial()), threads = new LineSegments(tinted(lines, lineWay), strandMaterial()), group = new Group();
      ribbon.frustumCulled = threads.frustumCulled = false; group.add(ribbon, threads); add(group);
      return { group, ranges, ribbon: ribbon.geometry.attributes.color, threads: threads.geometry.attributes.color };
    });

    // the hand: right now, and the slice it falls in
    const hands = timed.map(d => {
      const a = ang(L.now.frac[d.key] * d.n, d.n), s = L.now[d.key], group = new Group();
      const line = (pts, opacity) => { const g = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(pts, 3)), m = new LineSegments(g, new LineBasicMaterial({ color: NOW, transparent: true, opacity, depthWrite: false })); group.add(m); return m; };
      const span = (a0, r0, a1, r1) => { const [p, q] = at(a0, r0), [u, v] = at(a1, r1); return [p, 0.05, q, u, 0.05, v]; };
      line(span(a, SUN, a, L.rOut + 0.3), 0.9);
      const arc = [], from = ang(s, d.n) + 0.04, wide = ang(s + 1, d.n) - 0.04 - from;
      for (let k = 0; k < 24; k++) arc.push(...span(from + (wide * k) / 24, L.rOut + 0.3, from + (wide * (k + 1)) / 24, L.rOut + 0.3));
      const edges = line(arc, 0.4);
      const bead = new Mesh(new SphereGeometry(0.28, 12, 8), new MeshBasicMaterial({ color: NOW })), [x, z] = at(a, L.rOut + 0.3);
      bead.position.set(x, 0.05, z); group.add(bead); add(group);
      return { group, edges, bead };
    });

    const byRing = new Map(L.rings.map(r => [r.cluster, r]));
    const notesOf = c => (c === OTHER ? byRing.get(c).tasked : data.nodes.filter(n => n.cluster === c && !special(n))).slice().sort((a, b) => (b.inlinks + b.outlinks) - (a.inlinks + a.outlinks) || (a.id < b.id ? -1 : 1));
    const noteById = new Map(L.rings.flatMap(r => r.tasked.map(n => [n.id, { n, cluster: r.cluster }])));
    // what is chosen: the sun shown, a topic's ring (focus), a Waiting cell (picked) and a note with open tasks (selected)
    let shown = 0, focus = null, picked = null, selected = null, hovered = null;
    const isAge = c => L.dials[c.dial].key === "age", slotName = c => (isAge(c) ? AGES[c.s].long : L.dials[c.dial].labels[c.s]), share = c => Math.round((100 * c.v) / Math.max(1, byRing.get(c.cluster).tot));
    const cellOf = new Map(L.cells.map((c, i) => [`${c.dial}:${c.ring}:${c.s}`, i]));
    const waitingCell = id => { const e = noteById.get(id); return e && L.cells.find(c => isAge(c) && c.cluster === e.cluster && c.s === ageSlot(waited(e.n))); };
    const notesIn = c => byRing.get(c.cluster).tasked.filter(n => ageSlot(waited(n)) === c.s);
    // the notes a loop stands for when a host lights some (a search): on Waiting the ones in that cell, on a time sun the topic's
    const byTopic = new Map(), topicIds = id => byTopic.get(id) || byTopic.set(id, notesOf(id).map(n => n.id)).get(id);
    const holds = c => (isAge(c) ? notesIn(c).map(n => n.id) : topicIds(c.cluster));
    const cellStat = c => `${clip(byRing.get(c.cluster).name, 28)} · ${slotName(c)} · ` + (isAge(c) ? `${plural(c.v, "note")} · ${plural(c.tasks, "open task")}` : plural(c.v, "mention"));
    const peaks = () => timed.map(d => d.labels[d.peak]).join(" · ");
    const ageDial = L.dials.findIndex(d => d.key === "age"), here = () => L.cells.map((c, i) => [c, i]).filter(x => x[0].dial === shown);
    const flat = () => (orbit.tilted ? 1 : 0.04), apex = (c, u = 0.5) => { const p = loopPoint(c, u); return [p[0], p[1] * flat(), p[2]]; };
    const stat = () => {
      if (hovered != null) return cellStat(L.cells[hovered]);
      if (selected) { const n = noteById.get(selected).n; return `${clip(n.name, 28)} · ${plural(n.tasks, "open task")} · waiting ${plural(waited(n), "day")}`; }
      if (picked != null) return cellStat(L.cells[picked]);
      if (focus != null) { const r = byRing.get(focus); return [clip(r.name, 28), ...(r.tot ? [`busiest ${WD[peakOf(r, "wd")]} · ${MO[peakOf(r, "mo")]} · ${plural(r.tot, "mention")}`] : []), ...(r.tasks ? [plural(r.tasks, "open task")] : [])].join(" · "); }
      return [plural(L.rings.length, "topic"), ...(timed.length ? [`busiest ${peaks()}`] : []), ...(L.tasks ? [plural(L.tasks, "open task")] : [])].join(" · ");
    };
    function paint() {
      groups.forEach((g, di) => {
        g.group.visible = di === shown; g.group.scale.y = flat();
        if (di !== shown) return;
        for (const [i, start, count, from, many] of g.ranges) {
          const c = L.cells[i], on = focus == null || c.cluster === focus, hot = i === hovered || i === picked;
          if (c.v) col.copy(base).lerp(tint.set(c.holding ? RED : colorOf(c.cluster)), c.holding ? 0.45 + 0.55 * c.t : 0.12 + 0.88 * c.t).multiplyScalar(0.6 + 0.4 * c.t); else col.copy(idle);
          if (!on) col.multiplyScalar(0.2);
          if (hot) col.lerp(tint.set(theme.fg), 0.4);
          for (let v = 0; v < count; v++) col.toArray(g.ribbon.array, (start + v) * 3);
          for (let v = 0; v < many; v++) col.toArray(g.threads.array, (from + v) * 3);
        }
        g.ribbon.needsUpdate = g.threads.needsUpdate = true;
      });
      const d = L.dials[shown], now = d.key === "age" ? null : L.now[d.key], labels = [];
      hands.forEach((h, i) => { h.group.visible = timed[i] === d; });
      d.labels.forEach((t, s) => { const a = (ang(s, d.n) + ang(s + 1, d.n)) / 2, [x, z] = at(a, L.rOut + 1.3); labels.push({ text: t, at: [x, 0, z], color: s === now ? NOW : d.key === "age" && AGES[s].upTo > HOLD_DAYS ? "#fecaca" : "#e2e8f0", strong: s === now, ...(d.totals[s] ? { run: () => slot(s), title: `${d.key === "age" ? AGES[s].long : t}: show its busiest topic` } : {}) }); });
      labels.push({ text: d.name, at: [0, 0, 0], dy: -11, color: "#fde68a" }, { text: d.key === "age" ? `${L.holding} past ${HOLD_DAYS} days` : `busiest: ${d.labels[d.peak]}`, at: [0, 0, 0], dy: 11, color: "#ffffff" });
      const mine = here().map(x => x[0]);
      if (focus != null) { const n = notesOf(focus)[0], r = byRing.get(focus), best = mine.filter(c => c.cluster === focus).sort((a, b) => b.v - a.v)[0]; if (best) labels.push({ text: clip(r.name, 26), at: apex(best), strong: true, dy: -30, ...(n ? { run: () => onOpen(n.id), title: `Open ${n.name}` } : {}) }); }
      if (selected) { const c = waitingCell(selected), n = noteById.get(selected).n; labels.unshift({ text: clip(n.name, 30), at: apex(c), strong: true, dy: -30, run: () => open(selected), title: `Open ${n.name}` }); }
      // the Waiting scale: how many notes each loop stands for, when the loops are raised or their topic is picked
      mine.forEach(c => { if (!isAge(c) || !c.v || !(orbit.tilted || c.cluster === focus)) return; labels.push({ text: String(c.v), at: apex(c, 0.3), color: "#ffffff" }); });
      frame.labels(labels); frame.stat(stat());
    }
    const redraw = () => { paint(); controls(); invalidate(); };
    function pick(c) { focus = focus === c && picked == null && !selected ? null : c; picked = selected = null; redraw(); }
    function pickCell(i) { const c = L.cells[i], off = picked === i && !selected; picked = off ? null : i; focus = off ? null : c.cluster; selected = null; redraw(); }
    function clear() { focus = picked = selected = null; redraw(); }
    function show(di) { if (di === shown) return; shown = di; picked = selected = hovered = null; redraw(); }
    // a press on a day, month or span: the topic with the most there
    function slot(s) { const best = here().filter(x => x[0].s === s).sort((a, b) => b[0].v - a[0].v)[0]; if (!best || !best[0].v) return; if (isAge(best[0])) pickCell(best[1]); else { focus = best[0].cluster; picked = selected = null; redraw(); } }
    function choose(id) { const e = noteById.get(id); if (e) { shown = ageDial; selected = id; focus = e.cluster; picked = hovered = null; redraw(); } }
    function open(id) { choose(id); onOpen(id); }
    const triage = () => onAction("triage");
    const held = L.rings.flatMap(r => r.tasked).filter(n => waited(n) > HOLD_DAYS).sort((a, b) => waited(b) - waited(a)), oldest = L.rings.flatMap(r => r.tasked).sort((a, b) => waited(b) - waited(a))[0];
    const concentrated = L.rings.filter(r => r.tot >= 10).map(r => ({ r, k: Math.max(...r.wd) / r.tot })).sort((a, b) => b.k - a.k)[0];
    const insights = [];
    if (held.length) insights.push({ text: `${plural(held.length, "note")} ${held.length === 1 ? "has" : "have"} a task waiting more than ${HOLD_DAYS} days. Each is either still wanted or can be crossed off.`, label: "Triage", run: triage });
    if (oldest && waited(oldest) > 30) insights.push({ text: `${clip(oldest.name, 40)} has waited longest: ${waited(oldest)} days.`, label: "Open note", run: () => open(oldest.id) });
    if (timed.length) insights.push({ text: `Mentions peak on ${timed[0].labels[timed[0].peak]} and in ${timed[1].labels[timed[1].peak]}.`, label: "Busiest topic", run: () => pick(L.rings[L.rings.length - 1].cluster) });
    if (concentrated && concentrated.k > 0.3) insights.push({ text: `${concentrated.r.name} clusters on ${WD[peakOf(concentrated.r, "wd")]}: ${Math.round(concentrated.k * 100)}% of its mentions.`, label: "Show its loops", run: () => pick(concentrated.r.cluster) });
    frame.explain({
      plain: "Picture a sun throwing loops of fire all round its edge. Each place round the edge is a weekday, a month, or a span of waiting, and each colour is a topic. A topic's loop burns bright where it comes up in your daily notes, or where its open tasks have sat, red past three months.",
      about: `Week, Year and Waiting are three suns. A topic's loops reach the same distance all the way round, the busiest topic's farthest. On Week and Year a loop's brightness, strands and height when you tilt are the topic's mentions on that weekday or month measured against its fullest one. It counts mentions in daily notes, not hours worked, and the yellow hand is right now. On Waiting each note with open tasks counts once, by how long its oldest task has waited; pick a loop to open its notes and tick tasks off.`,
      legend: [{ color: theme.fg, text: "bright loop, many strands = the topic comes up most then" }, { color: "#2a1a14", text: "dark = comes up rarely, or nothing waiting" }, ...(L.tasks ? [{ color: RED, text: `red = open tasks waiting ${HOLD_DAYS}+ days` }] : []), ...(timed.length ? [{ color: NOW, text: "yellow hand = now" }] : [])], insights,
    });
    // a picked topic's mentions this week against its usual week
    const week = c => { const s = ((data.timeline || {}).clusters || {})[c]; if (!s || s.length < 2) return []; return [`This week ${plural(s[s.length - 1], "mention")} · usual ${(s.slice(0, -1).reduce((a, b) => a + b, 0) / (s.length - 1)).toFixed(1)}`]; };
    function controls() {
      const chosen = picked != null || selected, n = focus != null && !chosen ? notesOf(focus)[0] : null;
      const cell = selected ? waitingCell(selected) : picked != null ? L.cells[picked] : null, notes = cell ? notesIn(cell).slice(0, 3) : [];
      frame.controls({ lines: cell ? [`${byRing.get(cell.cluster).name} · ${AGES[cell.s].long}`, ...week(cell.cluster)] : focus != null ? [byRing.get(focus).name, ...week(focus)] : ["Pick a loop to see its topic"], buttons: [
        ...(L.dials.length > 1 ? L.dials.map((d, di) => ({ label: { wd: "Week", mo: "Year", age: "Waiting" }[d.key], title: { wd: "The days of the week", mo: "The months of the year", age: "How long open tasks have waited" }[d.key], on: di === shown, run: () => show(di) })) : []),
        ...notes.map(x => ({ label: clip(x.name, 18), title: `Open ${x.name}, ${plural(x.tasks, "open task")}, waiting ${plural(waited(x), "day")}`, run: () => open(x.id) })),
        ...(n ? [{ label: `Open ${clip(n.name, 18)}`, title: `Open ${n.name}, the topic's most linked note`, run: () => onOpen(n.id) }] : []),
        ...(L.tasks ? [{ label: "Triage", main: true, title: "Go through the open tasks one by one", run: triage }] : []),
        ...(focus != null ? [{ label: "Clear", title: "Show every topic again", run: clear }] : []),
        tilting("Tilt into 3D: a loop stands as tall as its heat", "Look straight down again")] });
    }
    if (inputs.selected) choose(inputs.selected);
    controls(); paint();
    const top = L.rings[L.rings.length - 1];
    return {
      targets: () => here().map(([c, i]) => {
        const tip = `${byRing.get(c.cluster).name} · ${slotName(c)} · ` + (isAge(c) ? `${plural(c.v, "note")}, ${plural(c.tasks, "open task")}` : `${plural(c.v, "mention")} (${share(c)}%)`);
        return { at: apex(c), r: STEP * 0.5, key: { kind: "ring", id: c.cluster, cell: i, tip, holds: holds(c) } }; }),
      click(k) { if (k.kind !== "ring") return; const c = L.cells[k.cell]; if (isAge(c) && c.v) pickCell(k.cell); else pick(k.id); },
      hover(k) { const h = k && k.kind === "ring" ? k.cell : null; if (h !== hovered) { hovered = h; paint(); } },
      // the host's selection (its triage queue steps through notes): a note with open tasks shows on its Waiting cell
      update(next) {
        if (!("selected" in next) || next.selected === selected) return;
        if (noteById.has(next.selected)) choose(next.selected); else if (selected) clear();
      },
      // the sun boils and light runs along the loops; the hand's bead breathes, and the slice it stands in glows with it (one slow breath about every 4 seconds)
      tick(t) { sunTime.value = t; const b = 0.5 + 0.5 * Math.sin((t * 2 * Math.PI) / 4); for (const h of hands) { h.bead.scale.setScalar(0.85 + 0.45 * b); h.edges.material.opacity = 0.2 + 0.4 * b; } },
      stat,
      today() {
        if (held.length) return { text: `${plural(held.length, "note")} ${held.length === 1 ? "has" : "have"} tasks waiting ${HOLD_DAYS}+ days · oldest: ${clip(held[0].name, 30)} (${waited(held[0])} days)`, label: "Triage", run: triage };
        if (!timed.length) return null;
        const w = L.now.wd, best = L.rings.filter(r => r.tot).map(r => ({ r, k: r.wd[w] / r.tot })).sort((a, b) => b.k - a.k)[0], n = best && notesOf(best.r.cluster)[0];
        return best && best.k > 0 ? { text: `It is ${WD[w]}: ${clip(best.r.name, 30)} usually comes up most on this day (${Math.round(best.k * 100)}% of its mentions)`, label: n ? "Open note" : "Show loops", run: () => (n ? onOpen(n.id) : pick(best.r.cluster)) } : null;
      },
      relabel: () => { paint(); controls(); },
      api: { boiled: () => sunTime.value, drawnSuns: () => groups.filter(g => g.group.visible).length, bare: on => { groups[shown].group.visible = !on; }, spot: i => apex(L.cells[i]), shown: () => L.dials[shown].key, show: key => show(L.dials.findIndex(d => d.key === key)), strands: i => strandsOf(L.cells[i]), beadScale: () => (hands[0] ? hands[0].bead.scale.x : null), layout: () => L, focus: () => focus, selected: () => selected, hovered: () => hovered, tilted: () => orbit.tilted, rings: () => L.rings.length, cells: () => L.cells.length, cell: (d, r, s) => cellOf.get(`${d}:${r}:${s}`), top: () => top && top.cluster },
      dispose() {},
    };
  },
};
