// Load paths in the real dev page (headless Chrome): the truss is drawn, a real click on a note opens it and marks its bars,
// a click on a bar names the force it carries and opens nothing, the host's selection is marked, the today strip shows the
// busiest bar, a drag turns the view, and with too few joined notes it says what it needs. The maths is test_truss.js.
//   node tests/test_loadpaths.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";

const NAME = "loadpaths", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("Load paths mounts with the sample graph", await page.mount("loadpaths"), null);
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "loadpaths").actions]`), ["loadpaths", ["graph"]]);
  const T = await ev(`(() => { const t = ${A}.truss(); return { n: t.ids.length, bars: t.bars.length, ground: t.ground.length }; })()`);
  ok(T.n >= 10 && T.bars >= T.n - 1 && T.ground >= 3, `the notes are joints, the links bars, some notes ground (${JSON.stringify(T)})`);
  ok((await ev(`${A}.solved().residual`)) < 1e-4, "the page's own solve balances the load");
  const pic = await page.pixels();
  ok(pic.lit > 1500 && pic.colours > 3, `the truss is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/^\d+ notes · \d+ links · \d+ holds? the rest up$/.test(await text(".vgv-stat")), `the stat line before a pick: ${await text(".vgv-stat")}`);
  await page.shot("loadpaths");

  // the lamps must not wash out what the colours say: on screen, each kind of bar leans to its own colour. A bar can be
  // clicked a little beside it, where the river shows, so this reads the quarter of the points that lean most
  const over = (await page.grid(5)).filter(p => p.key && p.key.kind === "bar"), lean = await ev(`(async () => {
    const at = ${JSON.stringify(over.map(p => [p.x, p.y, +p.key.id]))}, force = ${A}.solved().force, cv = document.querySelector("#host canvas"), r = cv.getBoundingClientRect();
    const img = new Image(); img.src = ${V}.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const out = { pushed: [], pulled: [] };
    for (const [px, py, b] of at) { const d = x.getImageData(Math.round((px - r.left) / r.width * img.width), Math.round((py - r.top) / r.height * img.height), 1, 1).data; out[force[b] < 0 ? "pushed" : "pulled"].push(d[0] - d[2]); }
    const share = (a, f) => a.sort((p, q) => p - q)[Math.floor(a.length * f)]; return { n: [out.pushed.length, out.pulled.length], pushed: share(out.pushed, 0.75), pulled: share(out.pulled, 0.25) }; })()`);
  ok(lean.n[0] > 10 && lean.n[1] > 10 && lean.pushed > 60 && lean.pulled < -60, `pushed bars look red and pulled ones blue under the lamps (red minus blue): ${JSON.stringify(lean)}`);
  // it glows where it strains: the brightness of each bar's halo, read off what is drawn, follows the load it carries
  const glow = await ev(`(() => { const a = ${A}, c = a.read().carry; return { g: c.map((_, b) => a.halo(b)), c, busiest: a.read().busiest }; })()`);
  const order = glow.c.map((_, b) => b).sort((p, q) => glow.c[p] - glow.c[q]), light = order[0];
  ok(order.every((b, k) => !k || glow.g[b] >= glow.g[order[k - 1]] - 1e-3), "a bar that carries more never glows less");
  ok(glow.g[glow.busiest] > 3 * glow.g[light], `the busiest link glows far brighter than the lightest: ${glow.g[glow.busiest]} vs ${glow.g[light]}`);
  const water = await ev(`${A}.water()`), pairs = await ev(`${A}.reflection()`);
  ok(pairs.length > 20 && pairs.every(([y, under]) => Math.abs((y - water) - (water - under)) < 1e-3 && y > water), "the glow is mirrored in the water");
  // and the mirrored glow shows through the water, on screen: taking it away changes the picture
  const seen = await ev(`(async () => { const grab = async () => { const img = new Image(); img.src = ${V}.snapshot(); await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const a = await grab(); ${A}.mirror(false); const b = await grab(); ${A}.mirror(true); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return n; })()`);
  ok(seen > 2000, `the reflection can be seen: ${seen} pixels of it`);
  const held = await ev(`(() => { const a = ${A}, t = a.truss(), tasks = new Map(window.__DATA.nodes.map(n => [n.id, n.tasks || 0])); return { hung: a.hung().map(w => t.ids[w.i]).sort(), want: t.ids.filter(id => tasks.get(id) > 0).sort(), still: JSON.stringify(a.drawn()) === JSON.stringify(a.rest().pos) }; })()`);
  ok(held.want.length > 0, "the sample has notes with open tasks"); same("a weight hangs from each of them and from no other", held.hung, held.want);
  ok(held.still, "without motion the frame is drawn at rest");

  const note = await page.find("note");
  ok(!!note, "a note is on screen to click");
  if (note) {
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and selects it", await ev(`${A}.selected()`), note.id);
    ok(/ · (holds the rest up|droops .+) · \d+ links?$/.test(await text(".vgv-stat")), `the stat line says how it is held: ${await text(".vgv-stat")}`);
    await page.shot("loadpaths-selected");
  }
  await ev(`${V}.update({ selected: null }); window.__opened = null`);
  const load = await page.find("weight");
  ok(!!load, "a weight is on screen to click");
  if (load) { await page.click(load); same("a click on a weight opens the note it hangs from", await ev("window.__opened"), load.id); }
  await ev("window.__opened = null");
  const bar = await page.find("bar");
  ok(!!bar, "a bar is on screen to click");
  if (bar) {
    await page.click(bar);
    same("a click on a bar opens no note", await ev("window.__opened"), null);
    same("and picks that bar", await ev(`${A}.bar()`), +bar.id);
    ok(/ · (pulled tight|pressed down), carries (more than \d+% of links|the most of any link)$/.test(await text(".vgv-stat")), `the stat line says how the link is loaded: ${await text(".vgv-stat")}`);
  }
  await ev(`${V}.update({ selected: null })`);
  same("the host can clear the selection", [await ev(`${A}.selected()`), await ev(`${A}.bar()`)], [null, null]);
  const ids = await ev(`${A}.notes()`);
  await ev(`${V}.update({ selected: ${JSON.stringify(ids[3])} })`);
  same("and set it", await ev(`${A}.selected()`), ids[3]);

  const today = await ev(`(() => { const t = ${V}.today(); return t && { text: t.text, label: t.label }; })()`);
  ok(today && / is the link that carries the most$/.test(today.text) && today.label === "Show it", `the today strip: ${JSON.stringify(today)}`);
  await ev(`${V}.update({ selected: null }); ${V}.today().run()`);
  same("its button shows the busiest bar", await ev(`${A}.bar()`), await ev(`${A}.read().busiest`));

  await ev("window.__opened = null");
  const empty = (await page.grid(20)).find(p => !p.key), before = await ev(`${V}.turn()`);
  ok(!!empty, "there is empty space to drag");
  await page.drag(empty, { x: empty.x + 180, y: empty.y + 40 });
  ok(Math.abs((await ev(`${V}.turn()`)).yaw - before.yaw) > 0.5, "a drag turned the view");
  same("and opened nothing", await ev("window.__opened"), null);

  const all = await ev("window.__DATA");
  // with motion the bar closest to buckling breathes, and the rest hold steady
  await page.mount("loadpaths", undefined, all, { motion: true });
  await page.waitFor(`JSON.stringify(${A}.drawn()) === JSON.stringify(${A}.rest().pos)`, 8000);
  const beat = await ev(`(async () => { const a = ${A}, w = a.read().weakest, other = a.read().carry.map((_, b) => b).find(b => b !== w), seen = [[], []];
    for (let k = 0; k < 14; k++) { seen[0].push(a.halo(w)); seen[1].push(a.halo(other)); await new Promise(r => setTimeout(r, 110)); }
    return seen.map(s => Math.max(...s) - Math.min(...s)); })()`);
  ok(beat[0] > 0.15 && beat[1] < 1e-3, `only the weakest link pulses: ${JSON.stringify(beat)}`);
  await page.shot("loadpaths-live");

  same("two notes mount", await page.mount("loadpaths", undefined, { ...all, nodes: all.nodes.slice(0, 2), links: [] }), null);
  ok((await text(".vgv-controls")).includes("Load paths needs a set of notes joined by written links."), `it says what it needs: ${await text(".vgv-controls")}`);
  ok(await page.press("Open the graph"), "its button is there to press");
  same("and asks the host for the graph", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
