// Food web: the layout on a hand-built vault (a known answer) and the level maths on a published real food web, then the real
// dev page in headless Chrome: a creature is drawn for each note at its depth, a real click opens a note and lights what rests on it, the host's selection is marked, a stale note others rest
// on is found and offered, the contract names what is missing, and with too few notes it says what it needs.
//   node tests/test_foodweb.js [--shots dir]
import { readFileSync } from "node:fs";
import { checks, openDev, skip } from "./kit.js";
import { webLayout, threadsOf, arcAt, GAP } from "../src/scenes/foodweb.js";
import { check, checkInputs } from "../src/contract.js";

const sleep = ms => new Promise(r => setTimeout(r, ms));
const NAME = "foodweb", { ok, same, done } = checks(NAME);

// c is the base, relied on by a, b, d and e, and it is old; a leans on b and c; f is isolated; p is a person
const N = (id, extra) => ({ id, name: id, cluster: 0, folder: "", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 100, age: 1, tasks: 0, isolated: false, ...extra });
const nodes = [N("a"), N("b", { inlinks: 1 }), N("c", { inlinks: 4, age: 400 }), N("d"), N("e"), N("f", { isolated: true }), N("p", { person: true })];
const data = { nodes, links: [], clusters: [{ id: 0, name: "Zero", label: "Zero", size: 5 }], wanted: [], quality: { stale_days: 180 } };
const web = { ids: ["a", "b", "c", "d", "e"], level: [3, 2, 1, 2, 2], edges: [[0, 1], [0, 2], [1, 2], [3, 2], [4, 2]], stats: { mean: 2, maxLevel: 3, incoherence: 0.2, connectance: 0.2, links: 5 } };

const L = webLayout(data, web), by = id => L.notes.find(t => t.n.id === id);
same("a sphere for every linked note, none for an isolated note or a person", L.notes.map(t => t.n.id).sort(), ["a", "b", "c", "d", "e"]);
same("a layer holds the notes of its level", L.bands, [1, 3, 1]);
same("depth is the level: what everything rests on just under the surface", [by("c").y, by("b").y, by("a").y], [0, -GAP, -2 * GAP]);
same("what rests on a note is the notes that link to it", [L.up("c").sort(), L.down("a").sort()], [["a", "b", "d", "e"], ["b", "c"]]);
same("a note counts the notes resting on it", [by("c").reliedOn, by("b").reliedOn, by("a").leansOn], [4, 1, 2]);
same("a stale note that three or more depend on is endangered", L.notes.filter(t => t.endangered).map(t => [t.n.id, t.holds]), [["c", 4]]);
{ // one rule with the banner: what depends on a note counts through other notes, and three are enough
  const chain = { ...web, ids: ["a", "b", "c", "d"], level: [4, 3, 1, 2], edges: [[0, 1], [1, 3], [3, 2]] };
  const held = webLayout(data, chain).notes.filter(t => t.endangered).map(t => [t.n.id, t.reliedOn, t.holds]);
  same("a note only one links to still holds up everything above that one", held, [["c", 1, 3]]);
  const told = webLayout(data, web, undefined, { b: 7 }).notes.filter(t => t.endangered).map(t => [t.n.id, t.holds]);
  same("the host's own list is the list when it gives one", told, [["b", 7]]);
}
same("an old note that fewer than three depend on is not endangered", webLayout({ ...data, nodes: nodes.map(n => (n.id === "b" ? { ...n, age: 400 } : n)) }, web).notes.filter(t => t.endangered).map(t => t.n.id), ["c"]);
same("a note not stale is not endangered however many rest on it", webLayout({ ...data, nodes: nodes.map(n => (n.id === "c" ? { ...n, age: 3 } : n)) }, web).notes.filter(t => t.endangered).length, 0);
same("what stands on a stale base note is marked as standing on it", L.notes.filter(t => t.onStale).map(t => t.n.id).sort(), ["a", "b", "d", "e"]);
same("and nothing is when the base is fresh", webLayout({ ...data, nodes: nodes.map(n => ({ ...n, age: 1 })) }, web).notes.filter(t => t.onStale).length, 0);
// each floor is as wide as its own notes need, and holds them all
ok(L.notes.every(t => Math.hypot(t.x, t.z) + t.r < L.wide[t.band]) && L.wide[0] < L.wide[1], `a floor is as wide as its own notes need (${L.wide.map(w => w.toFixed(1))})`);
{
  const pairs = t => t.links.map(([a, b]) => a.n.id + b.n.id).sort();
  same("the threads are what rests on the stale note", [threadsOf(L).stale, pairs(threadsOf(L))], [true, ["ca", "cb", "cd", "ce"]]);
  const fresh = threadsOf(webLayout({ ...data, nodes: nodes.map(n => ({ ...n, age: 1 })) }, web));
  same("with nothing stale, what rests on the most relied-on notes", [fresh.stale, pairs(fresh)], [false, ["ba", "ca", "cb", "cd", "ce"]]);
  const c = by("c"), b = by("b"), end = u => arcAt(c, b, u).map(v => +v.toFixed(6));
  same("a link's arc runs from the note rested on to the note resting on it", [end(0), end(1)], [[c.x, c.y, c.z], [b.x, b.y, b.z]].map(p => p.map(v => +v.toFixed(6))));
}
// a big vault: the layers are wide, so they stand further apart, or the stack is a flat disc however it is turned
{
  const ids = Array.from({ length: 600 }, (_, i) => "n" + i), level = ids.map((_, i) => 1 + (i % 4));
  const big = webLayout({ ...data, nodes: ids.map(id => ({ ...nodes[0], id })) }, { ...web, ids, level, edges: [] }), tall = -Math.min(...big.notes.map(t => t.y));
  ok(tall >= big.radius, `600 notes in 4 levels reach ${tall.toFixed(1)} deep on a radius of ${big.radius.toFixed(1)}`);
}

