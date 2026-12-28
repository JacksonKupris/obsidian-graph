// Light cones: the cone arithmetic on a hand-built chain with dates (a known answer), then the real dev page in headless
// Chrome: a real click on a note opens it and lights its past and future, hovering does too, the host's selection is marked,
// the today strip offers the note with the longest reach, and with too few dated notes it says what it needs.
//   node tests/test_cones.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { clip } from "../src/text.js";
import { causalGraph, outward, reach, conesLayout, flatLayout, edgeAt, depths, shine, periodsOf, timeScale } from "../src/scenes/cones.js";

const NAME = "cones", { ok, same, done } = checks(NAME);

// a -> b -> c is a chain over three days; d links b the same day as b (no order); e links c by a similar link (carries no cause);
// f is undated; g links a and c but is written after both. Every link is written in either direction to show direction doesn't matter.
const N = (id, born, extra) => ({ id, name: id, born, cluster: 0, ...extra });
const nodes = [N("a", "2026-01-01"), N("b", "2026-01-05"), N("c", "2026-01-09"), N("d", "2026-01-05"), N("e", "2026-01-12"), N("f", undefined), N("g", "2026-01-20")];
const L = (source, target, kind = "link") => ({ source, target, kind });
const links = [L("b", "a"), L("b", "c"), L("b", "d"), L("e", "c", "similar"), L("f", "a"), L("a", "g"), L("c", "g"), L("a", "b")];
same("light climbs a link to a later note and descends one to an earlier note", [outward(true, 0.25), outward(false, 0.25)], [0.25, 0.75]);
const G = causalGraph(nodes, links), names = s => [...s].sort();
same("a note without a day is left out", [...G.day.keys()].sort(), ["a", "b", "c", "d", "e", "g"]);
same("what b rested on", names(reach(G.older, "b")), ["a"]);
same("what b could have touched: c, and g through c or a", names(reach(G.newer, "b")), ["c", "g"]);
same("g rests on all three", names(reach(G.older, "g")), ["a", "b", "c"]);
same("a similar link carries no cause: e has no past", names(reach(G.older, "e")), []);
same("two notes of one day don't order one another", [names(reach(G.older, "d")), names(reach(G.newer, "d"))], [[], []]);
same("a link written twice counts once", G.newer.get("a").filter(x => x === "b").length, 1);
const lay = conesLayout(nodes, G);
ok(lay.pos.get("a")[1] < lay.pos.get("b")[1] && lay.pos.get("b")[1] < lay.pos.get("c")[1] && lay.pos.get("c")[1] < lay.pos.get("g")[1], "an older note sits lower");
same("notes of one day sit at one height", lay.pos.get("b")[1], lay.pos.get("d")[1]);

// a picked note: it takes the axis, what it rested on and could have touched sit inside its cones, everything else outside
const wide = (p) => Math.hypot(p[0], p[2]);
const F = conesLayout(nodes, G, "b"), mine = F.pos.get("b");
same("the picked note stands on the axis", [mine[0], mine[2]], [0, 0]);
same("heights never change with a pick: time is time", [...F.pos].map(([id, p]) => p[1] === lay.pos.get(id)[1]).every(Boolean), true);
const rim = (L, id, from) => { const dy = L.pos.get(id)[1] - L.pos.get(from)[1]; return edgeAt(dy < 0 ? L.edge.past : L.edge.future, Math.abs(dy)); };
for (const id of ["a", "c", "g"]) ok(wide(F.pos.get(id)) < rim(F, id, "b"), `${id} is in b's cones, so it sits inside`);
for (const id of ["d", "e"]) ok(wide(F.pos.get(id)) > rim(F, id, "b") + 0.5, `${id} is unrelated to b, so it sits outside`);
// many unrelated notes: some would land inside by their own nudge, so each must be pushed out
const loners = Array.from({ length: 60 }, (_, i) => N("lone" + i, ["2026-01-01", "2026-01-05", "2026-01-09", "2026-01-12"][i % 4])), crowd = nodes.concat(loners);
const C2 = conesLayout(crowd, causalGraph(crowd, links), "b");
same("no unrelated note is left inside a cone", loners.filter(n => wide(C2.pos.get(n.id)) <= rim(C2, n.id, "b") + 0.5).map(n => n.id), []);

