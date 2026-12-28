// Heat clock (it holds the old Radar: the Waiting dial): the layout on a hand-built vault (a known answer), then the real dev page in headless Chrome: cells are drawn, a real
// click on a cell picks its topic (and a second click clears it), the host's note opens from the picked ring, Tilt switches to 3D
// and back, a drag slides the screen and opens nothing, and with no rhythm it says so.
//   node tests/test_clock.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { clockLayout, SUN, peakOf, ageSlot, AGES, HOLD_DAYS, MAX_RINGS, STEP, reachOf } from "../src/scenes/clock.js";
import { loopShape, loopPoint, strandsOf } from "../src/models/sun.js";
import { RETIRED } from "../src/index.js";

const NAME = "clock", { ok, same, done } = checks(NAME);
const N = (id, cluster, extra) => ({ id, name: id, cluster, inlinks: 0, outlinks: 0, ...extra });
const data = {
  nodes: [N("a", 0, { inlinks: 5 }), N("b", 0, { inlinks: 9 }), N("c", 1), N("p", 0, { person: true, inlinks: 99 })], links: [], wanted: [],
  clusters: [{ id: 0, name: "Zero" }, { id: 1, name: "One" }, { id: 2, name: "Two" }],
  rhythm: { 0: { wd: [10, 0, 0, 2, 0, 0, 0], mo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 0, 0] }, 1: { wd: [0, 0, 4, 0, 0, 1, 0], mo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 2, 0] }, 2: { wd: [1, 1, 0, 0, 0, 0, 0], mo: new Array(12).fill(0) }, 9: { wd: [5, 5, 5, 5, 5, 5, 5], mo: new Array(12).fill(1) } },
};
const wed = new Date(2026, 10, 11, 12, 0);   // Wednesday 11 November 2026, noon
const L = clockLayout(data, wed), cell = (d, r, s) => L.cells.find(c => c.dial === d && c.ring === r && c.s === s);
same("a ring for each topic with three or more mentions that the vault knows, the busiest outside", L.rings.map(r => r.cluster), [1, 0]);
same("two dials: the week has 7 cells a ring, the year 12", [L.dials.map(d => d.n), L.cells.length], [[7, 12], (7 + 12) * 2]);
same("a dial's busiest slot is the sum of its rings", [L.dials[0].labels[L.dials[0].peak], L.dials[1].labels[L.dials[1].peak]], ["Mon", "Oct"]);
same("a ring's own busiest weekday and month", [peakOf(L.rings[1], "wd"), peakOf(L.rings[1], "mo")], [0, 9]);
ok(cell(0, 1, 0).t === 1 && cell(0, 1, 3).t === 0.2 && cell(0, 1, 1).t === 0, "heat is a cell's share of its ring's busiest slot");
ok(cell(0, 1, 0).h > cell(0, 1, 3).h && cell(0, 1, 3).h > cell(0, 1, 1).h, "a hotter loop stands taller, and an empty one nearly flat");
ok(Math.abs(cell(0, 1, 0).r1 - cell(0, 0, 0).r1 - STEP) < 1e-9 && cell(0, 1, 0).r1 === reachOf(1) && L.rOut > reachOf(1), "a topic's loops reach farther than the one inside it, the busiest farthest");
ok(cell(0, 1, 0).half > cell(0, 0, 0).half && cell(0, 1, 0).half < (cell(0, 1, 0).a1 - cell(0, 1, 0).a0) / 2, "and stand wider, inside their slot");
same("now: Wednesday, November", [L.now.wd, L.now.mo], [2, 10]);
ok(Math.abs(L.now.frac.wd - 2.5 / 7) < 1e-9, "the weekday hand is half way through Wednesday at noon");
same("no rhythm and no tasks: no rings", clockLayout({ ...data, rhythm: undefined }).rings, []);

