// Weather: the layout on a hand-made map (known answers), then the real dev page in headless Chrome. Rain falls only on a
// storm, clouds gather only over busy topics, the ground's height is the pressure, every name stands clear of the clouds, a
// still picture has everything in it, and a topic, a front and a note each answer a press.
//   node tests/test_weather.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { weatherLayout, marksOf, FRONTS, state, times, RADIUS, RELIEF, BUSY, drift } from "../src/scenes/weather.js";
import { cutOut } from "../src/terrain.js";
import { puffs, bolt } from "../src/models/clouds.js";

const NAME = "weather", { ok, same, done } = checks(NAME);
const N = id => ({ id, name: id, cluster: 0, folder: "", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 100, age: 1, tasks: 0, isolated: false });
// a map 400 by 200 with a valley of -1 at x 100 and a hill of 1 at x 300
const CELL = 10, W = 41, H = 21, press = (x, y) => Math.exp(-((x - 300) ** 2 + (y - 100) ** 2) / 1800) - Math.exp(-((x - 100) ** 2 + (y - 100) ** 2) / 1800);
const field = { at: Array.from({ length: W * H }, (_, k) => press((k % W) * CELL, Math.floor(k / W) * CELL)), w: W, h: H, cell: CELL, x0: 0, y0: 0 };
const topic = (c, x, a, storm = false) => ({ c, name: "T" + c, x, y: 100, a, ratio: 2 ** a, storm });
const map = { field, iso: [{ lv: -0.48, seg: [60, 100, 60, 110] }], wind: { w: 2, h: 2, cell: 400, uv: [1, 0, 1, 0, 1, 0, 1, 0] }, fronts: [{ a: 0, b: 1, m: 3, kind: "cold" }],
  topics: [topic(0, 100, 1.5, true), topic(1, 300, -1), topic(2, 200, 0.1), topic(3, 160, 0.6)], notes: [{ id: "a", c: 0, x: 100, y: 100 }, { id: "b", c: 1, x: 300, y: 100 }, { id: "gone", c: 1, x: 300, y: 90 }] };
const data = { nodes: [N("a"), N("b")], links: [], clusters: [], wanted: [] }, L = weatherLayout(data, map), of = c => L.topics.find(t => t.c === c);

