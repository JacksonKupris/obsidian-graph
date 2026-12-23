// Station: the layout on a hand-built vault (a known answer), then the real dev page in headless Chrome: the model is drawn, a
// real click on a module opens its note, the arrows change the topic, the host's selection picks the topic, and an empty vault
// says what it needs.
//   node tests/test_station.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { stationLayout, strutPath, RING, GAP, PER_RING } from "../src/scenes/station.js";

const sleep = ms => new Promise(r => setTimeout(r, ms));
const NAME = "station", { ok, same, done } = checks(NAME);

// Topic 0: the map M links a, b and e (e is stale); c links only with a; d links only with q, a note of topic 1. Topic 1 has no map.
const N = (id, extra) => ({ id, name: id, cluster: 0, folder: "", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 100, age: 60, tasks: 0, isolated: false, ...extra });
const link = (source, target, kind = "link") => ({ source, target, w: 1, kind });
const nodes = [N("M", { moc: true }), N("a", { inlinks: 3 }), N("b", { inlinks: 2, age: 1 }), N("c"), N("d"), N("e", { inlinks: 1, age: 400 }), N("q", { cluster: 1, inlinks: 2 }), N("r", { cluster: 1 }), N("p", { person: true })];
const data = { nodes, links: [link("M", "a", "moc"), link("M", "b", "moc"), link("e", "M"), link("c", "a"), link("d", "q"), link("r", "q"), link("p", "d", "person")],
  clusters: [{ id: 0, name: "Zero", label: "Zero", size: 6 }, { id: 1, name: "One", label: "One", size: 2 }], wanted: [], quality: { stale_days: 180 } };

const L = stationLayout(data, 0), ids = list => list.map(m => m.id);
same("the hub is the topic's map", L.core, { id: "M", name: "M", map: true });
same("a note the map links with is docked, the most relied-on first", ids(L.docked), ["a", "b", "e"]);
same("a note that links only with other notes of the topic rides the second ring, tied to the docked one", L.second.map(m => [m.id, m.anchor]), [["c", "a"]]);
same("a note that links with nothing in its topic is adrift", ids(L.adrift), ["d"]);
same("the counts are of every note, shown or not", L.counts, { docked: 3, second: 1, adrift: 1 });
same("a module's state: edited lately, steady, stale", L.docked.map(m => m.state), ["steady", "active", "stale"]);
ok(L.docked.every(m => Math.abs(Math.hypot(m.at[0], m.at[1]) - RING) < 1e-6 && m.at[2] === GAP) && L.second.every(m => m.at[2] === -GAP), "docked modules stand on the front ring, the rest on the second");
ok(L.adrift.every(m => Math.hypot(m.at[0], m.at[1]) > RING + 4), "a rock is outside the rings");
const one = stationLayout(data, 1);
same("a topic with no map: its most relied-on note is the hub", [one.core, ids(one.docked)], [{ id: "q", name: "q", map: false }, ["r"]]);
same("a topic that isn't there: the biggest topic is shown", stationLayout(data, 7).cluster, 0);
same("no notes: no station", stationLayout({ ...data, nodes: [], links: [] }).core, null);
const crowd = Array.from({ length: 60 }, (_, i) => N("n" + i)), full = stationLayout({ ...data, nodes: [N("M", { moc: true }), ...crowd], links: crowd.map(n => link("M", n.id, "moc")) }, 0);
same("a ring shows at most its limit and counts the rest", [full.docked.length, full.counts.docked], [PER_RING, 60]);

// Nothing passes through anything else, from one note to two full rings.
const busy = n => { const front = Array.from({ length: n }, (_, i) => N("n" + i, { inlinks: 900 - i, outlinks: 40, bc: 0.5, mentions: 40 })), back = Array.from({ length: n }, (_, i) => N("s" + i, { inlinks: i })), loose = Array.from({ length: n }, (_, i) => N("z" + i));
  return stationLayout({ ...data, nodes: [N("M", { moc: true }), ...front, ...back, ...loose], links: [...front.map(m => link("M", m.id, "moc")), ...back.flatMap((m, i) => [link(m.id, "n" + i), link(m.id, "n0"), link(m.id, "n" + ((i * 7) % n))])] }, 0); };