// a cell's loop
{
  const c = cell(0, 1, 0), radius = p => Math.hypot(p[0], p[2]), from = loopPoint(c, 0), top = loopPoint(c, 0.5), to = loopPoint(c, 1);
  ok(Math.abs(radius(from) - SUN) < 1e-9 && Math.abs(radius(to) - SUN) < 1e-9 && from[1] === 0, "a loop starts and ends on the sun's edge");
  ok(Math.abs(radius(top) - c.r1) < 1e-9 && Math.abs(top[1] - c.h) < 1e-9, "and reaches its topic's distance, as high as its heat, half way round");
  const turn = p => { let a = Math.atan2(p[2], p[0]) - c.a0; while (a < -0.5) a += 2 * Math.PI; while (a > 6) a -= 2 * Math.PI; return a; };
  const way = Array.from({ length: 21 }, (_, i) => turn(loopPoint(c, i / 20)));
  ok(Math.min(...way) > 0 && Math.max(...way) < c.a1 - c.a0, "it stays in its own slot");
  const hot = loopShape(c, 3), none = loopShape(cell(0, 1, 1), 4);
  ok(hot.at.length > 0 && hot.along.length === (hot.at.length / 3) * 2 && hot.lineAlong.length === (hot.lines.length / 3) * 2, "a ribbon and strands, each corner with its place along the loop");
  ok(strandsOf(c) > strandsOf(cell(0, 1, 3)) && strandsOf(cell(0, 1, 1)) === 0 && none.lines.length === 0 && none.at.length === hot.at.length, "more strands where the topic comes up more, none where it never does");
  ok(SUN > 2 && SUN < reachOf(0), "the sun sits inside the nearest loops");
}

