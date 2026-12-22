// Subway: the layout on a hand-built map (a known answer), then the real dev page in headless Chrome: lines stand on levels of
// their own, a real click opens a note, a line's name shows it alone, the contract names what is missing, and with no lines
// it says what it needs.
//   node tests/test_subway.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { subwayLayout, legs, squeeze, tubeOf, RADIUS, R_MIN, R_MAX, CONNECTS, GAP_MIN, GAP_MAX } from "../src/scenes/subway.js";
import { rounded, along, tunnel } from "../src/models/tunnel.js";
import { check, checkInputs } from "../src/contract.js";

const NAME = "subway", { ok, same, done } = checks(NAME);
const N = (id, extra) => ({ id, name: id, cluster: 0, folder: "", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 100, age: 1, tasks: 0, isolated: false, ...extra });
const data = { nodes: [N("a"), N("b", { recent: 5 }), N("c"), N("d"), N("e", { bridge: true })], links: [], clusters: [{ id: 0, name: "Zero", label: "Zero", size: 3 }], wanted: [] };
const map = { lines: [{ c: 0, name: "Zero", stops: ["a", "b", "c"] }, { c: 1, name: "One", stops: ["c", "d", "e"] }, { c: 2, name: "Lone", stops: ["a", "gone"] }],
  stations: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 100, y: 40 }, { id: "c", x: 200, y: 40 }, { id: "d", x: 200, y: 200 }, { id: "e", x: 300, y: 300 }] };

const L = subwayLayout(data, map), st = id => L.stations.find(s => s.id === id);
same("a line with fewer than two known stops is left out", L.lines.map(l => l.name), ["Zero", "One"]);
ok(L.lines[0].y > L.lines[1].y && L.lines[1].y === 0, `each line has its own level, the largest topic on top (${L.lines.map(l => l.y)})`);
same("a note on two lines stands on both", [st("c").lines, st("c").ys], [[0, 1], [L.lines[0].y, 0]]);
same("a note two lines share, or a bridge note, connects topics", L.stations.filter(s => s.connects).map(s => s.id).sort(), ["c", "e"]);
// tunnels on two levels never touch, from the closest levels to the furthest apart
ok(Array.from({ length: 58 }, (_, i) => GAP_MIN + i * 0.1).filter(g => g <= GAP_MAX).every(g => tubeOf(g) * 2 < g), "a tunnel is thinner than the way to the next level");
{ const g = tunnel(L.lines[0].path, { r: tubeOf(L.gap), y: L.lines[0].y, shell: "#fff", lining: "#000", rim: "#fff", bed: "#222", rail: "#ccc" }); g.computeBoundingBox();
  ok(g.boundingBox.min.y > L.lines[1].y + tubeOf(L.gap) && [...g.attributes.position.array].every(Number.isFinite), "the upper tunnel is drawn above the top of the lower one"); }
{ const near = squeeze([0, 1, 2, 3, 100]), v = [0, 1, 2, 3, 100].map(near);
  ok(v.every((x, i) => !i || x > v[i - 1]) && v[4] - v[3] < 20, `a far-off place comes nearer and the order stays (${v})`); }
{ const bend = rounded([[0, 0], [10, 0], [10, 10]], () => 2);
  ok(!bend.some(p => p[0] === 10 && p[1] === 0) && bend[0].join() === "0,0" && bend[bend.length - 1].join() === "10,10", "a corner is rounded, the ends stay");
  same("a track that turns back keeps its corner", rounded([[0, 0], [10, 0], [0, 0]]), [[0, 0], [10, 0], [0, 0]]);
  same("half way along a straight track", along([[0, 0], [10, 0]]).at(5).at, [5, 0]); }
ok(st("b").r > st("a").r, "a note named in recent dailies is bigger");
ok(Math.max(...L.stations.map(s => Math.hypot(s.x, s.z))) <= RADIUS + 1e-6, "the map fits the radius");
ok(L.lines.every(l => l.track.every(p => p[1] === l.y)), "a line's track stays on its level");
// a real map: 16 lines, busy notes packed close together beside one far-off pair
{
  const ids = Array.from({ length: 48 }, (_, i) => "n" + i), busy = { nodes: ids.map(id => N(id, { recent: 30 })), links: [], clusters: [], wanted: [] };
  const at = ids.map((id, i) => ({ id, x: i < 46 ? (i % 8) * 3 : 300 + (i - 46) * 40, y: i < 46 ? Math.floor(i / 8) * 12 : 300 }));
  const real = subwayLayout(busy, { lines: Array.from({ length: 16 }, (_, c) => ({ c, name: "L" + c, stops: ids.slice(c * 3, c * 3 + 3) })), stations: at });
  const by = new Map(real.stations.map(s => [s.id, s]));
  const touching = real.lines.flatMap(l => l.stops.slice(1).map((id, i) => [by.get(l.stops[i]), by.get(id)])).filter(([p, q]) => p.r * (p.connects ? CONNECTS : 1) + q.r * (q.connects ? CONNECTS : 1) > Math.hypot(p.x - q.x, p.z - q.z));
  same("next stations on a line don't swallow the track between them", touching.length, 0);
  ok(real.stations.every(s => s.r >= R_MIN && s.r <= R_MAX), `and every station can still be seen (${Math.min(...real.stations.map(s => s.r)).toFixed(2)} to ${Math.max(...real.stations.map(s => s.r)).toFixed(2)})`);
  ok(15 * real.gap <= RADIUS * 1.2, `sixteen levels are not a tower taller than the map is wide (${(15 * real.gap).toFixed(0)} high, ${RADIUS * 2} across)`);
}
same("track runs diagonal first, then straight", legs([0, 0], [3, 1]), [[1, 1], [3, 1]]);