same("storm, quiet, steady and busy are told apart", [0, 1, 2, 3].map(c => state(map.topics[c])), ["storm", "quiet", "steady", "busy"]);
same("just under the bar is steady, on it is not", [BUSY - 0.01, BUSY, -BUSY].map(a => state({ a })), ["steady", "busy", "quiet"]);
same("how much busier, in words", [times({ ratio: 3.14 }), times({ ratio: 11.2 })], ["3.1× usual", "11× usual"]);
same("clouds stand over the busy topics and the storm, nowhere else", L.clouds.map(c => [c.c, c.storm]), [[0, true], [3, false]]);
ok(of(0).y < -RELIEF * 0.9 && of(1).y > RELIEF * 0.9 && Math.abs(of(2).y) < RELIEF * 0.3, `low pressure is a valley and high pressure a hill (${L.topics.map(t => t.y.toFixed(2))})`);
ok(L.topics.every(t => Math.abs(L.ground(t.x, t.z) - t.y) < 1e-9) && Math.abs(of(0).y + L.rise) < 0.02, "a topic stands on the ground, as deep as its pressure is low");
same("a note the data does not have is left out", L.notes.map(n => n.id), ["a", "b"]);
same("the strongest weather comes first", L.topics.map(t => t.c), [0, 1, 3, 2]);
ok(Math.abs(Math.max(...L.half) - RADIUS) < 1e-9 && L.notes.every(n => Math.abs(n.x) < L.half[0] && Math.abs(n.z) < L.half[1]), "the land fits the view and every note stands on it");
ok(L.half[1] / L.half[0] > 0.3 && L.s > (2 * RADIUS) / 400 + 1e-6, "bare land round the edge is cropped");
ok(L.clouds.every(c => { for (let a = 0; a < 6.28; a += 0.3) if (L.ground(c.at[0] + Math.cos(a) * c.r, c.at[2] + Math.sin(a) * c.r) > c.at[1] - 1) return false; return true; }), "no cloud touches a hill");
{ const f = L.fronts[0]; ok(f.along[0] * f.to[0] + f.along[1] * f.to[1] === 0 && f.to[0] > 0.99, "a front stands across the way between its two topics");
  const marks = (kind, a, b) => marksOf({ kind, half: 1, ta: { a }, tb: { a: b } }).map(m => [m.moon, m.side]);
  same("a front that stands still has its half-moons on one side and its triangles on the other", marks("still", 0, 0), [[true, 1], [false, -1], [true, 1], [false, -1]]);
  ok(marks("cold", 1, -1).every(m => !m[0] && m[1] === -1) && marks("cold", -1, 1).every(m => !m[0] && m[1] === 1), "a cold front's triangles point at the busier topic");
  ok(marks("warm", 1, 1).every(m => m[0] && m[1] === 1), "a warm front has half-moons, all on one side"); }
{ const quiet = weatherLayout({ ...data, nodes: [N("a")] }, { ...map, field: { ...field, at: field.at.map(() => 0) }, iso: [], topics: [topic(2, 200, 0)], fronts: [] });
  ok(quiet.clouds.length === 0 && quiet.notes.every(n => n.y === 0), "calm: flat land and no cloud"); }
{ const big = puffs({ r: 2, tall: 4, storm: true, seed: 4 }), small = puffs({ r: 1, tall: 0.7, seed: 4 }), wide = (l, lo, hi) => Math.max(...l.filter(p => p.y >= lo && p.y < hi).map(p => Math.hypot(p.x, p.z) + p.rx));
  ok(wide(big, 3.2, 9) > wide(big, 1.6, 2.6) * 1.2, "a storm cloud spreads out at its top"); ok(Math.max(...small.map(p => p.y + p.ry)) < 1.2, "a fair cloud stays low");
  same("a cloud looks the same every time", puffs({ r: 1, tall: 1, seed: 9 }), puffs({ r: 1, tall: 1, seed: 9 })); }
{ const b = bolt([1, 2], 5, 0, 3); same("lightning goes from the cloud to the ground", [b[0][1], b[b.length - 1][1], b[0][0], b[b.length - 1][2]].map(v => +v.toFixed(6)), [5, 0, 1, 2]); }

// the land meets the countryside: level all round its edge, so there is no step and no cut side
{ const steep = weatherLayout(data, { ...map, field: { ...field, at: field.at.map(() => 1) } }), [hx, hz] = steep.half;
  ok([-1, -0.4, 0, 0.7, 1].every(u => [[u * hx, hz], [u * hx, -hz], [hx, u * hz], [-hx, u * hz]].every(([x, z]) => Math.abs(steep.ground(x, z)) < 1e-9)) && Math.abs(steep.ground(0, 0) - steep.rise) < 1e-9, "the ground is level at the map's edge and full height inside it"); }
// the countryside leaves out the ground the view draws itself: a triangle wholly inside goes, one reaching outside stays
{ const at = [0, 0, 0, 1, 0, 0, 0, 0, 1, 5, 0, 5], core = { x: [-1, 2], z: [-1, 2] };
  same("only the triangle inside the view's ground is cut out", cutOut([0, 1, 2, 1, 3, 2], at, core), [1, 3, 2]); }