// the Waiting dial: how long each topic's open tasks have waited (a note counts once, at its oldest task)
same("the age bands, and where each wait falls", [AGES.length, [0, 7, 8, 30, 31, 90, 91, 365, 366].map(ageSlot)], [5, [0, 0, 1, 1, 2, 2, 3, 3, 4]]);
ok(HOLD_DAYS === 90 && ageSlot(HOLD_DAYS) < ageSlot(HOLD_DAYS + 1), "past 90 days is a band of its own");
const work = { ...data, nodes: [N("a", 0, { tasks: 3, taskAge: 400 }), N("b", 0, { tasks: 1, taskAge: 5 }), N("c", 2, { tasks: 2, age: 120 }), N("d", 1), N("p", 0, { tasks: 9, person: true })] };
const W = clockLayout(work, wed), ringOf = c => W.rings.findIndex(r => r.cluster === c), at = (c, s) => W.cells.find(x => W.dials[x.dial].key === "age" && x.ring === ringOf(c) && x.s === s);
same("three dials when there are tasks", [W.dials.map(d => d.key), W.cells.length], [["wd", "mo", "age"], 3 * (7 + 12 + 5)]);
same("a topic with tasks has a ring even with few mentions", W.rings.map(r => r.cluster).sort(), [0, 1, 2]);
same("every open task is counted once (not a person's)", [W.tasks, W.notes, W.holding], [6, 3, 2]);
same("a cell counts the notes and tasks of its band", [at(0, 4).v, at(0, 4).tasks, at(0, 0).v, at(2, 3).tasks], [1, 3, 1, 2]);
ok(at(0, 4).holding && at(2, 3).holding && !at(0, 0).holding && !at(0, 1).holding, "bands past 90 days with notes in them are holding");
same("a ring lists its task notes, longest waiting first", W.rings[ringOf(0)].tasked.map(n => n.id), ["a", "b"]);
same("tasks and no rhythm: the Waiting dial alone", clockLayout({ ...work, rhythm: undefined }, wed).dials.map(d => d.key), ["age"]);
const many = { nodes: Array.from({ length: 20 }, (_, i) => N("m" + i, i, { tasks: 1, taskAge: 10 })).concat(N("none", 99, { tasks: 4, taskAge: 10 })), links: [], wanted: [], clusters: Array.from({ length: 20 }, (_, i) => ({ id: i, name: "T" + i })) };
const M = clockLayout(many, wed);
same("past the ring limit the rest share one ring, and no task goes missing", [M.rings.length, M.rings[0].name, M.cells.reduce((s, c) => s + (c.tasks || 0), 0)], [MAX_RINGS, "Other topics", 24]);
same("a saved or linked Radar opens the Heat clock", RETIRED.radar, { view: "clock", inputs: {} });

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
const buttons = () => ev(`[...document.querySelectorAll(".vgv-controls button")].map(b => b.textContent)`);
const tap = label => ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => x.textContent === ${JSON.stringify(label)}); if (b) b.click(); return !!b; })()`);
const settle = async () => { await ev(`new Promise(r => setTimeout(r, 200))`); await page.drawn(); };
// the colour on screen at the top of every loop of the sun shown, and the sun's own middle
const readLoops = () => ev(`(async () => { const L = ${A}.layout(), r = document.querySelector("#host canvas").getBoundingClientRect();
  const read = async () => { const img = new Image(); img.src = ${V}.snapshot(); await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    return i => { const p = ${V}.pageAt(${A}.spot(i)); return [...x.getImageData(Math.round((p.x - r.left) / r.width * img.width), Math.round((p.y - r.top) / r.height * img.height), 1, 1).data].slice(0, 3); }; };
  const full = await read(); ${A}.bare(true); const sky = await read(); ${A}.bare(false);
  return L.cells.map((k, i) => { if (L.dials[k.dial].key !== ${A}.shown()) return null; const q = full(i), back = sky(i);
    return { at: k.ring, t: k.v ? k.t : 0, hold: !!k.holding, rgb: q, out: Math.hypot(q[0] - back[0], q[1] - back[1], q[2] - back[2]) }; }).filter(Boolean); })()`);
const middle = () => ev(`(async () => { const img = new Image(); img.src = ${V}.snapshot(); await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const r = document.querySelector("#host canvas").getBoundingClientRect(), p = ${V}.pageAt([0, 0, 0]), q = ${V}.pageAt([3, 0, 0]), w = Math.max(4, Math.round((q.x - p.x) / r.width * img.width));
  const data = x.getImageData(Math.round((p.x - r.left) / r.width * img.width) - w / 2, Math.round((p.y - r.top) / r.height * img.height) - w / 2, w, w).data;
  let red = 0, blue = 0, seen = []; for (let i = 0; i < data.length; i += 4) { red += data[i]; blue += data[i + 2]; seen.push(data[i]); } return { red: red / seen.length, blue: blue / seen.length, seen: seen.join(), t: ${A}.boiled() }; })()`);
try {
  // a fixed time: the hand marks right now, and on the real clock it can cross the very pixel a colour is read from
  same("Heat clock mounts with the sample graph, moving", await page.mount("clock", { now: "2026-11-11T09:00:00" }, undefined, { motion: true }), null);
  await page.drawn();
  same("what it asks of the host", await ev(`VaultGraphViews.VIEWS.find(v => v.id === "clock").actions`), ["graph", "triage"]);
  same("Radar is not a view of its own", await ev(`VaultGraphViews.VIEWS.some(v => v.id === "radar")`), false);
  ok((await ev(`${A}.rings()`)) >= 2 && (await ev(`${A}.cells()`)) === (await ev(`${A}.rings()`)) * 24, "a loop for each topic in every slot of all three suns");
  const pic = await page.pixels();
  ok(pic.lit > 20000 && pic.colours > 3, `the sun and its loops are drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/^\d+ topics? · busiest [A-Z][a-z]{2} · [A-Z][a-z]{2} · \d+ open tasks?$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  ok((await text(".vgv-legend")).includes("now") && (await text(".vgv-legend")).includes("waiting 90+ days"), "the legend names the hand and the red loops");
  await page.shot("clock");
  const first = await middle(); await ev(`new Promise(r => setTimeout(r, 900))`); await page.drawn(); const later = await middle();
  ok(first.red > 40 && first.red > 2 * first.blue, `the sun is there, orange (red ${first.red.toFixed(0)}, blue ${first.blue.toFixed(0)})`);
  ok(later.t > first.t && later.seen !== first.seen, `and its surface moves (${first.t.toFixed(1)}s to ${later.t.toFixed(1)}s)`);
  // the loops and their day names are framed inside the pane
  const inside = await ev(`(() => { const L = ${A}.layout(), r = document.querySelector("#host canvas").getBoundingClientRect(), out = L.rOut + 1.3;
    const ps = [[out, 0], [-out, 0], [0, out], [0, -out]].map(([x, z]) => ${V}.pageAt([x, 0, z])), xs = ps.map(p => p.x), ys = ps.map(p => p.y);
    return { left: Math.min(...xs) - r.left, right: r.right - Math.max(...xs), top: Math.min(...ys) - r.top, bottom: r.bottom - Math.max(...ys), tall: (Math.max(...ys) - Math.min(...ys)) / r.height }; })()`);
  ok(Math.min(inside.left, inside.right, inside.top, inside.bottom) >= 0 && inside.tall > 0.6, `the sun fills the pane and nothing is cut off: ${JSON.stringify(inside)}`);

  // the three suns, one at a time, and the glow never makes one heat read as another
  same("Week, Year and Waiting are offered", (await buttons()).slice(0, 3), ["Week", "Year", "Waiting"]);
  same("Week is shown first", await ev(`${A}.shown()`), "wd");
  for (const [label, key, n] of [["Week", "wd", 7], ["Year", "mo", 12], ["Waiting", "age", 5]]) {
    ok(await tap(label), `${label} is pressed`); await settle();
    same(`${label} shows its own sun`, await ev(`${A}.shown()`), key);
    same("and only that one", await ev(`${A}.drawnSuns()`), 1);
    const loops = await readLoops();
    same(`with a loop a topic in each of its ${n} places`, loops.length, (await ev(`${A}.rings()`)) * n);
    const pairs = loops.flatMap((a, i) => loops.slice(i + 1).filter(b => b.at === a.at && b.hold === a.hold && Math.abs(a.t - b.t) >= 0.25).map(b => ({ a, b, gap: Math.hypot(...a.rgb.map((v, m) => v - b.rgb[m])) })));
    const faint = pairs.filter(p => p.gap < 14);
    ok(!faint.length, `${label}: heat steps of a topic stay apart on screen (${faint.length} of ${pairs.length} too close: ${JSON.stringify(faint.slice(0, 3))})`);
    // against the same spot with the loops away, so the sun's own glow doesn't count for or against a loop
    const empties = loops.filter(c => c.t === 0), lit = loops.filter(c => c.t > 0);
    ok(lit.length > 0 && lit.every(c => c.out > 38) && empties.every(c => c.out < 38), `${label}: a loop with something in it shows, an empty one doesn't (${JSON.stringify([...empties.filter(c => c.out >= 38), ...lit.filter(c => c.out <= 38)].slice(0, 3))})`);
    await page.shot(`clock-${key}`);
  }
  ok(await tap("Week"), "back to Week"); await settle();
  await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 700, deviceScaleFactor: 1, mobile: false }); await ev(`new Promise(r => setTimeout(r, 200))`);
  await page.mount("clock"); await settle();
  await page.shot("clock-360");
  await page.send("Emulation.clearDeviceMetricsOverride"); await ev(`new Promise(r => setTimeout(r, 200))`);
  await page.mount("clock", { now: "2026-11-11T09:00:00" }); await settle();

  const ring = (await page.grid(16)).map(p => p.key && { ...p, ...p.key }).find(k => k && k.kind === "ring");
  ok(!!ring, "a loop is on screen to click");
  if (ring) {
    await page.click(ring);
    same("a click picks the loop's topic", await ev(`${A}.focus()`), ring.id);
    const name = (await ev("window.__DATA")).clusters.filter(c => c.id === ring.id).map(c => c.label || c.name)[0];
    ok((await text(".vgv-stat")).startsWith(name) && / · \d+ mentions?( |$)/.test(await text(".vgv-stat")), `the stat line names the topic: ${await text(".vgv-stat")}`);
    await page.shot("clock-picked");
    ok(await page.press("Show every topic again"), "there is a Clear button");
    same("Clear shows every topic again", await ev(`${A}.focus()`), null);
    await page.click(ring);
    // picking adds a line of controls and the picture moves to make room, so the loop is pressed where it is now
    await settle();
    await page.click(await ev(`${V}.pageAt(${A}.spot(${ring.cell}))`));
    same("a second click on the same topic clears it", await ev(`${A}.focus()`), null);
    await page.click(ring);
    const openTitle = await ev(`[...document.querySelectorAll(".vgv-frame button")].map(b => b.title).find(t => t.endsWith("most linked note"))`);
    ok(!!openTitle && await page.press(openTitle), "a picked topic offers its most linked note");
    ok(!!(await ev("window.__opened")), "which opens that note in the host");
    await page.press("Show every topic again");
  }
  ok(await page.press("Mon: show its busiest topic") || await ev(`[...document.querySelectorAll(".vgv-frame *")].some(e => (e.title || "").endsWith("show its busiest topic"))`), "a day's name can be pressed for its busiest topic");
  await page.press("Show every topic again");
  // a Waiting cell: its notes are offered, one press opens one so its tasks can be ticked off
  const sample = await ev("window.__DATA"), weekly = { ...sample, timeline: { clusters: Object.fromEntries(sample.clusters.map(c => [c.id, [1, 3, 5]])) } };
  await page.mount("clock", undefined, weekly); await page.drawn(); await ev("window.__opened = null; window.__actions.length = 0");
  await tap("Waiting"); await settle();
  const waiting = await ev(`(() => { const L = ${A}.layout(); return L.cells.map((c, i) => [L.dials[c.dial].key, c.v, i]).filter(x => x[0] === "age" && x[1] > 0).map(x => x[2]); })()`);
  ok(waiting.length > 0, "the sample graph has waiting tasks");
  const cell = (await page.grid(16)).map(p => p.key && { ...p, ...p.key }).find(k => k && k.kind === "ring" && waiting.includes(k.cell));
  ok(!!cell, "a Waiting cell is on screen to click");
  if (cell) {
    await page.click(cell);
    ok(/ · \d+ notes? · \d+ open tasks?$/.test(await text(".vgv-stat")), `the stat line counts the cell: ${await text(".vgv-stat")}`);
    const first = await ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => / waiting \\d+ days?$/.test(x.title)); if (!b) return null; b.click(); return b.title; })()`);
    ok(!!first, "its notes are offered by name");
    const id = await ev("window.__opened");
    ok(!!id && (await ev(`${A}.selected()`)) === id, `pressing one opens and selects it: ${id}`);
    ok(/ · \d+ open tasks? · waiting \d+ days$/.test(await text(".vgv-stat")), `the stat line describes the note: ${await text(".vgv-stat")}`);
    await page.shot("clock-waiting");
  }
  ok((await text(".vgv-controls")).includes("This week 5 mentions · usual 2.0"), "a picked topic says this week against its usual");
  await tap("Week"); await settle(); same("going to another sun keeps the topic", await ev(`${A}.shown()`), "wd");
  ok(await page.press("Show every topic again"), "Clear leads back");
  await ev("window.__actions.length = 0");
  const triage = await ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => x.textContent === "Triage"); if (b) b.click(); return !!b; })()`);
  ok(triage, "a Triage button is on the view"); same("which asks the host for the queue", await ev("window.__actions"), ["triage"]);
  // the host's selection (its triage queue steps through notes): the note's ring and cell are marked
  const tasked = await ev(`${A}.layout().rings.flatMap(r => r.tasked.map(n => ({ id: n.id, cluster: r.cluster })))`);
  await ev(`${V}.update({ selected: ${JSON.stringify(tasked[0].id)} })`); await page.drawn();
  same("the host's note brings up the Waiting sun", await ev(`${A}.shown()`), "age");
  same("the host's note picks its topic", await ev(`[${A}.focus(), ${A}.selected()]`), [tasked[0].cluster, tasked[0].id]);
  await ev(`${V}.update({ selected: null })`);
  same("and the host can clear it", await ev(`[${A}.focus(), ${A}.selected()]`), [null, null]);

  await ev("window.__opened = null");
  same("it opens flat", await ev(`${A}.tilted()`), false);
  ok(await page.press("Tilt into 3D: a loop stands as tall as its heat"), "there is a Tilt button");
  same("Tilt lifts it into 3D", await ev(`${A}.tilted()`), true);
  await page.drawn(); await page.shot("clock-tilted");
  ok(await page.press("Look straight down again"), "and a Flat button to come back");

  // flat, a drag slides the dials; in 3D it turns them, and flat again the compass is upright
  await ev("window.__opened = null");
  const empty = (await page.grid(20)).find(p => !p.key), drag = () => page.drag(empty, { x: empty.x + 120, y: empty.y + 40 });
  ok(!!empty, "there is empty space to drag");
  const before = await ev(`${V}.turn()`);
  await drag();
  let after = await ev(`${V}.turn()`);
  ok(after.yaw === before.yaw && after.pitch === before.pitch && !(await ev("window.__opened")), "flat, a drag slides it (the compass stays) and opens nothing");
  await ev("window.__tilts.length = 0");
  same("the host can lift it into 3D", await ev(`${V}.tilt(true)`), true);
  same("the button follows", await ev(`[...document.querySelectorAll(".vgv-frame button")].some(b => b.textContent === "Flat")`), true);
  same("what the host asked for isn't reported back to it", await ev("window.__tilts"), []);
  await drag();
  after = await ev(`${V}.turn()`);
  ok(Math.abs(after.yaw - before.yaw) > 0.5 && !(await ev("window.__opened")), `in 3D, a drag turns it (${before.yaw} to ${after.yaw}) and opens nothing`);
  for (let i = 0; i < 4; i++) await page.drag(empty, { x: empty.x, y: empty.y + 200 });
  same("dragged as far over as it goes, it is still in 3D", await ev(`${A}.tilted()`), true);
  await drag();
  ok((await ev(`${V}.turn()`)).yaw !== after.yaw, "and a drag still turns it");
  ok(await page.press("Look straight down again"), "Flat is still offered");
  same("a press of the view's own button is told to the host", await ev("window.__tilts"), [false]);
  same("flat again, the compass is upright and it looks straight down", await ev(`(() => { const t = ${V}.turn(); return [t.yaw, t.pitch]; })()`), [0, 1.5]);

  const all = await ev("window.__DATA");
  same("a vault without a rhythm or tasks mounts", await page.mount("clock", undefined, { ...all, rhythm: {}, nodes: all.nodes.map(n => ({ ...n, tasks: 0 })) }), null);
  ok((await text(".vgv-controls")).includes("There is nothing to show yet."), "it says there is nothing to show");
  ok(await page.press("Open the graph"), "and offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