same("the contract accepts the map", checkInputs("subway", data, { subway: { ...map, lines: map.lines.slice(0, 2) } }), []);
ok(checkInputs("subway", data, {}).some(p => p.includes("inputs.subway should be object")), "the contract says when the map is missing");
ok(checkInputs("subway", data, { subway: { ...map, lines: [{ c: 0, name: "Zero", stops: ["a", "zz"] }] } }).some(p => p.includes("no station")), "and when a stop has no station");
same("the same data stays valid", check(data), []);

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("the Subway mounts with the sample map", await page.mount("subway"), null);
  await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the lines are drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  const all = await text(".vgv-stat");
  ok(/^\d+ lines · \d+ stations · \d+ connect topics$/.test(all), `the stat line: ${all}`);
  ok((await text(".vgv-legend")).includes("one to a level"), "the legend explains the levels");
  await page.shot("subway");
  const note = await page.find("note");
  ok(!!note, "a station is on screen to click");
  if (note) {
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and selects it", await ev(`${A}.selected()`), note.id);
    ok(/ · on /.test(await text(".vgv-stat")), `the stat line says which line: ${await text(".vgv-stat")}`);
  }
  await ev(`${V}.update({ selected: null })`);
  await page.drawn();   // new names are placed with the next frame
  const name = await ev(`(() => { const b = [...document.querySelectorAll(".vgv-labels button")].find(b => b.title.startsWith("Show the ") && b.getClientRects().length); return b && b.title; })()`);
  ok(!!name && await page.press(name), `a line's name can be pressed (${name})`);
  ok((await ev(`${A}.only()`)) !== null && / · \d+ stations$/.test(await text(".vgv-stat")), "which shows that line alone");
  await page.shot("subway-line");
  // every station of the line shown alone is named, no name on another and none on the track
  await page.drawn();
  const named = await ev(`(() => { const a = ${A}, l = a.layout().lines[a.only()], by = new Map(a.layout().stations.map(s => [s.id, s]));
    const r = [...document.querySelectorAll(".vgv-labels button")].filter(b => b.title.startsWith("Open ") && b.getClientRects().length && getComputedStyle(b).visibility !== "hidden").map(b => b.getBoundingClientRect());
    const hit = (p, q) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1;
    const on = l.path.map(p => ${V}.pageAt([p[0], l.y, p[1]])).filter(p => p && r.some(b => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom)).length;
    return [r.length === l.stops.length, r.some((p, i) => r.some((q, j) => j > i && hit(p, q))), on]; })()`);
  same("every station of that line is named, no name on another or on the track", named, [true, false, 0]);
  ok(await page.press(`Line: ${await ev(`${A}.layout().lines[${A}.only()].name`)}. Clear`), "the chip offers the way back");
  same("to every line", [await ev(`${A}.only()`), await text(".vgv-stat")], [null, all]);

  // trains: on lines named lately, none on a quiet one
  same("quiet lines mount", await page.mount("subway", { subway: { lines: [{ c: 0, name: "Busy", stops: ["a", "b"] }, { c: 1, name: "Quiet", stops: ["c", "d"] }], stations: map.stations } }, data), null);
  const cars = await ev(`${A}.trains()`);
  ok(cars[0] > 0 && cars[1] === 0, `trains run where notes are named lately, not on a quiet line (${cars})`);

  // one small topic far from the rest, as on a real map: the opening view still holds every station
  const ids = Array.from({ length: 150 }, (_, i) => "m" + i), many = { nodes: ids.map(id => N(id)), links: [], clusters: [], wanted: [] };
  const stations = ids.map((id, i) => ({ id, x: i < 147 ? (i % 14) * 20 : 130 + (i - 147) * 30, y: i < 147 ? Math.floor(i / 14) * 20 : 520 + (i - 147) * 60 }));
  same("the far map mounts", await page.mount("subway", { subway: { lines: Array.from({ length: 15 }, (_, c) => ({ c, name: "L" + c, stops: ids.slice(c * 10, c * 10 + 10) })), stations } }, many), null);
  await page.drawn();
  const off = await ev(`(() => { const b = document.querySelector("canvas").getBoundingClientRect(); return ${A}.layout().stations.filter(s => s.ys.some(y => { const p = ${V}.pageAt([s.x, y, s.z]); return !p || p.x < b.left || p.x > b.right || p.y < b.top || p.y > b.bottom - b.height * 0.1; })).map(s => s.id); })()`);
  same("every station is on screen when it opens, clear of the line of help along the bottom", off, []);

  same("a missing map is named", (await page.mount("subway", {})) || "", "vault-graph-views: inputs.subway should be object, is undefined");
  same("no lines mount", await page.mount("subway", { subway: { lines: [], stations: [] } }), null);
  ok(await page.press("Open the graph"), "with no lines it offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
