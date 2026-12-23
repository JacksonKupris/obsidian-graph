// Neural in the real dev page (headless Chrome): the brain and its notes are drawn, lobes are named and narrow the view to their
// topic, a real click on a note opens it, the host's selection lights the note and its neighbours, and anatomy of other data is
// refused. Where notes sit is test_science.js in the plugin.
//   node tests/test_neuralview.js [--shots dir]
import { readFileSync } from "node:fs";
import { cortex } from "../src/models/brain.js";
import { checks, openDev, skip } from "./kit.js";

const NAME = "neuralview", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("Neural mounts with the sample graph", await page.mount("neural"), null);
  const ids = await ev(`${A}.ids()`), lobes = await ev(`${A}.lobes()`), links = await ev(`${A}.links()`);
  ok(ids.length >= 20 && lobes.length >= 2 && links >= 20, `notes, lobes and links (${ids.length}, ${lobes.length}, ${links})`);
  await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 4000 && pic.colours > 4, `the brain is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(pic.burnt / (pic.w * pic.h) < 0.01, "nothing burns out to white");
  await page.shot("neural-home");
  const fit = () => ev(`(() => { const c = document.querySelector("canvas").getBoundingClientRect(), p = ${A}.skin().map(q => ${V}.pageAt(q)); const xs = p.map(q => q.x), ys = p.map(q => q.y); return [Math.min(...xs) - c.left, c.right - Math.max(...xs), Math.min(...ys) - c.top, c.bottom - Math.max(...ys)].map(Math.round); })()`);
  { const edges = await fit(); ok(edges.every(e => e >= 0), `the whole brain is on screen (room left, right, above, below: ${edges})`); }
  ok(/^(\d+ of )?\d+ notes · \d+ links · \d+ lobe topics$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  { const first = lobes[0]; await ev(`${A}.pick(${JSON.stringify(first.cluster)})`); await page.drawn();
    same("picking a lobe lights its notes only", (await ev(`${A}.lit()`)).length, first.notes);
    ok((await text(".vgv-stat")).startsWith(first.name), `and the stat line names it: ${await text(".vgv-stat")}`);
    await page.shot("neural-lobe");
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`);
    same("picking it again shows everything", await ev(`${A}.lit()`), null); }
  { let hit = null, at = null;
    for (const id of ids) { at = await page.find("note", id); if (at) { hit = id; break; } }
    ok(hit, "a note can be pointed at through the see-through brain");
    await page.click(at); await page.drawn();
    same("a click on a note opens it in the host", await ev("window.__opened"), hit);
    same("and it stays picked", await ev(`${A}.selected()`), hit); }
  // the pointer leaves first: what it rests on is lit ahead of the host's selection
  { const empty = (await page.grid()).find(p => !p.key); await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: empty.x, y: empty.y }); await page.drawn(); }
  { await ev(`${V}.update({ selected: ${JSON.stringify(ids[0])} })`); await page.drawn();
    ok((await ev(`${A}.lit()`)).includes(ids[0]), "the host's selection is lit"); await page.shot("neural-note"); }
  // pulses: the host's recorded loop, drawn where each one is on its tract at that moment
  { await page.mount("neural"); await page.drawn();
    const busy = await ev(`${A}.play(1500)`);
    ok(busy.length > 0, `pulses are under way part way through the loop (${busy.length})`);
    const later = await ev(`${A}.play(1501)`);
    ok(JSON.stringify(later) !== JSON.stringify(busy), "and they have moved a moment later");
    same("the loop comes round to the same picture", await ev(`${A}.play(1500 + ${A}.loop())`), busy);
    const first = (await ev(`${A}.lobes()`))[0];
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`);
    ok((await ev(`${A}.play(1500)`)).length < busy.length, "with a lobe picked, only its own pulses show");
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`);
    await ev(`${A}.play(0)`); await page.drawn(); const still = JSON.stringify(await page.pixels());
    await ev(`${A}.play(1500)`); await page.drawn(); ok(JSON.stringify(await page.pixels()) !== still, "the pulses are in the picture, not only in the sums");
    { let best = 0, when = 0; for (let ms = 0; ms < 3000; ms += 7) { const k = (await ev(`${A}.play(${ms})`)).length; if (k > best) { best = k; when = ms; } } await ev(`${A}.play(${when})`); await page.drawn(); await page.shot("neural-spikes"); }
    // a host that asks for motion sees them run by themselves
    await ev(`window.__rig = () => { const el = document.createElement("div"); el.style.cssText = "position:fixed;inset:0;z-index:9"; document.body.appendChild(el);
      window.__m = VaultGraphViews.mountViews(el, { view: "neural", data: window.__DATA, inputs: { brain: window.__BRAIN }, motion: true, onOpen() {}, onAction() {} }); return window.__m.view; }`);
    same("Neural mounts with motion on", await ev("window.__rig()"), "neural");
    // the loop starts wherever the clock is, so wait (up to 5 s) for pulses to show and then move, not for a fixed time
    const seen = new Set();
    for (let i = 0; i < 50 && seen.size < 3; i++) { const now = await ev("window.__m.api.live()"); if (now.length) seen.add(JSON.stringify(now)); await new Promise(r => setTimeout(r, 100)); }
    ok(seen.size >= 3, `with motion on the pulses run by themselves (${seen.size} different pictures of them)`); }
  // the cortex is a measured one: its credit is on screen, and the licence it is shared under is inside the bundle
  { const built = readFileSync(new URL("../dist/vault-graph-views.js", import.meta.url), "utf8");
    ok(built.includes("FreeSurfer Software License") && built.includes("have been obtained under license from The General Hospital Corporation"), "the brain's licence ships with the bundle");
    ok(built.includes("fsaverage5, the average of 40 real brains"), "and the view says which brain it draws");
    ok(cortex({ p: new Float32Array([-1, -1, -1, 1, 1, 1]), l: new Float32Array(2) }).mesh.index.length === 40960 * 3, "the whole surface is there"); }
  same("anatomy of other data is refused", /other data/.test(await page.mount("neural", { brain: { ids: ["no/such.md"], at: [[0, 0, 0]], captions: [], surface: [] } }) || ""), true);
  // no note showing (every topic filtered off): the empty screen, with a way on
  same("Neural mounts with no notes showing", await page.mount("neural", { brain: { ids: [], at: [], captions: [], surface: [], spikes: { ms: 1000, shots: [] } } }), null);
  same("and says so", await ev(`${A}.empty`), true);
  same("no page errors", await page.errors(), []);
} finally { await page.close(); }
done();