// space is links: how far out a note sits is how many links away it is, by the shortest way
same("steps from a: b and g are one link on, c is two", [...depths(G.newer, "a")].sort(), [["b", 1], ["c", 2], ["g", 1]]);
const A2 = conesLayout(nodes, G, "a");
ok(wide(A2.pos.get("c")) > Math.max(wide(A2.pos.get("b")), wide(A2.pos.get("g"))), "two links away sits further out than one, however late the one was written");
ok(A2.edge.future.every((k, i, all) => !i || (k[0] > all[i - 1][0] && k[1] >= all[i - 1][1])), "a cone only widens as it goes");
same("the rim between two of its points, and past the last", [edgeAt([[0, 1], [10, 5]], 5), edgeAt([[0, 1], [10, 5]], 30)], [3, 5]);
same("light reaches a note as it passes its height", [shine(4, 4), shine(4, 9), shine(4, 4.8) > 0 && shine(4, 4.8) < 1], [1, 0, true]);

// flat: a timeline, left to right (top to bottom on a tall pane), a lane per topic
const mixed = nodes.map((n, i) => ({ ...n, cluster: i % 2 })), MG = causalGraph(mixed, links);
const flat = flatLayout(mixed, MG, false), tall = flatLayout(mixed, MG, true);
same("flat has no height", [...flat.pos.values()].every(p => p[1] === 0), true);
ok(flat.pos.get("a")[0] < flat.pos.get("b")[0] && flat.pos.get("b")[0] < flat.pos.get("g")[0], "an older note sits further left");
same("notes of one day line up", flat.pos.get("b")[0], flat.pos.get("d")[0]);
same("one lane for each topic with dated notes", flat.lanes.map(l => l.cluster), [0, 1]);
ok(Math.max(flat.pos.get("a")[2], flat.pos.get("c")[2], flat.pos.get("e")[2], flat.pos.get("g")[2]) < Math.min(flat.pos.get("b")[2], flat.pos.get("d")[2]), "and a topic keeps to its lane");
ok(tall.pos.get("a")[2] < tall.pos.get("g")[2] && tall.pos.get("a")[0] < tall.pos.get("b")[0], "on a tall pane time runs down and the lanes sit side by side");

// the periods that give height a scale: whole months here, never more than a dozen
const P = periodsOf(Date.parse("2026-01-10") / 864e5, Date.parse("2026-04-02") / 864e5);
same("a floor at each month's start inside the span", P.map(p => p.text), ["Feb 2026", "Mar 2026", "Apr 2026"]);
const long = periodsOf(Date.parse("2019-01-01") / 864e5, Date.parse("2026-01-01") / 864e5);
ok(long.length >= 2 && long.length <= 12, `a long span uses longer periods (${long.length})`);