// the air follows the wind. A wind that blows round a point carries it round that point, and it neither falls in nor flies off
{ const round = { half: [10, 10], wind: (x, z) => { const d = Math.hypot(x, z) || 1; return [(-z / d) * 0.2, (x / d) * 0.2]; } };
  let p = [4, 0], turned = 0, was = 0;
  for (let i = 0; i < 1200; i++) { p = drift(round, p[0], p[1], 1 / 30); const a = Math.atan2(p[1], p[0]); turned += (a - was + 9.4248) % 6.2832 - 3.1416; was = a; }
  ok(turned > 6.2832 && Math.abs(Math.hypot(...p) - 4) < 0.02, `air circles the low and keeps its distance (${turned.toFixed(1)} rad, ${Math.hypot(...p).toFixed(3)} from it)`);
  const east = w => ({ half: [10, 10], wind: () => [w, 0] }), far = w => drift(east(w), 0, 0, 0.1)[0];
  ok(far(0.3) > far(0.05) && far(0.05) > 0 && drift(east(0.3), 0, 0, 0.1)[1] === 0, "a stronger wind carries it further, straight downwind");
  same("in still air nothing moves", drift(east(0), 2, 3, 0.1), [2, 3]); }

const page = await openDev();
if (!page) { done(); skip(NAME); } else {
  const V = "window.__views", api = `${V}.api`, buttons = t => page.ev(`[...document.querySelectorAll('button[title^="${t}"]')].map(b => b.textContent)`);
  same("the sample mounts", await page.mount("weather"), null); await page.drawn();
  const S = await page.ev(`(() => { const L = ${api}.layout(); return { clouds: L.clouds.map(c => [c.c, c.storm]), states: L.topics.map(t => [t.c, t.state]), rain: ${api}.rain() }; })()`);
  same("the sample's clouds are its busy and stormy topics", S.clouds.map(c => c[0]).sort(), S.states.filter(t => t[1] === "busy" || t[1] === "storm").map(t => t[0]).sort());
  ok(S.clouds.some(c => c[1]) && S.rain > 0, "a storm rains"); await page.shot("open");
  ok(await page.ev(`${api}.bolts().every(Boolean) && ${api}.lamps()[0] > 0`), "without motion the lightning stands in the picture");
  const air = await page.ev(`(() => { const a = ${api}.air(); return { trails: a.trails, lit: a.lit, far: a.far, country: a.country }; })()`);
  ok(air.trails >= 500 && air.lit > air.trails * 0.6 && air.far > 0.3, `the still picture shows the air as trails along the wind (${JSON.stringify(air)})`);
  ok(air.country.trees > 100, "and countryside runs on past the map");
  // every topic's name is above the top of its cloud on the screen
  const above = await page.ev(`(() => { const L = ${api}.layout(), box = document.querySelector("canvas").getBoundingClientRect(); return [...document.querySelectorAll('button[title^="Light the notes of "]')].filter(b => b.offsetWidth).map(b => { const t = L.topics.find(q => b.title === "Light the notes of " + q.name), c = L.clouds.find(k => k.c === t.c); if (!c) return null; const top = ${V}.pageAt([c.at[0], c.at[1] + c.tall, c.at[2]]), r = b.getBoundingClientRect(); return [t.name, Math.round(r.bottom), Math.round(top.y)]; }).filter(Boolean); })()`);
  ok(above.length > 0 && above.every(([, bottom, top]) => bottom <= top + 6), `names stand above their clouds (${JSON.stringify(above)})`);
  // a name that stands away from its topic has a line to it: from the name's edge to the topic's middle, in the name's colour
  const leads = await page.ev(`(() => { const L = ${api}.layout(), rc = e => e.getBoundingClientRect(), root = rc(document.querySelector(".vgv-labels").parentElement);
    const lines = [...document.querySelectorAll(".vgv-lead")].filter(e => e.style.display !== "none").map(e => { const m = new DOMMatrix(getComputedStyle(e).transform), w = e.offsetWidth; return { a: [root.left + m.e, root.top + m.f + 1], b: [root.left + m.e + m.a * w, root.top + m.f + 1 + m.b * w], ink: getComputedStyle(e).backgroundColor, w }; });
    return [...document.querySelectorAll('button[title^="Light the notes of "]')].filter(b => b.offsetWidth).map(b => { const t = L.topics.find(q => b.title === "Light the notes of " + q.name), r = rc(b), to = ${V}.pageAt([t.x, t.y, t.z]), gap = Math.hypot(to.x - Math.max(r.left, Math.min(r.right, to.x)), to.y - Math.max(r.top, Math.min(r.bottom, to.y)));
      const own = lines.find(l => Math.hypot(l.b[0] - to.x, l.b[1] - to.y) < 4 && l.ink === getComputedStyle(b).backgroundColor); return { name: t.name, gap: Math.round(gap), line: !!own, starts: !own || (own.a[0] > r.left - 3 && own.a[0] < r.right + 3 && own.a[1] > r.top - 3 && own.a[1] < r.bottom + 3) }; }); })()`);
  ok(leads.some(l => l.gap > 20 && l.line) && leads.every(l => (l.gap > 14 ? l.line : l.gap > 10 || !l.line) && l.starts), `a name away from its topic has a line to it (${JSON.stringify(leads)})`);

  // the key names a front for each colour drawn, and no other
  const key = await page.ev(`(() => { const hex = c => "#" + c.replace(/[^0-9,]/g, "").split(",").slice(0, 3).map(v => (+v).toString(16).padStart(2, "0")).join("");
    return { key: [...document.querySelectorAll(".vgv-legend > span")].filter(e => / front = /.test(e.textContent)).map(e => hex(getComputedStyle(e.querySelector("i")).backgroundColor)).sort(), drawn: [...new Set(${api}.layout().fronts.map(f => f.kind))] }; })()`);
  ok(key.drawn.length > 0, "the sample has fronts"); same("the key has the colour of each front drawn", key.key, key.drawn.map(d => FRONTS[d].colour).sort());

  const names = await buttons("Light the notes of ");
  await page.ev(`document.querySelector('button[title^="Light the notes of "]').click()`); await page.drawn();
  const first = await page.ev(`(() => { const L = ${api}.layout(), t = L.topics.find(q => q.c === ${api}.picked()); return { name: t.name, notes: t.notes.length, chip: document.body.innerText.includes("Topic: " + t.name), open: document.querySelectorAll('button[title^="Open "]').length }; })()`);
  ok(names.length > 2 && first.chip && first.open > 1, `a topic's name lights its notes and names them (${JSON.stringify(first)})`); await page.shot("topic");
  const lit = await page.ev(`(() => { const L = ${api}.layout(); return L.topics.find(q => q.c === ${api}.picked()).notes.map(n => n.id); })()`), pin = await page.find("note");
  ok(pin, "a note can be pressed"); await page.click(pin); ok(lit.includes(await page.ev("window.__opened")), "only the lit topic's notes answer, and a press opens one");

  same("the sample mounts again", await page.mount("weather"), null); await page.drawn();
  const front = await page.find("front"); ok(front, "a front can be pressed"); await page.click(front);
  ok(await page.ev(`${api}.front() != null && /shared daily note/.test(document.body.innerText)`), "and says which two topics it joins"); await page.shot("front");

  // another week: the storm passes, and the picture follows
  const calm = await page.ev(`(() => { const w = structuredClone(window.__WEATHER); w.topics.forEach(t => { t.a = 0; t.ratio = 1; t.storm = false; }); w.field.at = w.field.at.map(() => 0); w.iso = []; w.fronts = []; ${V}.update({ weather: w }); return { rain: ${api}.rain(), clouds: ${api}.layout().clouds.length }; })()`); await page.drawn();
  same("a calm week has no rain and no clouds", calm, { rain: 0, clouds: 0 });
  ok(await page.ev("/Calm: every topic is near its usual/.test(document.body.innerText)"), "and says it is calm"); await page.shot("calm");
  same("with no topics it says what it needs", [await page.mount("weather", { weather: { ...map, topics: [], fronts: [], iso: [], notes: [] } }), await page.ev("/daily notes usually name it/.test(document.body.innerText)")], [null, true]);
  same("no errors on the page", await page.errors(), []);
  await page.close(); done();
}
