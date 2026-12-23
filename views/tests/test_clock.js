// Heat clock (it holds the old Radar: the Waiting dial): the layout on a hand-built vault (a known answer), then the real dev page in headless Chrome: cells are drawn, a real
// click on a cell picks its topic (and a second click clears it), the host's note opens from the picked ring, Tilt switches to 3D
// and back, a drag slides the screen and opens nothing, and with no rhythm it says so.
//   node tests/test_clock.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { clockLayout, cellShape, peakOf, ageSlot, AGES, HOLD_DAYS, MAX_RINGS, RING0, STEP } from "../src/scenes/clock.js";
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
ok(cell(0, 1, 0).h > cell(0, 1, 3).h && cell(0, 1, 3).h > cell(0, 1, 1).h, "a hotter cell is taller, and an empty one nearly flat");
ok(Math.abs(cell(0, 1, 0).r0 - (RING0 + STEP)) < 1e-9 && L.rOut === RING0 + 2 * STEP, "rings step outwards, the busiest last");
same("now: Wednesday, November", [L.now.wd, L.now.mo], [2, 10]);
ok(Math.abs(L.now.frac.wd - 2.5 / 7) < 1e-9, "the weekday hand is half way through Wednesday at noon");
ok(clockLayout(data, wed, true).dials[1].centre[0] === 0 && L.dials[1].centre[1] === 0, "the dials sit side by side, or one above the other on a tall screen");
same("no rhythm and no tasks: no rings", clockLayout({ ...data, rhythm: undefined }).rings, []);