// time keeps its order, and a busy stretch gets more room than its share of the calendar
const busy = causalGraph(["2020-01-01", "2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"].map((d, i) => N("t" + i, d)), []), at = timeScale(busy), D = d => Date.parse(d) / 864e5;
same("the first day is at 0 and the last at 1", [at(D("2020-01-01")), at(D("2026-01-05"))], [0, 1]);
const steps = ["2020-01-01", "2023-01-01", "2026-01-01", "2026-01-02", "2026-01-05"].map(d => at(D(d)));
ok(steps.every((v, i) => !i || v > steps[i - 1]), "later is always higher");
ok(at(D("2026-01-05")) - at(D("2026-01-01")) > 0.4, `five busy days are readable beside six quiet years (${(1 - at(D("2026-01-01"))).toFixed(2)} of the height)`);

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("Light cones mounts with the sample graph", await page.mount("cones"), null);
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "cones").actions]`), ["cones", ["graph"]]);
  const ids = await ev(`${A}.notes()`), dated = await ev(`window.__DATA.nodes.filter(n => n.born && !/^(Daily|Weekly)/.test(n.name)).length`);
  ok(ids.length >= 10 && ids.length <= dated, `the dated notes are placed (${ids.length})`);
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the notes are drawn, a colour a topic (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/dated notes · \d+ links? · \d+ days/.test(await text(".vgv-stat")), `the stat line before a pick: ${await text(".vgv-stat")}`);
  await page.shot("cones");

  const note = await page.find("note");
  ok(!!note, "a note is on screen to click");
  if (note) {
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and selects it", await ev(`${A}.selected()`), note.id);
    const c = await ev(`(() => { const c = ${A}.cones(${JSON.stringify(note.id)}); return { past: [...c.past], future: [...c.future] }; })()`);
    const stat = await text(".vgv-stat");
    ok(stat.includes(`${c.past.length} note${c.past.length === 1 ? "" : "s"} in its past`) && stat.includes(`${c.future.length} note${c.future.length === 1 ? "" : "s"} in its future`), `the stat line counts both cones: ${stat}`);
    const day = id => ev(`${A}.graph().day.get(${JSON.stringify(id)})`), mine = await day(note.id);
    ok((await Promise.all(c.past.map(day))).every(d => d < mine) && (await Promise.all(c.future.map(day))).every(d => d > mine), "everything in the past is older and everything in the future newer");
    await page.shot("cones-selected");
  }
  // the picture follows the pick: the notes travel to their places and the buttons offer the next step
  const settled = () => page.waitFor(`${A}.settled()`, 4000);
  if (note) {
    ok(await settled(), "the notes finish travelling");
    const where = await ev(`(() => { const id = ${JSON.stringify(note.id)}, c = ${A}.cones(id), p = ${A}.pos(), me = p[id], R = ${A}.edge;
      const inside = i => Math.hypot(p[i][0], p[i][2]) < R(p[i][1] - me[1]);
      const mine = new Set([...c.past, ...c.future]);
      return { axis: Math.hypot(me[0], me[2]), in: [...mine].every(inside), out: ${A}.notes().filter(i => i !== id && !mine.has(i)).every(i => !inside(i)) }; })()`);
    same("the picked note takes the axis, its cones hold what it connects to and nothing else", [where.axis < 0.01, where.in, where.out], [true, true, true]);
    // a note with the longest reach has links to light for certain (the one clicked may be linked to nothing earlier or later)
    await ev(`${V}.today().run()`); await settled();
    ok(await ev(`${A}.lit() >= ${A}.cones(${A}.selected()).future.size && ${A}.curves() >= Math.min(${A}.lit(), 140)`), "its cones' links are drawn bright");
    // a cone is drawn only on a side that holds something: an empty one would claim a past that isn't there
    const sides = () => ev(`(() => { const c = ${A}.cones(${A}.selected()); return [${A}.walls(), (c.past.size ? 1 : 0) + (c.future.size ? 1 : 0)]; })()`);
    const lone = await ev(`${A}.notes().find(i => { const c = ${A}.cones(i); return !c.past.size || !c.future.size; })`);
    ok(!!lone, "the sample has a note with an empty side");
    await ev(`${V}.update({ selected: ${JSON.stringify(lone)} })`); await settled();
    const [drawn, full] = await sides(); same("only the sides that hold notes get a cone", drawn, full);
    // standing, the whole column is on the page and above the buttons
    await ev(`${V}.update({ selected: null })`); await settled(); await page.drawn();
    const edge = await ev(`(() => { const R = 18 * 1.05, top = document.querySelector(".vgv-controls").getBoundingClientRect().top, ys = [];
      for (let k = 0; k < 24; k++) for (const y of [-14.4, 14.4]) ys.push(${V}.pageAt([Math.cos(k / 24 * 2 * Math.PI) * R, y, Math.sin(k / 24 * 2 * Math.PI) * R]).y);
      const head = document.querySelector(".vgv-head").getBoundingClientRect().bottom;
      return { head, low: Math.max(...ys), high: Math.min(...ys), top, tall: document.querySelector("canvas").getBoundingClientRect().height }; })()`);
    ok(edge.low <= edge.top + 12 && edge.high >= edge.head, `the floors sit between the key and the buttons (${Math.round(edge.high)} to ${Math.round(edge.low)}, buttons at ${Math.round(edge.top)})`);
    ok((edge.low - edge.high) / edge.tall > 0.55, `and still fill the pane (${((edge.low - edge.high) / edge.tall).toFixed(2)} of its height)`);
    await ev(`${V}.today().run()`); await settled();
    ok(await page.press(`Show every note`), "a button clears the pick");
    same("which it does", [await ev(`${A}.selected()`), await ev(`${A}.lit()`)], [null, 0]);
  }
  await ev(`${V}.today().run()`); await settled();
  const height = () => ev(`${A}.notes().every(i => Math.abs(${A}.pos()[i][1] - ${A}.heightAt(${A}.graph().day.get(i))) < 0.01)`);
  await page.shot("cones-reach");
  ok(await height(), "with a note picked every note still sits at its date's height");
  ok(await ev(`Math.abs(${A}.present() - ${A}.pos()[${A}.selected()][1]) < 0.01`), "a lit pane marks the picked note's own day");
  ok(await ev(`${A}.floors().length >= 4 && ${A}.floors().every(o => !o.material.depthWrite)`), "the glass floors are drawn and hide nothing behind them");
  const over = await ev(`(() => { const all = [...document.querySelectorAll(".vgv-labels *")].filter(n => n.offsetParent && !n.children.length).map(n => ({ text: n.textContent, r: n.getBoundingClientRect() }));
    const date = t => /^[A-Z][a-z]{2} 20\\d\\d$/.test(t), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return all.filter(d => date(d.text)).flatMap(d => all.filter(n => !date(n.text) && hit(d.r, n.r)).map(n => d.text + " over " + n.text)); })()`);
  same("no date on a floor lies over a name", over, []);
  await ev(`${V}.update({ selected: null })`); await settled();
  same("and with nothing picked there is no pane", await ev(`${A}.present()`), null);
  ok((await ev(`[...document.querySelectorAll(".vgv-labels *")].map(n => n.textContent).join("|")`)).match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 20\d\d|20\d\d/), "height carries a scale of dates");
  ok((await text(".vgv-legend")).includes("older notes it links to") && (await text(".vgv-legend")).includes("later notes that could have used it"), "the legend says what blue and amber mean");

  // flat: the timeline
  await ev(`${V}.tilt(false)`); ok(await settled(), "laying it flat moves the notes");
  const flatNow = await ev(`(() => { const p = ${A}.pos(), day = ${A}.graph().day, ids = ${A}.notes().slice().sort((a, b) => day.get(a) - day.get(b));
    return { y: ids.every(i => Math.abs(p[i][1]) < 0.01), order: ids.every((i, k) => !k || p[i][0] >= p[ids[k - 1]][0] - 0.01) }; })()`);
  same("flat, it is a timeline from left to right", [flatNow.y, flatNow.order], [true, true]);
  await page.shot("cones-flat");
  ok(await ev(`${A}.bands().length >= 1 && ${A}.floors().length === ${A}.bands().length`), "flat, every other lane lies on a band");
  const laneSpot = () => ev(`${A}.laneAt().filter(Boolean).map(a => ({ t: a[0], x: ${V}.pageAt(a).x }))`);
  const home = await laneSpot();
  ok(home.length > 0 && home.every(l => Math.abs(l.t - home[0].t) < 0.01), "lane names start together");
  const mid = await ev(`(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  for (let i = 0; i < 8; i++) await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: mid.x, y: mid.y, deltaX: 0, deltaY: -240 });
  await new Promise(r => setTimeout(r, 500)); await page.drawn();
  const near = await laneSpot(), left = await ev(`${A}.laneAt().filter(Boolean).map(a => ${V}.pageAt([${home[0].t}, 0, a[2]]).x)`);
  ok(left.every(x => x < 0), `zoomed in, the lanes' starts are off the pane (${left.map(x => Math.round(x)).join(", ")})`);
  ok(near.every(l => l.x >= 0), `and their names stay at its edge (${near.map(l => Math.round(l.x)).join(", ")})`);
  await page.shot("cones-flat-near");
  for (let i = 0; i < 8; i++) await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: mid.x, y: mid.y, deltaX: 0, deltaY: 240 });
  await new Promise(r => setTimeout(r, 500)); await page.drawn();
  const fnote = await page.find("note");
  ok(!!fnote, "a note of the timeline can be pressed");
  if (fnote) { await page.click(fnote); same("and picks it", await ev(`${A}.selected()`), fnote.id); await page.shot("cones-flat-picked"); }
  await ev(`${V}.tilt(true)`); await settled();
  ok(await ev(`${A}.notes().some(i => Math.abs(${A}.pos()[i][1]) > 3)`), "and height comes back in 3D");

  await ev(`${V}.update({ selected: null }); window.__opened = null`);
  same("the host can clear the selection", await ev(`${A}.selected()`), null);
  await ev(`${V}.update({ selected: ${JSON.stringify(ids[2])} })`);
  same("and set it", await ev(`${A}.selected()`), ids[2]);

  const today = await ev(`(() => { const t = ${V}.today(); return t && { text: t.text, label: t.label }; })()`);
  ok(today && /reaches the most: \d+ notes? in its future$/.test(today.text) && today.label === "Show it", `the today strip: ${JSON.stringify(today)}`);
  await ev(`${V}.update({ selected: null }); ${V}.today().run()`);
  const most = await ev(`(() => ${A}.notes().reduce((a, b) => (${A}.cones(a).future.size >= ${A}.cones(b).future.size ? a : b)))()`);
  same("its button shows that note", await ev(`${A}.selected()`), most);

  // a drag turns the view and opens nothing
  await ev("window.__opened = null");
  const empty = (await page.grid(20)).find(p => !p.key), before = await ev(`${V}.turn()`);
  ok(!!empty, "there is empty space to drag");
  await page.drag(empty, { x: empty.x + 180, y: empty.y + 40 });
  ok(Math.abs((await ev(`${V}.turn()`)).yaw - before.yaw) > 0.5, "a drag turned the view");
  same("and opened nothing", await ev("window.__opened"), null);

  // too few dated notes
  const few = { ...(await ev("window.__DATA")), nodes: (await ev("window.__DATA")).nodes.slice(0, 1), links: [], clusters: (await ev("window.__DATA")).clusters };
  same("one dated note mounts", await page.mount("cones", undefined, few), null);
  const said = await text(".vgv-controls");
  ok(said.includes("Before and after a note needs notes with a date and links between them."), `it says what it needs: ${said}`);
  ok(await page.press("Open the graph"), "its button is there to press");
  same("and asks the host for the graph", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
// with motion a wavefront of light leaves the picked note and each note of its cones flares as it passes
const live = await openDev();
try {
  await live.mount("cones", undefined, undefined, { motion: true });
  const sweep = () => live.ev("window.__views.api.sweep()");
  await live.ev("window.__views.today().run()"); await live.waitFor("window.__views.api.settled()", 4000);
  ok(await live.waitFor("window.__views.api.sweep().shining.length > 0", 9000), "a note flares as the light reaches it");
  const seen = await live.ev(`(() => { const a = window.__views.api, s = a.sweep(), p = a.pos(), me = p[a.selected()], c = a.cones(a.selected());
    return s.shining.map(id => ({ mine: c.past.has(id) || c.future.has(id), off: Math.abs(Math.abs(p[id][1] - me[1]) - s.front) })); })()`);
  ok(seen.every(n => n.mine && n.off < 2), `only the cones' notes, and only where the light is: ${JSON.stringify(seen.slice(0, 3))}`);
  const first = (await sweep()).front; await new Promise(r => setTimeout(r, 700));
  ok((await sweep()).front !== first, "and the light moves on");
  await live.ev("window.__views.update({ selected: null })"); await live.waitFor("window.__views.api.settled()", 4000);
  ok(await live.waitFor("window.__views.api.sweep().shining.length > 0", 9000), "with nothing picked the present climbs through time, lighting notes as they were written");
  await live.shot("cones-live");
  same("no errors with it moving", await live.errors(), []);
} catch (e) {
  ok(false, "the moving check itself failed: " + e.message);
} finally {
  await live.close();
}
// a phone: the timeline runs down the pane and every topic's lane keeps its name
const phone = await openDev({ mobile: true });
try {
  await phone.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
  await phone.mount("cones"); await phone.ev("window.__views.tilt(false)"); await phone.waitFor("window.__views.api.settled()", 4000); await phone.drawn();
  // a lane's name exactly as written on a tall pane, so a note called after its topic isn't counted
  const written = (await phone.ev("window.__DATA.clusters.map(c => c.label || c.name)")).map(n => clip(n, 12));
  const count = () => phone.ev(`(() => { const names = ${JSON.stringify(written)}, seen = [...document.querySelectorAll(".vgv-labels *")].filter(n => n.offsetParent && !n.children.length).map(n => n.textContent);
    const used = new Set(window.__views.api.notes().map(id => window.__DATA.nodes.find(n => n.id === id).cluster || 0));
    return [seen.filter(t => names.includes(t)).length, used.size]; })()`);
  const lanes = await count();
  same("every lane is named at 360 px", lanes[0], lanes[1]);
  // and still with a note picked, whose own name comes first in a clash
  await phone.ev("window.__views.today().run()"); await phone.waitFor("window.__views.api.settled()", 4000); await phone.drawn();
  const picked = await count();
  same("every lane keeps its name with a note picked", picked[0], picked[1]);
} catch (e) {
  ok(false, "the phone check itself failed: " + e.message);
} finally {
  await phone.close();
}
done();
