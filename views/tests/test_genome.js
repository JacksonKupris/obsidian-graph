// Genome fold on the real dev page in headless Chrome: every day is a bead, a real click on a note opens it, a real
// click on a day opens that day's journal, a real click on a loop shows the notes its two days share and the chip puts
// it back, a drag turns the fold and opens nothing, the host's selection is marked, and with too few journals it says
// what it needs and its button reaches the host's graph.
//   node tests/test_genome.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { contacts, genomeLayout, crevice, dateMarks, LOOPS } from "../src/scenes/genome.js";

const NAME = "genome", { ok, same, done } = checks(NAME);
// the grid's squares: every pair of days that name a note in common, counted once
same("contacts counts the notes two days share", contacts([[0, 1], [1, 1, 0], [2], []]), [{ a: 0, b: 1, count: 2 }]);

// a day with others crowded round it gets less light than one standing alone, and never goes black
const lit = crevice([[0, 0, 0], [0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5], [50, 0, 0]]);
ok(lit[0] < lit[4] && lit[4] === 1 && lit.every(v => v >= 0.55), `buried days are shaded (${lit})`);
same("months are marked on their first day", dateMarks(["2026-01-30", "2026-02-02", "2026-02-03", "2026-03-01", "2026-04-05"]), [1, 3, 4]);
same("within a few months, each seventh day is", dateMarks(Array.from({ length: 20 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`)), [7, 14]);
same("and many months are thinned evenly", dateMarks(Array.from({ length: 13 }, (_, i) => `20${26 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}-01`), 4), [1, 4, 7, 10]);

// each stretch is a knot of its own: the knots never run into each other, and they stand in time order
const synth = { n: 12, X: Array.from({ length: 12 }, (_, i) => [Math.sin(i * 2.3) * 0.5, Math.cos(i * 1.7) * 0.5, Math.sin(i * 0.9) * 0.5]), domains: [[0, 3], [4, 8], [9, 11]], loops: [{ a: 0, b: 11, count: 2 }] };
const synthStrand = { rows: synth.X.map((_, i) => [i % 3]), ids: ["a", "b", "c"] };
const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
for (const [upright, axis, way, how] of [[false, 0, 1, "left to right"], [true, 1, -1, "top to bottom"]]) {
  const L = genomeLayout(synthStrand, synth, upright);
  ok(synth.domains.every(([a, b], d) => L.beads.slice(a, b + 1).every(p => apart(p, L.knots[d].c) <= L.knots[d].r + 1e-6)), `every day sits in its stretch's knot (${how})`);
  ok(L.knots.every((k, d) => L.knots.every((o, e) => e <= d || apart(k.c, o.c) > k.r + o.r)), `no two knots run into each other (${how})`);
  ok(L.knots.every((k, d) => !d || (k.c[axis] - L.knots[d - 1].c[axis]) * way > 0), `the knots run ${how} in time order`);
  // within a knot the fold's own distances are kept, all at one scale
  const ratio = (i, j) => apart(L.beads[i], L.beads[j]) / apart(synth.X[i], synth.X[j]);
  ok(Math.abs(ratio(4, 5) - ratio(6, 8)) < 1e-6, `inside a knot, days keep the fold's distances (${how})`);
  same(`a control point for each loop's arc (${how})`, L.arcs.length, 1);
}
const split = genomeLayout({ rows: synth.X.map((_, i) => (i === 0 || i === 9 || i === 10 ? [0] : [])), ids: ["a"] }, synth);
ok(apart(split.notes.get("a"), split.knots[2].c) <= split.knots[2].r * 1.2, "a note sits in the knot of the stretch that names it most");
const one = genomeLayout({ rows: [[0], [0], [0], [0]], ids: ["a"] }, { n: 4, X: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], domains: [[0, 3]], loops: [] });
ok(one.beads.every(p => p.every(Number.isFinite)) && new Set(one.beads.map(String)).size === 4, "days the fold puts on one spot are still told apart");

const OFF = `(() => { const v = window.__views, b = document.querySelector("#host canvas").getBoundingClientRect();
  const top = Math.max(...[...document.querySelectorAll(".vgv-legend > *, .vgv-stat")].map(n => n.getBoundingClientRect().bottom));
  const bottom = Math.min(...[...document.querySelectorAll(".vgv-controls button")].map(n => n.getBoundingClientRect().top));
  return v.api.layout().beads.map((p, i) => ({ i, ...v.pageAt(p) })).filter(p => p.x < b.left + 8 || p.x > b.right - 8 || p.y < top + 4 || p.y > bottom - 4).map(p => p.i + " at " + Math.round(p.x) + "," + Math.round(p.y)); })()`;
const phone = await openDev({ mobile: true });
await phone.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
await phone.mount("genome");
await new Promise(r => setTimeout(r, 500));
same("on a phone every day is on screen, clear of the key and the buttons", await phone.ev(OFF), []);
await phone.ev("window.__views.api.show(0); window.__opened = null");
await new Promise(r => setTimeout(r, 400));
const row = await phone.ev(`[...document.querySelectorAll(".vgv-controls button")].map(b => ({ text: b.textContent, high: Math.round(b.getBoundingClientRect().height), top: Math.round(b.getBoundingClientRect().top) }))`);
ok(row.length <= 5 && row.every(b => b.high <= 48) && new Set(row.map(b => b.top)).size <= 2, `on a phone a pick keeps its buttons to two short rows (${row.map(b => b.text + " " + b.high + " high at " + b.top).join(", ")})`);
const pick = await phone.ev(`(() => { const s = window.__DATA.strand, l = window.__views.api.pair(); return { day: s.days[l.a], path: s.paths[l.a] }; })()`);
for (const tilted of [true, false]) {
  await phone.ev(`window.__views.tilt(${tilted}); window.__opened = null`);
  await new Promise(r => setTimeout(r, 400));
  ok(await phone.press(`Open the journal of ${pick.day}`), `a picked day's date on the picture can be pressed (${tilted ? "3D" : "flat"})`);
  same("and opens that journal", await phone.ev("window.__opened"), pick.path);
}
await phone.close();

const page = await openDev();
if (!page) skip(NAME);
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
const labels = () => ev(`[...document.querySelectorAll(".vgv-labels > *")].filter(n => n.style.display !== "none").map(n => n.textContent)`);

try {
  same("Genome fold mounts with the sample fold", await page.mount("genome"), null);
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "genome").actions]`), ["genome", ["graph"]]);
  const S = await ev("window.__DATA.strand"), F = await ev("window.__FOLD");
  const G = await ev(`(() => { const G = ${A}.layout(); return { beads: G.beads.length, notes: ${A}.notes(), loops: ${A}.loops() }; })()`);
  same("a bead a day", G.beads, S.days.length);
  ok(G.notes.length >= 10, `the notes the journals name are placed (${G.notes.length})`);
  same("a loop for each the fold found", G.loops.length, F.loops.length);
  // not a tangle: only the strongest loops are drawn until something is picked
  const counts = F.loops.map(l => l.count).sort((a, b) => b - a), drawn = await ev(`${A}.drawn()`);
  same("at first only the strongest loops are drawn", drawn.length, Math.min(LOOPS, F.loops.length));
  ok(F.loops.length > LOOPS && drawn.every(k => F.loops[k].count >= counts[drawn.length - 1]), `and they are the strongest (${F.loops.length} in all)`);
  ok((await labels()).length <= 14, `few names at first (${(await labels()).length})`);
  const stat = `${F.n} days · ${F.domains.length} stretches · ${F.loops.length} loops`;
  same("the stat line gives the days, the stretches and the loops", [await ev(`${V}.stat()`), await text(".vgv-stat")], [stat, stat]);
  const pic = await page.pixels();
  ok(pic.lit > 3000 && pic.colours > 4, `the fold is drawn, a colour a domain (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(pic.gold > 30, `the loops are drawn in their own colour (${pic.gold} pixels)`);
  ok((await labels()).some(t => /^\w{3} \d+ – \w{3} \d+$/.test(t)), `a long domain is named by its days: ${JSON.stringify((await labels()).slice(0, 4))}`);
  await page.shot("genome-fold");

  // ---- the scenery sits on the fold without moving it
  const off = () => ev(`(() => { const G = ${A}.layout(), at = ${A}.beads(); return Math.max(...G.beads.map((p, i) => Math.hypot(...p.map((v, k) => v - at[i][k])))); })()`);
  ok((await off()) < 1e-3, "every bead is drawn where the fold places it");
  same("a territory a stretch, and a ring at both ends of each loop drawn", await ev(`${A}.scenery()`), { clouds: F.domains.length, clasps: 2 * drawn.length });
  // ---- one double thread wound round the days, a day a core sized and lit by how much it names, inside a nucleus
  const named = S.rows.map(r => new Set(r).size), bare = named.indexOf(Math.min(...named)), full = named.indexOf(Math.max(...named));
  const wound = await ev(`(() => { const at = ${A}.beads(); return [3, ${S.days.length >> 1}, ${S.days.length - 4}].map(i => { const [a, b] = ${A}.thread(i), r = p => Math.hypot(...p.map((v, k) => v - at[i][k]));
    return [r(a), r(b), Math.hypot(...a.map((v, k) => v - b[k]))]; }); })()`);
  ok(wound.every(([a, b, apart]) => Math.abs(a - b) < 0.02 && a > 0.2 && a < 0.5 && apart > 1.8 * a), `two threads wind round each day, on opposite sides (${JSON.stringify(wound)})`);
  const cores = await ev(`${A}.cores()`);
  ok(named[full] > named[bare] && cores[full].size > 1.3 * cores[bare].size && cores[full].light > 1.3 * cores[bare].light, `a day that names more is bigger and brighter (${JSON.stringify([cores[bare], cores[full]])})`);
  const shell = await ev(`(() => { const e = ${A}.envelope(); return { dust: e.dust, out: Math.max(...${A}.layout().beads.map(p => Math.hypot(...p.map((v, k) => v / e.radii[k])))) }; })()`);
  ok(shell.dust > 500 && shell.out < 0.95, `every day is inside the nucleus (${shell.out.toFixed(2)} of the way out, ${shell.dust} motes)`);
  // ---- it arrives as a loose thread and folds itself up
  await page.mount("genome", undefined, undefined, { motion: true });
  await new Promise(r => setTimeout(r, 150));
  const early = { left: await ev(`${A}.unrolled()`), off: await off() };
  ok(early.left > 0.5 && early.off > 3, `it opens as a loose thread (${JSON.stringify(early)})`);
  // the fold moves a frame at a time, so a slow machine takes longer: wait for it to finish, within a limit
  for (let end = Date.now() + 30000; Date.now() < end && (await ev(`${A}.unrolled()`)) !== null;) await new Promise(r => setTimeout(r, 200));
  same("and then folds itself up", [await ev(`${A}.unrolled()`), (await off()) < 1e-3], [null, true]);
  // with another program holding the keyboard one frame is drawn and no more: it opens folded, not as a line
  await ev(`document.hasFocus = () => false`);
  await page.mount("genome", undefined, undefined, { motion: true });
  await new Promise(r => setTimeout(r, 800));
  same("opened while nobody is looking, it is already folded", [await ev(`${A}.unrolled()`), (await off()) < 1e-3], [null, true]);
  await ev(`delete document.hasFocus`);
  await page.mount("genome");
  const covered = () => ev(`(() => { const r = [...document.querySelectorAll(".vgv-labels > *")].filter(n => n.style.display !== "none").map(n => n.getBoundingClientRect()), out = [];
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (r[i].left < r[j].right - 1 && r[j].left < r[i].right - 1 && r[i].top < r[j].bottom - 1 && r[j].top < r[i].bottom - 1) out.push([i, j]);
    return out; })()`);
  const dates = await ev(`${A}.marks()`);
  ok(dates.length >= 3 && (await labels()).filter(t => /^\w{3} \d+$/.test(t)).length >= 2, `dates are written along the strand (${dates.length} marks)`);
  same("no date mark lies over a name", await covered(), []);

  // ---- a real click on a note opens it, and marks it
  const note = await page.find("note");
  ok(!!note, "a note is on screen to click");
  if (note) {
    await page.click(note);
    same("a click on a note opens it", await ev("window.__opened"), note.id);
    same("and it is the selected one", await ev(`${A}.selected()`), note.id);
    const name = await ev(`window.__DATA.nodes.find(n => n.id === ${JSON.stringify(note.id)}).name`);
    ok((await labels()).includes(name.length > 34 ? name.slice(0, 33) + "…" : name), "its name is on the fold");
    await page.shot("genome-selected");
    // its name is a button that does the same as the note itself
    await ev(`${V}.update({ selected: null }); window.__opened = null`);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: note.x, y: note.y, button: "none" });
    ok(await page.press(`Open ${name}`), "the hovered note's name can be pressed");
    same("pressing the name opens the note and selects it, as a click on the note does", [await ev("window.__opened"), await ev(`${A}.selected()`)], [note.id, note.id]);
  }
  same("every day is on screen, clear of the key and the buttons", await ev(OFF), []);
  // ---- a real click on a day opens that day's journal
  await ev("window.__opened = null");
  const day = await page.find("day");
  ok(!!day, "a day is on screen to click");
  if (day) {
    await page.click(day);
    same("a click on a day opens its journal", await ev("window.__opened"), S.paths[day.id]);
    ok(/\d{4}-\d\d-\d\d\.md$/.test(S.paths[day.id]), `a day's note is a journal: ${S.paths[day.id]}`);
    same("the selected note is still the note", await ev(`${A}.selected()`), note && note.id);
  }
  // ---- hovering a day says which day and how many notes it names
  if (day) {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: day.x, y: day.y, button: "none" });
    same("the tooltip", await text(".vgv-tip"), `${S.days[day.id]} · ${new Set(S.rows[day.id]).size} ${new Set(S.rows[day.id]).size === 1 ? "note" : "notes"} named`);
  }
  // ---- a real click on a loop shows the notes its two days share
  await ev("window.__opened = null");
  const loop = await page.find("loop");
  ok(!!loop, "a loop's dot is on screen to click");
  if (loop) {
    await page.click(loop);
    same("a click on a loop shows it", await ev(`${A}.shown()`), loop.id);
    same("and opens nothing", await ev("window.__opened"), null);
    const l = F.loops[loop.id], both = [...new Set(S.rows[l.a].filter(j => S.rows[l.b].includes(j)))].map(j => S.ids[j]);
    same("its notes are the ones named on both its days", [...G.loops[loop.id].ids].sort(), [...both].sort());
    same("as many as the fold counted", both.length, l.count);
    const shownNames = await labels(), inGraph = await ev(`${JSON.stringify(both)}.filter(id => window.__DATA.nodes.some(n => n.id === id)).length`);
    ok(inGraph > 0 && shownNames.length > 0, "the shared notes are named on the fold");
    same("only that loop is drawn", await ev(`${A}.drawn()`), [loop.id]);
    ok((await text(".vgv-controls")).includes("both name"), "the buttons' line says what the two days share");
    const first = await ev(`window.__DATA.nodes.find(n => n.id === ${JSON.stringify(both[0])}).name`);
    await page.shot("genome-loop");
    ok(await page.press(`Open ${first}`), "a shared note has a button");
    same("which opens it", await ev("window.__opened"), both[0]);
    await ev(`${A}.show(${loop.id}); window.__opened = null`);
    ok(await page.press(`Open the journal of ${S.days[l.b]}`), "each of the two days has a button");
    same("which opens that journal", await ev("window.__opened"), S.paths[l.b]);
    ok(await page.press("Show the whole strand"), "a button clears the pick");
    same("and puts the fold back", [await ev(`${A}.shown()`), (await ev(`${A}.drawn()`)).length], [null, drawn.length]);
    await ev("window.__opened = null");
  }
  // ---- the today strip offers the strongest loop
  const best = F.loops.reduce((a, b) => (a.count >= b.count ? a : b));
  const today = await ev(`(() => { const t = ${V}.today(); return t && { text: t.text, label: t.label }; })()`);
  ok(today && today.text.startsWith("Strongest loop: ") && today.text.includes(`name the same ${best.count} notes`) && today.label === "Show them", `the today strip: ${JSON.stringify(today)}`);
  await ev(`${V}.today().run()`);
  same("its button shows that loop", F.loops[await ev(`${A}.shown()`)].count, best.count);

  // ---- a drag turns the fold and opens nothing
  await ev("window.__opened = null");
  const before = await ev(`${V}.turn()`), empty = (await page.grid(20)).find(p => !p.key);
  ok(!!empty, "there is empty space to drag");
  await page.drag(empty, { x: empty.x + 180, y: empty.y + 40 });
  const after = await ev(`${V}.turn()`);
  ok(Math.abs(after.yaw - before.yaw) > 0.5, `a drag turned the fold (${JSON.stringify(after)})`);
  same("and opened nothing", await ev("window.__opened"), null);
  await page.shot("genome-turned");

  // ---- a picked note shows the loops that name it, however weak
  const looped = G.notes.find(id => G.loops.some(l => l.ids.includes(id)));
  await ev(`${V}.update({ selected: ${JSON.stringify(looped)} })`);
  same("a picked note's loops are the ones drawn", await ev(`${A}.drawn()`), G.loops.map((l, k) => (l.ids.includes(looped) ? k : null)).filter(k => k !== null));
  await ev(`${V}.update({ selected: null })`);

  const key = () => ev(`document.querySelector(".vgv-legend").textContent`);
  ok(/bead/.test(await key()) && !/square/.test(await key()), `folded, the key names beads and loops, not squares: ${await key()}`);
  // ---- flat: a grid of day against day
  await ev(`${V}.tilt(false); window.__opened = null`);
  await new Promise(r => setTimeout(r, 300));
  const cells = (await page.grid(8)).filter(p => p.key && p.key.kind === "cell");
  ok(cells.length >= 3, `flat, it is a grid of squares to press (${cells.length} found)`);
  same("flat, there are no territories and no rings", await ev(`${A}.scenery()`), { clouds: 0, clasps: 0 });
  ok(/square = two days/.test(await key()) && !/bead|loop/.test(await key()), `flat, the key names the squares and nothing else: ${await key()}`);
  same("and the strand has finished unrolling", await ev(`${A}.unrolled()`), null);
  same("no beads or loop dots are left to press", (await page.grid(8)).filter(p => p.key && (p.key.kind === "loop" || p.key.kind === "note")).length, 0);
  // an older day's column is left of a newer one's, and its row above
  const corner = await ev(`(() => { const n = ${A}.layout().beads.length; return [${V}.pageAt(${A}.cell(0, 0)), ${V}.pageAt(${A}.cell(n - 1, n - 1))]; })()`);
  ok(corner[0].x < corner[1].x && corner[0].y < corner[1].y, "time runs right and down");
  const box = await ev(`(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; })()`);
  ok((corner[1].y - corner[0].y) / box.h > 0.55 && corner[0].y > box.top + 40 && corner[1].y < box.bottom - 60, `the grid fills the pane between the key and the buttons (${((corner[1].y - corner[0].y) / box.h).toFixed(2)})`);
  await page.shot("genome-flat");
  const inner = cells.find(c => String(c.key.id).split("-").every(Number));
  ok(!!inner, "one of them is off the first day's row and column");
  if (inner) {
    await page.click(inner);
    const [i, j] = String(inner.key.id).split("-").map(Number), pair = await ev(`${A}.pair()`);
    same("a square picks its two days", [pair.a, pair.b], [Math.min(i, j), Math.max(i, j)]);
    same("and lists what both name", [...pair.ids].sort(), [...new Set(S.rows[i].filter(x => S.rows[j].includes(x)))].map(x => S.ids[x]).sort());
    same("it opens nothing by itself", await ev("window.__opened"), null);
    await page.shot("genome-flat-picked");
    ok(await page.press("Show the whole strand"), "and can be cleared");
  }
  await ev(`${V}.tilt(true)`);
  await new Promise(r => setTimeout(r, 300));
  ok(!!(await page.find("loop")), "back in 3D the loops are there again");
  await new Promise(r => setTimeout(r, 1200));
  ok((await off()) < 1e-3, "and every bead is back where the fold places it");

  // ---- the host's selection
  await ev(`${V}.update({ selected: ${JSON.stringify(G.notes[3])} })`);
  same("the host's selected note is marked", await ev(`${A}.selected()`), G.notes[3]);
  await ev(`${V}.update({ selected: null })`);
  same("and unmarked", await ev(`${A}.selected()`), null);

  // ---- too few journals: it says what it needs, and its button opens the graph
  const few = { ...(await ev("window.__DATA")), strand: { days: ["2026-01-05", "2026-01-06"], paths: ["a.md", "b.md"], ids: [], rows: [[], []] } };
  same("two days of journals mount", await page.mount("genome", { fold: { n: 2, X: [[0, 0, 0], [1, 0, 0]], stress: 0, grade: "good", domains: [[0, 1]], loops: [] } }, few), null);
  same("the stat line counts them", await text(".vgv-stat"), "2 days of journals");
  const said = await text(".vgv-controls");
  ok(said.includes("Genome fold needs 4 days of journals that name notes.") && said.includes("2 days so far."), `it says what it needs: ${said}`);
  same("nothing to click on the fold", (await page.grid(40)).filter(p => p.key).length, 0);
  await page.shot("genome-empty");
  ok(await page.press("Open the graph"), "its button is there to press");
  same("and asks the host for the graph", await ev("window.__actions"), ["graph"]);
  same("no journals at all mount too", await page.mount("genome", { fold: { n: 0, X: [], stress: 0, grade: "", domains: [], loops: [] } }, { ...few, strand: { days: [], paths: [], ids: [], rows: [] } }), null);
  same("and say so", await text(".vgv-stat"), "0 days of journals");
  // journals and a fold, but not one note in the graph (a trimmed vault): no note is drawn, and nothing throws
  await ev(`window.__errs = []; addEventListener("error", e => window.__errs.push(String(e.message)))`);
  same("a graph with no notes mounts", await page.mount("genome", undefined, { ...(await ev("window.__DATA")), nodes: [], links: [], clusters: [] }), null);
  await new Promise(r => setTimeout(r, 400));
  same("and draws without an error", await ev("window.__errs"), []);

  // ---- refusals: the host is told what is wrong
  ok(((await page.mount("genome", {})) || "").includes("inputs.fold should be object"), "no fold is refused, and the message says why");
  ok(((await page.mount("genome", { fold: { ...F, n: F.n - 1 } })) || "").includes("the fold is from other data"), "a fold of other journals is refused");
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