// a cell's shape, on a week cell (a seventh of the dial, the widest step a flat side could show on)
{
  const c = cell(0, 1, 0), mid = L.dials[0].centre, { at, top } = cellShape(c, mid), corners = [];
  for (let i = 0; i < at.length; i += 3) corners.push([at[i] - mid[0], at[i + 1], at[i + 2] - mid[1]]);
  const turn = p => { let a = Math.atan2(p[2], p[0]) - c.a0; while (a < -0.5) a += 2 * Math.PI; while (a > 6) a -= 2 * Math.PI; return a; };
  const edge = [...new Set(corners.slice(0, top).filter(p => Math.abs(Math.hypot(p[0], p[2]) - c.r1) < 1e-6).map(p => turn(p).toFixed(6)))].map(Number).sort((a, b) => a - b);
  const widest = Math.max(...edge.slice(1).map((a, i) => a - edge[i]));
  ok(edge.length > 2 && widest <= (5.01 * Math.PI) / 180, `a cell's outer edge turns at most 5 degrees at a time, so it reads as a curve (got ${((widest * 180) / Math.PI).toFixed(1)})`);
  ok(edge[0] > 0 && edge[edge.length - 1] < c.a1 - c.a0 && edge[edge.length - 1] - edge[0] > (c.a1 - c.a0) * 0.9, "a cell fills its slot, less a thin gap at each side");
  ok(top > 0 && corners.slice(0, top).every(p => p[1] === c.h) && corners.slice(top).some(p => p[1] === 0), "the corners listed first are the whole top, and the walls reach the plate");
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
ok(W.dials[0].centre[0] < W.dials[1].centre[0] && W.dials[1].centre[0] < W.dials[2].centre[0] && W.dials[2].centre[0] - W.dials[1].centre[0] >= 2 * W.rOut + 3, "the three dials sit apart in a row");
const many = { nodes: Array.from({ length: 20 }, (_, i) => N("m" + i, i, { tasks: 1, taskAge: 10 })).concat(N("none", 99, { tasks: 4, taskAge: 10 })), links: [], wanted: [], clusters: Array.from({ length: 20 }, (_, i) => ({ id: i, name: "T" + i })) };
const M = clockLayout(many, wed);
same("past the ring limit the rest share one ring, and no task goes missing", [M.rings.length, M.rings[0].name, M.cells.reduce((s, c) => s + (c.tasks || 0), 0)], [MAX_RINGS, "Other topics", 24]);
same("a saved or linked Radar opens the Heat clock", RETIRED.radar, { view: "clock", inputs: {} });

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  // a fixed time: the hand marks right now, and on the real clock it can cross the very pixel a colour is read from
  same("Heat clock mounts with the sample graph", await page.mount("clock", { now: "2026-11-11T09:00:00" }), null);
  await page.drawn();
  same("what it asks of the host", await ev(`VaultGraphViews.VIEWS.find(v => v.id === "clock").actions`), ["graph", "triage"]);
  same("Radar is not a view of its own", await ev(`VaultGraphViews.VIEWS.some(v => v.id === "radar")`), false);
  ok((await ev(`${A}.rings()`)) >= 2 && (await ev(`${A}.cells()`)) === (await ev(`${A}.rings()`)) * 24, "a ring of cells for each topic on all three dials");
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the dials are drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/^\d+ topics? · busiest [A-Z][a-z]{2} · [A-Z][a-z]{2} · \d+ open tasks?$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  ok((await text(".vgv-legend")).includes("now") && (await text(".vgv-legend")).includes("waiting 90+ days"), "the legend names the hand and the red cells");
  await page.shot("clock");
  // the dials are framed to the pane, not to a ball around them: their labels need the room
  const filled = await ev(`(() => { const L = ${A}.layout(), r = document.querySelector("canvas").getBoundingClientRect(), out = L.rOut + 1.6;
    const xs = L.dials.flatMap(d => [-out, out].map(o => ${V}.pageAt([d.centre[0] + o, 0, d.centre[1]]).x)), ys = L.dials.flatMap(d => [-out, out].map(o => ${V}.pageAt([d.centre[0], 0, d.centre[1] + o]).y));
    return { w: (Math.max(...xs) - Math.min(...xs)) / r.width, h: (Math.max(...ys) - Math.min(...ys)) / r.height, left: Math.min(...xs) - r.left, right: r.right - Math.max(...xs), top: Math.min(...ys) - r.top, bottom: r.bottom - Math.max(...ys) }; })()`);
  ok(Math.max(filled.w, filled.h / 0.68) > 0.85, `the dials fill the pane (${filled.w.toFixed(2)} of its width, ${filled.h.toFixed(2)} of its height)`);
  ok(Math.min(filled.left, filled.right, filled.top, filled.bottom) >= 0, "and none of them is cut off");

  // the light, the enamel and the glass never make one heat read as another: the colour on screen inside a cell, ring by ring.
  // A tall cell leans away from the middle of the picture, over the near half of the next one, so the far half is read (a quarter of the way out), never the edge between them
  const heat = await ev(`(async () => { const L = ${A}.layout(), img = new Image(); img.src = ${V}.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const r = document.querySelector("#host canvas").getBoundingClientRect();
    return L.cells.map(k => { const d = L.dials[k.dial], a = k.a0 + (k.a1 - k.a0) * 0.3, off = q => Math.hypot(q.x - r.left - r.width / 2, q.y - r.top - r.height / 2),
      p = [0.25, 0.75].map(f => k.r0 + (k.r1 - k.r0) * f).map(rr => ${V}.pageAt([d.centre[0] + Math.cos(a) * rr, k.h, d.centre[1] + Math.sin(a) * rr])).sort((m, n) => off(n) - off(m))[0];
      const px = Math.round((p.x - r.left) / r.width * img.width), py = Math.round((p.y - r.top) / r.height * img.height), q = x.getImageData(px, py, 1, 1).data, near = x.getImageData(px - 2, py - 2, 5, 5).data;
      return { at: k.dial + "." + k.ring, t: k.v ? k.t : 0, hold: !!k.holding, rgb: [q[0], q[1], q[2]], near: Math.max(...near.filter((v, i) => i % 4 < 3)) }; }); })()`);
  const pairs = heat.flatMap((a, i) => heat.slice(i + 1).filter(b => b.at === a.at && b.hold === a.hold && Math.abs(a.t - b.t) >= 0.25).map(b => ({ a, b, gap: Math.hypot(...a.rgb.map((v, n) => v - b.rgb[n])) })));
  const faint = pairs.filter(p => p.gap < 14);
  ok(pairs.length > 10 && !faint.length, `heat steps of a ring stay apart on screen (${faint.length} of ${pairs.length} too close: ${JSON.stringify(faint.slice(0, 3))})`);
  const empties = heat.filter(c => c.t === 0);
  ok(empties.length > 0 && empties.every(c => Math.max(...c.rgb) < 70), `an empty cell is dark: ${JSON.stringify(empties.filter(c => Math.max(...c.rgb) >= 70).slice(0, 4))} of ${empties.length}`);
  // two pixels around each point as well: a reading beside an edge changes from one computer to the next
  ok(empties.every(c => c.near < 70), `no empty cell is read beside an edge: ${JSON.stringify(empties.filter(c => c.near >= 70).slice(0, 4))}`);
  // the instrument: a rim, a plate, a hub, a dome and its glint on each dial, with marks engraved where they can be read
  same("each dial has its plate, rim, hub, dome and glint", await ev(`${A}.furniture()`), 15);
  const wide = await ev(`${A}.engraved()`);
  ok(wide.length === 3 && wide.every(m => m.shown && m.px >= 3), `marks are engraved on a wide pane: ${JSON.stringify(wide)}`);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 700, deviceScaleFactor: 1, mobile: false }); await ev(`new Promise(r => setTimeout(r, 200))`);
  await page.mount("clock"); await page.drawn(); await ev(`new Promise(r => setTimeout(r, 200))`); await page.drawn();
  const narrow = await ev(`${A}.engraved()`);
  ok(narrow.every(m => m.shown === m.px >= 3), `at 360 px each mark is readable or left off, never smeared: ${JSON.stringify(narrow)}`);
  await page.shot("clock-360");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 150, height: 200, deviceScaleFactor: 1, mobile: false }); await ev(`new Promise(r => setTimeout(r, 200))`);
  await page.mount("clock"); await page.drawn(); await ev(`new Promise(r => setTimeout(r, 200))`); await page.drawn();
  const tiny = await ev(`${A}.engraved()`);
  ok(tiny.every(m => m.px < 3 && !m.shown), `in a thumbnail the marks are left off: ${JSON.stringify(tiny)}`);
  await page.send("Emulation.clearDeviceMetricsOverride"); await ev(`new Promise(r => setTimeout(r, 200))`);
  await page.mount("clock"); await page.drawn();

  // a mention cell (the Waiting dial has its own checks below)
  const mention = await ev(`(() => { const L = ${A}.layout(); return L.cells.map((c, i) => [L.dials[c.dial].key, i]).filter(x => x[0] !== "age").map(x => x[1]); })()`);
  const ring = (await page.grid(12)).map(p => p.key && { ...p, ...p.key }).find(k => k && k.kind === "ring" && mention.includes(k.cell));
  ok(!!ring, "a cell is on screen to click");
  if (ring) {
    await page.click(ring);
    same("a click picks the cell's topic", await ev(`${A}.focus()`), ring.id);
    const name = (await ev("window.__DATA")).clusters.filter(c => c.id === ring.id).map(c => c.label || c.name)[0];
    ok((await text(".vgv-stat")).startsWith(name) && / · \d+ mentions?( |$)/.test(await text(".vgv-stat")), `the stat line names the ring (and the cell the pointer is on): ${await text(".vgv-stat")}`);
    await page.shot("clock-picked");
    ok(await page.press("Show every topic again"), "there is a Clear button");
    same("Clear shows every topic again", await ev(`${A}.focus()`), null);
    await page.click(ring);
    await page.click(ring);
    same("a second click on the same ring clears it", await ev(`${A}.focus()`), null);
    await page.click(ring);
    const openTitle = await ev(`[...document.querySelectorAll(".vgv-frame button")].map(b => b.title).find(t => t.endsWith("most linked note"))`);
    ok(!!openTitle && await page.press(openTitle), "a picked ring offers its most linked note");
    ok(!!(await ev("window.__opened")), "which opens that note in the host");
  }
  // a Waiting cell: its notes are offered, one press opens one so its tasks can be ticked off
  const sample = await ev("window.__DATA"), weekly = { ...sample, timeline: { clusters: Object.fromEntries(sample.clusters.map(c => [c.id, [1, 3, 5]])) } };
  await page.mount("clock", undefined, weekly); await page.drawn(); await ev("window.__opened = null; window.__actions.length = 0");
  const waiting = await ev(`(() => { const L = ${A}.layout(); return L.cells.map((c, i) => [L.dials[c.dial].key, c.v, i]).filter(x => x[0] === "age" && x[1] > 0).map(x => x[2]); })()`);
  ok(waiting.length > 0, "the sample graph has waiting tasks");
  const cell = (await page.grid(8)).map(p => p.key && { ...p, ...p.key }).find(k => k && k.kind === "ring" && waiting.includes(k.cell));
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
  ok(await page.press("Show every topic again"), "Clear leads back");
  await ev("window.__actions.length = 0");
  const triage = await ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => x.textContent === "Triage"); if (b) b.click(); return !!b; })()`);
  ok(triage, "a Triage button is on the view"); same("which asks the host for the queue", await ev("window.__actions"), ["triage"]);
  // the host's selection (its triage queue steps through notes): the note's ring and cell are marked
  const tasked = await ev(`${A}.layout().rings.flatMap(r => r.tasked.map(n => ({ id: n.id, cluster: r.cluster })))`);
  await ev(`${V}.update({ selected: ${JSON.stringify(tasked[0].id)} })`); await page.drawn();
  same("the host's note picks its topic", await ev(`[${A}.focus(), ${A}.selected()]`), [tasked[0].cluster, tasked[0].id]);
  await ev(`${V}.update({ selected: null })`);
  same("and the host can clear it", await ev(`[${A}.focus(), ${A}.selected()]`), [null, null]);

  await ev("window.__opened = null");
  same("it opens flat", await ev(`${A}.tilted()`), false);
  ok(await page.press("Tilt into 3D: a cell is as tall as its heat"), "there is a Tilt button");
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

  // a pane that turns from wide to tall (or back) needs the dials stacked the other way: the view says so, and the host mounts it again
  const shape = async (width, height) => { await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }); await ev(`new Promise(r => setTimeout(r, 200))`); await ev(`${V}.resize()`); await page.drawn(); };
  await shape(1200, 700); await page.mount("clock");
  same("mounted wide, the dials sit side by side and fit", await ev(`[${A}.vertical(), ${V}.fits()]`), [false, true]);
  await shape(390, 800);
  same("narrowed while open, they no longer fit", await ev(`${V}.fits()`), false);
  await page.mount("clock");
  same("mounted again, they are stacked and fit", await ev(`[${A}.vertical(), ${V}.fits()]`), [true, true]);
  await shape(1200, 700);
  same("and widened again, they no longer fit", await ev(`${V}.fits()`), false);
  await page.mount("cas9");
  await shape(390, 800);
  same("a view with one arrangement always fits", await ev(`${V}.fits()`), true);
  await shape(1200, 700);

  const all = await ev("window.__DATA");
  same("a vault without a rhythm or tasks mounts", await page.mount("clock", undefined, { ...all, rhythm: {}, nodes: all.nodes.map(n => ({ ...n, tasks: 0 })) }), null);
  ok((await text(".vgv-controls")).includes("There is nothing to show yet."), "it says there is nothing to show");
  ok(await page.press("Open the graph"), "and offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