// A published real web, so the depths can be held against biology: in Tuesday Lake the algae are what everything else lives
// on and the fish eat the rest. A species is a note, "eats" is a link.
{
  const lake = JSON.parse(readFileSync(new URL("../fixtures/tuesday-lake.json", import.meta.url), "utf8"));
  const core = f => readFileSync(new URL("../../src/core/" + f, import.meta.url), "utf8");
  const science = new Function(core("shared.js") + "\n" + core("science.js") + "\nreturn VGScience;")();
  const adj = lake.names.map(() => []), met = new Set(lake.links.flat());
  for (const [a, b] of lake.links) adj[a].push(b);
  const W = science.webForViews({ ids: lake.names, adj, edges: lake.links });
  const T = webLayout({ ...data, nodes: lake.names.map((id, i) => N(id, { isolated: !met.has(i) })) }, W).notes;
  const kind = t => lake.kind[lake.names.indexOf(t.n.id)], of = k => T.filter(t => kind(t) === k);
  same("the lake as published: 56 species and 269 links", [lake.names.length, lake.links.length], [56, 269]);
  same("its top layer is the algae and nothing else", [of("producer").length > 20 && of("producer").every(t => t.band === 0), T.filter(t => t.band === 0).every(t => kind(t) === "producer")], [true, true]);
  ok(Math.max(...of("vert.ecto").map(t => t.y)) < Math.min(...of("invertebrate").map(t => t.y)) && of("vert.ecto").length === 3, "the three fish live deeper than every invertebrate");
}