for (const n of [1, 2, 3, 7, 24, 47, 48, 60]) {
  const b = busy(n), clash = ring => ring.filter((m, i) => ring.some((o, k) => k > i && Math.hypot(m.at[0] - o.at[0], m.at[1] - o.at[1]) < (m.wide + o.wide) / 2 + 0.02)).length;
  same(`${n} notes a ring: no module stands in another`, [clash(b.docked), clash(b.second)], [0, 0]);
  const reach = RING + Math.max(...[...b.docked, ...b.second].map(m => m.long));
  ok(b.adrift.every(m => Math.hypot(m.at[0], m.at[1]) - 0.8 * m.size > reach + 0.2), `${n}: no rock touches a module as the rings turn`);
  const by = new Map(b.docked.map(m => [m.id, m])), low = Math.min(...b.second.flatMap(m => strutPath(m, by.get(m.anchor)).map(p => Math.hypot(p[0], p[1]))));
  ok(low > 3.5, `${n}: a strut goes round the hub, not through it (${low.toFixed(1)})`);
  const held = new Map(); for (const m of b.second) held.set(m.anchor, (held.get(m.anchor) || 0) + 1);
  ok(Math.max(...held.values()) <= 3, `${n}: the struts are shared out, not all on the most relied-on module (${Math.max(...held.values())})`);
}
{ const path = strutPath(L.second[0], L.docked[0]), gap = (p, m) => Math.hypot(Math.hypot(p[0], p[1]) - RING, p[2] - m.at[2]);
  ok(gap(path[0], L.second[0]) < 0.5 && gap(path[path.length - 1], L.docked[0]) < 0.5, "a strut starts and ends at the ring under its two modules"); }

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("the Station mounts", await page.mount("station"), null);
  await page.drawn();
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "station").actions]`), ["station", ["graph"]]);
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the station is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/ · \d+ docked · \d+ on the second ring · \d+ adrift$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  ok((await text(".vgv-legend")).includes("beam = a link"), "the legend explains the spokes");
  await page.shot("station");
  const [lit, plain, dark] = await ev(`${A}.windows()`), warm = c => parseInt(c.slice(1, 3), 16) > parseInt(c.slice(5, 7), 16);
  same("only a note edited lately has warm windows", [warm(lit), warm(plain), warm(dark)], [true, false, false]);
  const way = id => ev(`(() => { const l = ${A}.layout(), m = [...l.docked, ...l.second].find(m => m.id === ${JSON.stringify(id)}), s = ${A}.shuttle(); return Math.hypot(s[0] - m.now[0], s[1] - m.now[1], s[2] - m.now[2]); })()`);
  const goal = await ev(`${A}.layout().docked[0].id`);
  ok(await way(goal) > 8, "the shuttle waits away from the modules");
  await ev(`${V}.update({ selected: ${JSON.stringify(goal)} })`);
  ok(await way(goal) < 3, `picking a note brings the shuttle to it, at once with motion off (${(await way(goal)).toFixed(1)})`);
  const lay = await ev(`(() => { const l = ${A}.layout(); return { cluster: l.cluster, core: l.core.id, parts: [...l.docked, ...l.second, ...l.adrift].map(m => m.id), topics: l.topics.map(t => t.cluster) }; })()`);
  ok(lay.parts.length > 0, `the topic has notes round its hub (${lay.parts.length})`);
  let note = null;
  for (const id of lay.parts) { note = await page.find("note", id); if (note) break; }
  ok(!!note, "a module is on screen to click");
  if (note) { await page.click(note); same("a click opens the note", await ev("window.__opened"), note.id); }
  ok(lay.topics.length > 1, "the sample vault has more than one topic");
  ok(await page.press("The next topic"), "the next topic is offered");
  same("and shows it", await ev(`${A}.layout().cluster`), lay.topics[1]);
  await page.shot("station-next");
  ok(await page.press("The topic before"), "and the one before");
  same("which returns", await ev(`${A}.layout().cluster`), lay.topics[0]);
  const other = await ev(`window.__DATA.nodes.find(n => n.cluster === ${lay.topics[1]} && !n.moc && !n.person && !n.ghost).id`);
  await ev(`${V}.update({ selected: ${JSON.stringify(other)} })`);
  same("the host's selection shows that note's topic", await ev(`${A}.layout().cluster`), lay.topics[1]);
  const d = await ev("window.__DATA");
  same("a vault with no notes of its own mounts", await page.mount("station", undefined, { ...d, nodes: d.nodes.filter(n => n.person), links: [] }), null);
  ok((await text(".vgv-controls")).includes("The Station needs notes in a topic."), "with no notes it says what it needs");
  ok(await page.press("Open the graph"), "and offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  // a full ring fits across the pane, on a phone too, wherever the turning has carried the modules
  const crowd = `(() => { const d = window.__DATA, base = d.nodes.find(n => !n.moc && !n.person && !n.ghost), N = (id, x) => ({ ...base, id, name: id, cluster: 0, isolated: false, ...x }), nodes = [N("Hub", { moc: true })], links = [];
    for (let i = 0; i < 48; i++) { nodes.push(N("d" + i, { inlinks: 48 - i }), N("s" + i, { inlinks: 20 })); links.push({ source: "Hub", target: "d" + i, w: 1, kind: "link" }, { source: "s" + i, target: "d" + i, w: 1, kind: "link" }); }
    return { ...d, nodes, links, clusters: [{ ...d.clusters[0], id: 0, size: nodes.length }] }; })()`;
  const outside = at => at.ev(`(() => { const b = document.querySelector("canvas").getBoundingClientRect(), l = ${A}.layout(); return [...l.docked, ...l.second].filter(m => { const p = ${V}.pageAt(m.end); return !p || p.x < b.left || p.x > b.right || p.y < b.top || p.y > b.bottom; }).length; })()`);
  const small = await openDev({ mobile: true });
  for (const [where, at] of [["a desktop pane", page], ["a phone", small]]) {
    await at.mount(NAME, undefined, await at.ev(crowd)); await at.drawn();
    same(`every module of two full rings is inside ${where}`, [(await at.ev(`${A}.layout().docked.length`)), await outside(at)], [48, 0]);
  }
  await small.close();
  await page.mount(NAME); await page.drawn();

  same("behind the hub: four wings of two blankets, and a radiator of seven panels to each pair of wings", await ev(`${A}.power()`), { blankets: 8, panels: 14 });

  // with motion: the rings turn, what is pressed is where it is seen, and the rings wait while a note is pointed at
  await ev(`(() => { const el = document.createElement("div"); el.id = "moving"; el.style.cssText = "position:fixed;inset:0;z-index:9"; document.body.append(el);
    window.__opened = null; window.__m = VaultGraphViews.mountViews(el, { view: "station", data: window.__DATA, inputs: {}, motion: true, onOpen: id => { window.__opened = id; }, onAction() {} }); })()`);
  const M = "window.__m", turned = () => ev(`${M}.api.turn()`);
  await sleep(1500); const from = await turned(); await sleep(1500); const to = await turned();
  ok(to > from, `the rings turn (${from.toFixed(3)} to ${to.toFixed(3)})`);
  const hit = await ev(`(() => { const r = document.querySelector("#moving canvas").getBoundingClientRect(); for (const m of ${M}.api.layout().docked) { const p = ${M}.pageAt(m.now); if (!p) continue; const k = ${M}.keyAt(p.x, p.y); if (k && k.id === m.id && document.elementFromPoint(p.x, p.y).tagName === "CANVAS") return { id: m.id, x: p.x, y: p.y }; } return null; })()`);
  ok(!!hit, "a module on the turning ring is found where it is drawn");
  const off = await ev(`(() => { const t = ${M}.api.turn(), c = Math.cos(t), s = Math.sin(t); return Math.max(...${M}.api.layout().docked.map(m => Math.hypot(m.now[0] - (m.mid[0] * c - m.mid[1] * s), m.now[1] - (m.mid[0] * s + m.mid[1] * c)))); })()`);
  ok(off < 1e-6, `every module is pressed and named where the ring has carried it (${off.toFixed(3)} out)`);
  if (hit) {
    await page.hover(hit); await sleep(300); const a = await turned(); await sleep(700);
    ok(Math.abs(await turned() - a) < 1e-9, "the rings wait while a note is pointed at");
    await page.click(hit); same("and a press opens it", await ev("window.__opened"), hit.id);
  }
  await ev(`${M}.dispose ? ${M}.dispose() : ${M}.destroy()`);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