same("the contract accepts the web", checkInputs("foodweb", data, { web }), []);
ok(checkInputs("foodweb", data, {}).some(p => p.includes("inputs.web should be object")), "the contract says when the web is missing");
ok(checkInputs("foodweb", data, { web: { ...web, level: [1] } }).some(p => p.includes("ids and 1 levels")), "and when the levels are for other notes");
ok(checkInputs("foodweb", data, { web: { ...web, edges: [[0, 9]] } }).some(p => p.includes("don't name two of its ids")), "and when a link names a note that isn't there");
same("the same data stays valid", check(data), []);

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("the Food web mounts with the sample web", await page.mount("foodweb"), null);
  await page.drawn();
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "foodweb").actions]`), ["foodweb", ["graph"]]);
  const count = await ev(`${A}.notes()`);
  ok(count >= 10, `creatures are built (${count})`);
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the web is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/^mean level [0-9.]+ · deepest [0-9.]+ · incoherence [0-9.]+ · \d+ endangered notes?$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  ok((await text(".vgv-legend")).includes("red ring = not edited in"), "the legend explains the red rings");
  await page.shot("foodweb");
  const drawn = await ev(`${A}.drawn()`), bands = await ev(`${A}.layout().bands`);
  const ends = await ev(`${A}.layout().notes.filter(t => t.band > 0 && !t.reliedOn).length`);
  same("near the surface is plankton, what nothing rests on is an anglerfish, the rest jellyfish", [drawn.plankton + drawn.husks, drawn.anglers, drawn.jellies], [bands[0], ends, count - bands[0] - ends]);
  ok(ends > 0 && drawn.jellies > 0, `the sample has both (${ends} anglerfish, ${drawn.jellies} jellyfish)`);
  // the water: a surface over every note, a floor under every note, and food sinking between them
  const sea = await ev(`(() => { const s = ${A}.sea(), ys = ${A}.layout().notes.map(t => t.y); return { over: s.surface > Math.max(...ys), under: s.floor < Math.min(...ys), flakes: s.flakes, shafts: s.shafts }; })()`);
  ok(sea.over && sea.under && sea.flakes > 100 && sea.shafts > 0, `the notes are in the water between a lit surface and the floor (${JSON.stringify(sea)})`);
  const snow = () => ev(`${A}.snow()`), high = await snow(); await ev(`${A}.step(0.5)`); const low = await snow();
  ok(high.filter((y, i) => low[i] < y - 1e-4).length > high.length * 0.9, "the marine snow sinks");
  // laid flat, height is gone: the moving dots are what says which way a link runs
  same("the view lays flat", await ev(`${V}.tilt(false)`), false);
  await page.drawn(); await sleep(700);
  const flatDots = async () => ev(`${A}.dots().map(d => ${V}.pageAt(d.at))`);
  const was = await flatDots(); await ev(`${A}.step(0.4)`); const now = await flatDots();
  ok(was.length > 0 && was.filter((p, i) => p && now[i] && Math.hypot(p.x - now[i].x, p.y - now[i].y) > 2).length > was.length / 2, "laid flat, the dots still travel along the links on screen");
  await ev(`${V}.tilt(true)`); await page.drawn();
  ok(drawn.threads > 0 && drawn.links === 0, `before a pick, threads show what rests on the most relied-on notes (${JSON.stringify(drawn)})`);
  same("each depth below the surface layer is its own level's width, and nearly clear", await ev(`${A}.floors().every((f, b) => !f || (f.radius === ${A}.layout().wide[b] && f.opacity <= 0.1))`), true);
  // seen from above, every depth's ring and floor lies between the eye and the deep
  await ev(`${V}.tilt(1.3)`); await page.drawn(); await sleep(400);
  const under = await ev(`(() => { for (const t of ${A}.layout().notes.filter(t => t.band > 0)) { const p = ${V}.pageAt([t.x, t.y, t.z]); const k = p && ${V}.keyAt(p.x, p.y); if (k && k.id === t.n.id) return { id: t.n.id, x: p.x, y: p.y }; } return null; })()`);
  ok(!!under, "a note in the deep can be picked from above, through the water");
  if (under) { await page.click(under); same("and a press there opens it", await ev("window.__opened"), under.id); }
  await ev(`${V}.update({ selected: null }); ${V}.reset && ${V}.reset()`);
  same("the web mounts again", await page.mount("foodweb"), null); await page.drawn();

  const note = await page.find("note");
  ok(!!note, "a creature is on screen to click");
  if (note) {
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and selects it", await ev(`${A}.selected()`), note.id);
    ok(/ · rests on \d+ notes? · \d+ notes? rest on it/.test(await text(".vgv-stat")), `the stat line describes the note: ${await text(".vgv-stat")}`);
    ok((await ev(`${A}.layout().up(${V}.api.selected()).length + ${A}.layout().down(${V}.api.selected()).length`)) > 0, "the note has links to light");
    const now = await ev(`${A}.drawn()`);
    ok(now.links > 0 && now.threads === 0, `its links are drawn in place of the threads (${now.links})`);
    await page.shot("foodweb-selected");
  }
  await ev(`${V}.update({ selected: null }); window.__opened = null`);
  same("the host can clear the selection", await ev(`${A}.selected()`), null);

  // with motion the dots travel from the note rested on to the note resting on it, the way food goes
  const climb = await ev(`(async () => {
    const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:500px;height:400px"; document.body.appendChild(el);
    const m = VaultGraphViews.mountViews(el, { view: "foodweb", data: window.__DATA, inputs: { web: window.__WEB }, motion: true, onOpen() {}, onAction() {} });
    const y = new Map(m.api.layout().notes.map(t => [t.n.id, t.y])), look = () => m.api.dots().map(d => { const a = y.get(d.low), b = y.get(d.high); return Math.abs(b - a) > 1 ? (d.at[1] - a) / (b - a) : null; });
    let up = 0, down = 0, last = look();
    for (let k = 0; k < 8; k++) { await new Promise(r => setTimeout(r, 120)); const now = look(); now.forEach((u, i) => { if (u == null) return; if (u > last[i] + 1e-6) up++; else if (u < last[i] - 1e-6) down++; }); last = now; }
    m.dispose(); el.remove(); return { up, down };
  })()`);
  ok(climb.up > 20 && climb.up > climb.down * 2, `the dots travel from the note rested on to the note resting on it (${climb.up} steps up, ${climb.down} back to the start)`);

  // the sample vault has no stale note that four rest on, so age the most relied-on one
  const sample = await ev("window.__DATA"), all = { ...sample, nodes: sample.nodes.map(n => ({ ...n, age: 1 })) };   // every note fresh
  same("a vault with nothing stale mounts", await page.mount("foodweb", undefined, all), null);
  same("no today strip when nothing endangered", await ev(`${V}.today()`), null);
  same("an old, relied-on note mounts", await page.mount("foodweb", undefined, { ...all, nodes: all.nodes.map(n => (n.id === "03-Resources/Infrastructure/VPN Setup.md" ? { ...n, age: 400 } : n)) }), null);
  ok((await text(".vgv-legend")).includes("dimmed = links to a surface note"), "the key says what a dimmed note is");
  same("a stale note others rest on is an empty husk, and the threads are what rests on it", await ev(`(d => [d.husks, d.stale, d.threads > 0])(${A}.drawn())`), [1, true, true]);
  await page.drawn(); await page.shot("foodweb-stale");
  const today = await ev(`(() => { const t = ${V}.today(); return t && { text: t.text, label: t.label }; })()`);
  ok(!!today && /is stale and \d+ notes? depends? on it$/.test(today.text) && today.label === "Open note", `the today strip offers the stale note others rest on: ${JSON.stringify(today)}`);
  await ev(`${V}.today().run()`);
  same("which opens it", [await ev(`${A}.layout().notes.find(t => t.n.id === window.__opened).endangered`)], [true]);

  same("the host's list mounts", await page.mount("foodweb", { web: await ev("window.__WEB"), keystones: { "03-Resources/Infrastructure/VPN Setup.md": 9 } }, all), null);
  ok((await text(".vgv-stat")).endsWith("1 endangered note"), `the view counts the notes the host named: ${await text(".vgv-stat")}`);
  same("a missing web is named", (await page.mount("foodweb", {})) || "", "vault-graph-views: inputs.web should be object, is undefined");
  same("two notes mount", await page.mount("foodweb", undefined, { ...all, nodes: all.nodes.slice(0, 2), links: [] }), null);
  ok((await text(".vgv-controls")).includes("The Food web needs notes that link to one another."), "with too few notes it says what it needs");
  ok(await page.press("Open the graph"), "and offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
