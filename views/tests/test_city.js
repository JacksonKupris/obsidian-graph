// City: what it adds to the shared city layout on a hand-built vault (a known answer: the town hall, the cranes), then the
// real dev page in headless Chrome: buildings, halls and cranes are drawn, the stat line names the tallest, "Show tallest"
// picks it without opening it, a real click opens a note, and Day / Night changes the look and nothing else.
//   node tests/test_city.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { cityLayout, PITCH, districtInk } from "../src/scenes/city.js";
import { PLANS, inPoly, offLine, corners } from "../src/townplans.js";

const NAME = "city", { ok, same, done } = checks(NAME);

const NOW = Date.parse("2026-11-13T12:00:00Z"), day = back => new Date(NOW - back * 864e5).toISOString().slice(0, 10);
const N = (id, extra) => ({ id, name: id, cluster: 0, folder: "Notes", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 100, age: 1, tasks: 0, isolated: false, born: day(400), ...extra });
// topic 0: a (most linked), b (written 2 days ago), c (written 5 days ago), old (no date); topic 1: d (written 8 days ago); m0 is topic 0's map
const nodes = [N("a", { inlinks: 9 }), N("b", { inlinks: 3, born: day(2) }), N("c", { born: day(5) }), N("old", { born: undefined }), N("d", { cluster: 1, inlinks: 1, born: day(8) }), N("m0", { moc: true, born: day(1) })];
const clusters = [{ id: 0, name: "Zero", label: "Zero", size: 4 }, { id: 1, name: "One", label: "One", size: 1 }];
const data = { nodes, links: [], clusters, wanted: [], quality: { stale_days: 180 } };

// a district's name is readable on its label (the theme's background behind it), in a light theme as in a dark one
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [name, theme] of [["light", { bg: "#fffcf0", fg: "#100f0f" }], ["dark", { bg: "#100f0f", fg: "#cecdc3" }]]) {
  const faint = ["#4385be", "#d0a215", "#879a39", "#d14d41", "#8b7ec8", "#3aa99f", "#ffffff", "#ffe066"].map(c => ratio(districtInk(c, theme), theme.bg)).filter(r => r < 3);
  same(`${name}: every district name is at least 3:1 on its label`, faint.map(r => r.toFixed(2)), []);
}

const L = cityLayout(data, { now: NOW }), by = id => L.towers.find(t => t.n.id === id);
same("the topic's map is a town hall", by("m0").kind, "hall");
ok(by("m0").h < by("c").h + 1 && by("m0").h < by("a").h, "a hall is low: it never hides the buildings");
ok(inPoly(L.town.blocks[0].poly, by("m0").x, by("m0").z), "a hall stands in its district, on the spot the plan keeps for it");
same("a layout with no plan asked for is the first", [L.plan, cityLayout(data, { now: NOW, plan: "nowhere" }).plan], [PLANS[0].id, PLANS[0].id]);
same("with every note loose the town is only a market", (c => [c.districts.length, c.towers.every(t => t.kind === "stall"), !!c.market])(cityLayout({ ...data, nodes: nodes.map(n => ({ ...n, isolated: true, cluster: 7, moc: false })), clusters: [] }, { now: NOW, plan: "canals" })), [0, true, true]);
same("the buildings written in the last week are new, newest first", L.fresh, ["b", "c"]);
same("an older note, a note with no date and the map are not", ["d", "old", "m0"].filter(id => L.fresh.includes(id)), []);
const many = { ...data, nodes: Array.from({ length: 30 }, (_, i) => N("n" + i, { inlinks: 1, born: day(1) })) };
same("at most 15 are new at once", cityLayout(many, { now: NOW }).fresh.length, 15);

// a town of very unequal topics, in every plan: each building on its own district, turned with its street, clear of the
// others (townplans.js is checked on its own; here, that the City puts each note where the plan says)
const sizes = [60, 50, 40, 30, 20, 16, 12, 10, 8, 6, 5, 4];
const big = { ...data, nodes: sizes.flatMap((n, c) => Array.from({ length: n }, (_, i) => N(`t${c}-${i}`, { cluster: c, inlinks: i % 5, words: 400000 }))), clusters: sizes.map((n, c) => ({ id: c, name: `T${c}`, label: `T${c}`, size: n })) };
const touch = (a, b) => ![a, b].some(p => [0, 1].some(i => {
  const ax = -(p[i + 1][1] - p[i][1]), az = p[i + 1][0] - p[i][0], span = q => q.map(([x, z]) => x * ax + z * az), s = span(a), t = span(b);
  return Math.max(...s) <= Math.min(...t) + 1e-6 || Math.max(...t) <= Math.min(...s) + 1e-6;
}));
for (const p of PLANS) {
  const town = cityLayout(big, { now: NOW, plan: p.id }), at = town.towers.map(t => ({ ...t, c: corners(t.x, t.z, t.w, t.a) }));
  same(`${p.name}: every note has its building`, [town.plan, town.towers.length], [p.id, sizes.reduce((s, n) => s + n, 0)]);
  same(`${p.name}: every building stands inside its district`, at.filter(t => !t.c.every(c => inPoly(town.town.blocks[t.d].poly, ...c))).map(t => t.n.id), []);
  same(`${p.name}: no two buildings touch, even the widest`, at.flatMap((a, i) => at.slice(i + 1).filter(b => Math.hypot(a.x - b.x, a.z - b.z) < 3 && touch(a.c, b.c)).map(b => [a.n.id, b.n.id])), []);
  same(`${p.name}: none stands on a street`, at.filter(t => town.town.roads.some(r => offLine(r.pts, t.x, t.z) < r.w / 2 + t.w / 2 - 0.05)).map(t => t.n.id), []);
  same(`${p.name}: every district's name has clear ground`, town.districts.filter((d, i) => at.some(t => t.d === i && Math.hypot(t.x - d.nameAt[0], t.z - d.nameAt[2]) < t.w / 2 + 1.3)).map(d => d.name), []);
}

// the market is paved on clear ground, just in front of what the town builds where it stands
const placed = (name, town) => {
  const street = town.market;
  const t = town.town, paved = [];
  for (let x = -street.w / 2; x <= street.w / 2; x += 0.5) for (let z = street.z - street.deep / 2; z <= street.z + street.deep / 2; z += 0.5) paved.push([x, z]);
  const over = paved.filter(([x, z]) => [...t.blocks, ...t.water, ...t.greens].some(a => inPoly(a.poly, x, z)) || t.roads.some(r => offLine(r.pts, x, z) < r.w / 2));
  same(`${name}: the market covers no district, street, water or green`, over.slice(0, 3), []);
  // how far forward the town itself reaches where the market stands: the market follows it, not the widest point
  const near = [...t.blocks.map(a => a.poly), ...t.water.map(a => a.poly), ...t.greens.map(a => a.poly), ...t.roads.map(r => r.pts)]
    .flatMap(pts => pts.slice(1).flatMap((b, i) => Array.from({ length: 41 }, (_, k) => [pts[i][0] + ((b[0] - pts[i][0]) * k) / 40, pts[i][1] + ((b[1] - pts[i][1]) * k) / 40])))
    .filter(([x]) => Math.abs(x) <= street.w / 2 + 1.5);
  const gap = street.z - street.deep / 2 - Math.max(0, ...near.map(q => q[1]));
  ok(gap > 0 && gap < 5, `${name}: the market stands just in front of the town (${gap.toFixed(1)} away)`);
};

// notes in no topic stand in a tidy market, and the three tallest buildings are landmarks
const crowd = { ...data, nodes: [...nodes, ...Array.from({ length: 33 }, (_, i) => N("s" + i, { cluster: 7, isolated: true }))] };
for (const p of PLANS) {
  const loose = cityLayout(crowd, { now: NOW, plan: p.id }), stallsOf = loose.towers.filter(t => t.kind === "stall"), street = loose.market;
  same(`${p.name}: every note in no topic has a stall`, stallsOf.length, 33);
  same(`${p.name}: no two stalls touch`, stallsOf.flatMap((a, i) => stallsOf.slice(i + 1).filter(b => Math.abs(a.x - b.x) < 1.3 && Math.abs(a.z - b.z) < 1.3).map(b => [a.n.id, b.n.id])), []);
  same(`${p.name}: all stand on the market's pavement`, stallsOf.filter(t => !street || Math.abs(t.x - street.x) > street.w / 2 - t.w / 2 || Math.abs(t.z - street.z) > street.deep / 2 - t.w / 2).map(t => t.n.id), []);
  ok(!!street && street.w <= loose.bounds.x[1] - loose.bounds.x[0] && street.z + street.deep / 2 <= loose.bounds.z[1], `${p.name}: the market is inside the ground, no wider than the town`);
  placed(p.name, loose);
}
// a big town with a few loose notes: the market is narrow, and the town's furthest point is off to one side of it
const few = { ...big, nodes: [...big.nodes, ...Array.from({ length: 5 }, (_, i) => N("s" + i, { cluster: 99, isolated: true }))] };
for (const p of PLANS) placed(`${p.name}, a big town`, cityLayout(few, { now: NOW, plan: p.id }));
same("with every note in a topic there is no market", cityLayout({ ...data, nodes: nodes.filter(n => n.id !== "none") }, { now: NOW }).market, null);
same("the three tallest buildings are the landmarks, tallest first", L.landmarks, L.towers.filter(t => t.kind === "tower").sort((a, b) => b.h - a.h || (a.n.id < b.n.id ? -1 : 1)).slice(0, 3).map(t => t.n.id));

// "Height shows": the person picks what a building's height means; the buildings stay where they are, and a scale says how much
const tall = { ...data, nodes: nodes.map(n => ({ ...n, words: { a: 1000, b: 4000 }[n.id] || n.words, inlinks: { a: 8, b: 2, c: 0 }[n.id] ?? n.inlinks, age: n.id === "old" ? 400 : n.age })) };
const shown = height => cityLayout(tall, { now: NOW, height }), towersOf = l => l.towers.filter(t => t.kind === "tower");
const tallestIn = l => towersOf(l).sort((a, b) => b.h - a.h)[0].n.id;
same("height shows reliance unless asked otherwise", [cityLayout(tall, { now: NOW }).scale.id, shown("nonsense").scale.id], ["reliance", "reliance"]);
same("each choice makes its own note the tallest", ["links", "words", "age"].map(h => tallestIn(shown(h))), ["a", "b", "old"]);
same("picking a height moves no building", towersOf(shown("words")).map(t => [t.n.id, t.x, t.z]), towersOf(shown("reliance")).map(t => [t.n.id, t.x, t.z]));
for (const [height, low] of [["words", "a"], ["links", "b"]]) {
  const l = shown(height), [top, quarter] = l.scale.ticks, h = id => l.towers.find(t => t.n.id === id).h;
  same(height + ": the tallest building reaches the top of the scale", h(tallestIn(l)), top.h);
  same(height + ": a building with a quarter as much stands at the quarter mark", h(low), quarter.h);
}
same("the scale reads in the thing counted", [shown("words").scale.ticks.map(t => t.text), shown("links").scale.ticks.map(t => t.text)], [["4000 words", "1000 words"], ["8 links in", "2 links in"]]);

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  // the sample's dates are fixed, so five of its notes are written today here: the cranes
  const all = await ev("window.__DATA"), today = new Date().toISOString().slice(0, 10);
  const own = all.nodes.filter(n => !n.moc && !n.person && !n.ghost && !n.isolated).slice(0, 5).map(n => n.id);
  const fresh = { ...all, nodes: all.nodes.map(n => (own.includes(n.id) ? { ...n, born: today } : n)) };
  same("City mounts with the sample graph", await page.mount("city", undefined, fresh), null);
  await ev(`${A}.hold()`); await page.drawn();
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "city").actions]`), ["city", ["graph", "look"]]);
  const [towers, halls, cranes, mocs] = await ev(`[${A}.towers(), ${A}.halls(), ${A}.cranes(), window.__DATA.nodes.filter(n => n.moc).length]`);
  ok(towers >= 10, `buildings are built (${towers})`);
  ok(mocs > 0 && halls > 0 && halls <= mocs, `the sample's maps are town halls (${halls} of ${mocs} maps)`);
  ok(cranes > 0 && cranes <= 5, `the notes written today carry cranes (${cranes})`);
  // built on the lit stage: solid things take the light, walls face outwards, windows shine of themselves
  const lit = () => ev(`${A}.surfaces()`);
  const day = await lit();
  same("every solid is lit; only the lamps of the city shine unshaded", day.flat, []);
  same("every wall faces away from its building", day.inward, 0);
  ok(day.glow > 0, `lit windows shine of themselves (${day.glow})`);
  same("each building and stall has shading where it meets the ground", day.feet, await ev(`${A}.layout().towers.length`));
  ok(day.roads > 0, `streets run through the districts (${day.roads})`);
  ok(day.trees > 0, `trees line the pavements (${day.trees})`);
  same("and none grows inside a building or on a street", [day.treesInside, day.treesOnRoad], [0, 0]);
  same("cars drive on the roads", day.carsOffRoad, 0);
  ok(day.cars > 0, `there are cars (${day.cars})`);
  const marks = await ev(`${A}.layout().landmarks.map(id => ${A}.layout().towers.find(t => t.n.id === id).n.name)`), seen = await ev("document.body.innerText");
  same("the landmarks are named over their roofs", marks.filter(n => !seen.includes(n.slice(0, 20))), []);
  same("each landmark carries a spire", day.spires, marks.length);
  same("every stall has its awning", day.awnings, await ev(`${A}.stalls()`));
  same("by day no kerb is lit", day.kerbs, 0);
  same("every town hall has its pitched roof", day.gables, await ev(`${A}.halls()`));
  same("drawing in software, no shadows are cast", day.shadows, false);
  // textures and small things: the ground, streets and roofs show what they are made of, and the town stands in a landscape
  same("pavements, streets, roads, roofs and halls are textured", day.bare, []);
  ok(day.windowSheet.size >= 256 && !day.windowSheet.blocky, `windows are drawn finely and smoothed (${day.windowSheet.size}px)`);
  ok(day.land && day.land.trees > 100 && day.land.water === 1, `woods and a lake lie around the town (${JSON.stringify(day.land)})`);
  same("every tower has a door at its foot", day.doors, await ev(`${A}.towers()`));
  same("each door faces out from its wall", day.doorsInside, 0);
  ok(day.parapets > 0 && day.tanks > 0, `bare roofs have rims and water tanks (${day.parapets} rims, ${day.tanks} tanks)`);
  ok(day.parked > 0, `cars are parked along the side streets (${day.parked})`);
  same("none of them in a building", day.parkedInside, 0);
  same("each pointed or round tree has its trunk", day.trunks, day.trees);
  ok(day.roundTrees > 0 && day.roundTrees < day.trees, `pavements mix round and pointed trees (${day.roundTrees} of ${day.trees})`);
  same("City mounts on a PC with a graphics card", await page.mount("city", { quality: "full" }, fresh), null);
  await ev(`${A}.hold()`); await page.drawn();
  const full = await lit();
  same("there the sun casts shadows, and the buildings cast them", [full.shadows, full.casting], [true, true]);
  await page.shot("city-full");
  same("City mounts at night on it", await page.mount("city", { quality: "full", night: true }, fresh), null);
  await ev(`${A}.hold()`); await page.drawn();
  const dark = await lit();
  ok(dark.glow > day.glow && dark.sun < day.sun, `at night the windows shine harder and the sun is faint (${dark.glow} against ${day.glow}; ${dark.sun} against ${day.sun})`);
  same("and at night the cars stay on the roads", [dark.carsOffRoad, dark.cars], [0, day.cars]);
  same("the night town stands in the same landscape", dark.land, day.land);
  ok(dark.market !== null && dark.market.blue >= dark.market.red, `its market stones are cool, not mud brown (${JSON.stringify(dark.market)})`);
  same("each district is edged in light all the way round", dark.kerbs, await ev(`${A}.layout().town.blocks.reduce((s, b) => s + b.poly.length, 0)`));
  ok(dark.kerbTints > 1, `in its own topic's colour (${dark.kerbTints} colours)`);
  await page.shot("city-full-night");
  same("back to the day city", await page.mount("city", undefined, fresh), null);
  await ev(`${A}.hold()`); await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the city is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  const stat = await text(".vgv-stat");
  ok(new RegExp(`^${towers} buildings · ${cranes} new this week · tallest: .+$`).test(stat), `the stat line: ${stat}`);
  const legend = await text(".vgv-legend");
  ok(legend.includes("crane = new this week") && legend.includes("hall = the topic's map") && legend.includes("grey = not edited in"), `the legend explains the crane, the hall and grey: ${legend}`);
  await page.shot("city");

  // Show tallest picks the tallest building and opens nothing
  await ev("window.__opened = null");
  const tallest = await ev(`${A}.tallest()`);
  ok(await page.press("Insights") || await page.press("How the notes relate to this view and how to improve them"), "the Insights button opens");
  ok(await page.press("Show tallest"), "Show tallest is offered");
  same("it picks the tallest building, and opens nothing", await ev(`[${A}.selected(), window.__opened]`), [tallest, null]);
  ok(/ in · (dark|busy|dim)/.test(await text(".vgv-stat")), `the stat line describes it: ${await text(".vgv-stat")}`);
  await page.shot("city-tallest");
  await ev(`${V}.update({ selected: null })`);
  ok(await page.press("Close the insights"), "the insights close");

  const note = await page.find("note");
  ok(!!note, "a building is on screen to click");
  if (note) { await page.click(note); same("a click opens the note", await ev("window.__opened"), note.id); }

  // Day / Night: one view in two looks. The button asks the host, which keeps the choice and mounts it again
  const counts = () => ev(`[${A}.night(), ${A}.towers(), ${A}.halls(), ${A}.cranes()]`);
  same("by day it says so", await counts(), [false, towers, halls, cranes]);
  ok(await page.press("Show the city at night"), "a Night button is offered");
  same("which asks the host for the night look, in the same plan", await ev("[window.__actions, window.__actionDetail]"), [["look"], { night: true, plan: PLANS[0].id, height: "reliance" }]);
  await ev(`${A}.hold()`); await page.drawn();
  same("the host mounts the night city: the same buildings, halls and cranes", await counts(), [true, towers, halls, cranes]);
  ok(await page.press("Show the city by day"), "and a Day button leads back");
  same("which asks for the day look", await ev("window.__actionDetail"), { night: false, plan: PLANS[0].id, height: "reliance" });
  // the plan: one button steps through the real towns; the host keeps the choice, as with day and night
  same("the Plan button names the plan in use", await ev(`[...document.querySelectorAll("button")].map(b => b.textContent).filter(t => t.startsWith("Plan:"))`), [`Plan: ${PLANS[0].name}`]);
  for (const p of [...PLANS.slice(1), PLANS[0]]) {
    ok(await page.press(`Show the next city plan`), `the next plan can be asked for (${p.name})`);
    same(`${p.name}: the host is asked to keep it, day staying day`, await ev("window.__actionDetail"), { night: false, plan: p.id, height: "reliance" });
    await ev(`${A}.hold()`); await page.drawn();
    const drawn = await lit(), here = await ev(`[${A}.layout().plan, ${A}.towers(), ${A}.halls(), ${A}.cranes(), ${A}.layout().town.water.length > 0, ${A}.layout().town.monument.length]`);
    same(`${p.name}: the same buildings, halls and cranes stand in it`, here.slice(0, 4), [p.id, towers, halls, cranes]);
    same(`${p.name}: cars on its streets, no tree or parked car where it should not be, doors facing out`, [drawn.carsOffRoad, drawn.treesInside, drawn.treesOnRoad, drawn.parkedInside, drawn.doorsInside, drawn.inward, drawn.flat, drawn.bare], [0, 0, 0, 0, 0, 0, [], []]);
    ok(drawn.cars > 0 && drawn.roads > 0, `${p.name}: streets and cars (${drawn.roads}, ${drawn.cars})`);
    same(`${p.name}: its water and landmark are drawn when it has them`, [drawn.water > 0, drawn.monument], [here[4], here[5]]);
    ok((await ev("document.body.innerText")).includes(`Plan: ${p.name}`), `${p.name}: the button says so`);
    await page.shot(`city-plan-${p.id}`);
  }
  ok(await page.press("Insights") || await page.press("How the notes relate to this view and how to improve them"), "the insights open on a plan");
  ok((await ev("document.body.innerText")).includes(PLANS[0].like), "and say which real town the plan follows");
  ok(await page.press("Close the insights"), "and close");

  // the Height button steps through the choices, asks the host to keep each, and the scale on the picture follows
  const heightButton = () => ev(`[...document.querySelectorAll("button")].map(b => b.textContent).filter(t => t.startsWith("Height:"))`);
  same("the Height button names what height means now", await heightButton(), ["Height: Reliance"]);
  ok((await ev("document.body.innerText")).includes("most relied on"), "the scale is on the picture");
  ok(await page.press("Change what a building's height shows"), "the height can be changed");
  same("the host is asked to keep the choice", await ev("window.__actionDetail"), { night: false, plan: PLANS[0].id, height: "links" });
  await ev(`${A}.hold()`); await page.drawn();
  same("the button says the new choice", await heightButton(), ["Height: Links in"]);
  ok(/\d+ links in/.test(await ev("document.body.innerText")), "and the scale counts links");
  await page.shot("city-height-links");

  // on a phone both marks of the scale are there to read, not hidden behind a district's name
  await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  same("City mounts at phone width", await page.mount("city", undefined, fresh), null);
  await ev(`${A}.hold()`); await page.drawn();
  const read = () => ev(`${A}.layout().scale.ticks.map(k => k.text).filter(t => !document.body.innerText.includes(t))`);
  same("both marks of the scale are on the picture at phone width", await read(), []);
  await page.shot("city-phone");
  await ev(`${V}.update({ selected: ${A}.tallest() })`); await page.drawn();
  ok(await page.press("Stand in the street in front of this building"), "the street is offered at phone width");
  await new Promise(r => setTimeout(r, 1200)); await page.drawn();
  ok(await ev(`!!${A}.walking()`), "and the camera goes down to it");
  await page.shot("city-street-phone");
  await ev(`${V}.leave()`);
  await page.send("Emulation.clearDeviceMetricsOverride", {});

  // street level: from a picked building down to the street before its door, and Back to exactly the view that was left
  same("City mounts again for the street", await page.mount("city", undefined, fresh), null);
  await ev(`${A}.hold()`); await page.drawn();
  const rest = async () => { let was = ""; for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 120)); const now = JSON.stringify(await ev(`${V}.turn()`)); if (now === was) break; was = now; } return JSON.parse(was); };
  const buttons = () => ev(`[...document.querySelectorAll("button")].filter(b => b.offsetParent).map(b => b.textContent)`);
  ok(!(await buttons()).includes("Street level"), "with no building picked there is no street to go to");
  const picked = await ev(`${A}.tallest()`);
  await ev(`${V}.update({ selected: "${picked}" })`); await page.drawn();
  const left = await rest();
  ok(await page.press("Stand in the street in front of this building"), "a picked building offers its street");
  await rest(); await page.drawn();
  const stands = () => ev(`(() => { const L = ${A}.layout(), e = ${A}.eye(), t = L.towers.find(t => t.n.id === ${A}.walking()); if (!t) return null;
    const inside = L.towers.some(o => Math.hypot(e[0] - o.x, e[2] - o.z) < o.w / 2);
    return { id: t.n.id, low: e[1] > 0.15 && e[1] < 1, near: Math.hypot(e[0] - t.x, e[2] - t.z) < 5, inside, front: (e[0] - t.x) * Math.sin(t.a) + (e[2] - t.z) * Math.cos(t.a) > t.w / 2 }; })()`);
  same("the camera stands low in the clear street before that building's door", await stands(), { id: picked, low: true, near: true, inside: false, front: true });
  await page.shot("city-street");
  same("no tree stands between the camera and the door", await ev(`${A}.trees()`).then(t => [t.inTheWay, t.cleared > 0 || t.cleared === 0]), [0, true]);
  ok((await buttons()).includes("Back") && !(await buttons()).includes("Street level"), "Back takes the button's place");
  const other = await ev(`${A}.layout().towers.find(t => t.kind === "tower" && t.n.id !== "${picked}").n.id`);
  await ev(`${V}.update({ selected: "${other}" })`); await rest(); await page.drawn();
  same("picking another building walks to its street", await stands(), { id: other, low: true, near: true, inside: false, front: true });
  ok(await page.press("Back to the view over the town"), "Back can be pressed");
  const back = await rest(), off = k => Math.abs(back[k] - left[k]);
  ok(["yaw", "pitch", "dist", "x", "y", "z"].every(k => off(k) < 0.01), `Back returns to the view that was left: ${JSON.stringify(left)} and ${JSON.stringify(back)}`);
  same("and nobody is in the street", await ev(`${A}.walking()`), null);
  same("and every tree is back", (await ev(`${A}.trees()`)).cleared, 0);
  ok(await page.press("Stand in the street in front of this building"), "down again");
  await rest();
  same("a host's Back (Escape, a phone's gesture) leaves the street first", [await ev(`${V}.leave()`), await ev(`${A}.walking()`), await ev(`${V}.leave()`)], [true, null, false]);

  // the size of a real vault: many topics, a few huge, and notes in none
  const vault = [95, 68, 60, 48, 40, 36, 32, 30, 28, 22, 20, 18, 16, 12, 10, 6, 3];
  const huge = { ...data, nodes: [...vault.flatMap((n, c) => Array.from({ length: n }, (_, i) => N(`h${c}-${i}`, { cluster: c, inlinks: i % 5 }))), ...Array.from({ length: 33 }, (_, i) => N("hs" + i, { cluster: 99, isolated: true }))], clusters: vault.map((n, c) => ({ id: c, name: `T${c}`, label: `T${c}`, size: n })) };
  // a big town of very unequal topics is framed whole, whatever its shape: no building starts off the screen
  for (const p of PLANS) {
    same(`${p.name}: a big town mounts`, await page.mount("city", { plan: p.id }, huge), null);
    await ev(`${A}.hold()`); await page.drawn();
    same(`${p.name}: the opening view holds every building`, (await lit()).offscreen, 0);
  }

  same("a saved Subway view opens City", await page.mount("subway", undefined, fresh), null);
  same("at night, where the lit streets are", await ev(`[${V}.view, ${A}.night()]`), ["city", true]);
  same("Subway is not offered as a view of its own", await ev(`VaultGraphViews.VIEWS.some(v => v.id === "subway")`), false);
  same("a saved Cyberpunk view opens City", await page.mount("cyberpunk", undefined, fresh), null);
  same("at night", await ev(`[${V}.view, ${A}.night()]`), ["city", true]);
  same("Cyberpunk is not offered as a view of its own", await ev(`VaultGraphViews.VIEWS.some(v => v.id === "cyberpunk")`), false);
  same("and a host can look its replacement up", await ev("VaultGraphViews.RETIRED.cyberpunk"), { view: "city", inputs: { night: true } });
  const corner = () => ev(`(async () => { const img = new Image(); img.src = ${V}.snapshot(); await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return [...x.getImageData(2, 2, 1, 1).data].slice(0, 3); })()`);
  const far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  same("the night city has no sky of its own", await ev(`${A}.sky()`), null);
  const bare = await corner(), dist = await ev(`${A}.back()`);

  // the sky: its glow follows the hour, stars only at night, and the open ground is never what the camera frames
  const sky = {};
  for (const hour of [12, 19, 23]) { same(`City mounts at ${hour}:00`, await page.mount("city", { hour }, fresh), null); await ev(`${A}.hold()`); await page.drawn(); sky[hour] = { ...(await ev(`${A}.sky()`)), px: await corner() }; }
  same("the sky knows its hour, and has stars only at night", [12, 19, 23].map(h => [sky[h].hour, sky[h].stars]), [[12, false], [19, false], [23, true]]);
  ok(far(sky[12].px, bare) > 4 && far(sky[12].px, sky[19].px) > 4, `the sky is drawn, and noon's is not dusk's (${sky[12].px} · ${sky[19].px} · no sky ${bare})`);
  // the stat line is written over it in the theme's muted ink: at least 3:1, as night_ink asks of every word
  const lum = d => { const [r, g, b] = d.map(n => n / 255).map(n => n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ink = await ev(`(() => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = getComputedStyle(document.querySelector(".vgv-stat")).color; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); })()`);
  const reads = p => (Math.max(lum(ink), lum(p)) + 0.05) / (Math.min(lum(ink), lum(p)) + 0.05);
  ok(reads(sky[12].px) >= 3 && reads(sky[19].px) >= 3, `the top line reads over the sky (${reads(sky[12].px).toFixed(2)} at noon, ${reads(sky[19].px).toFixed(2)} at dusk, ink ${ink})`);
  const cityDist = await ev(`${A}.back()`);
  ok(Math.abs(cityDist - dist) < dist * 0.15, `the ground is not framed: the camera stands where it does at night (${cityDist.toFixed(0)} · ${dist.toFixed(0)})`);
  await page.shot("city-night");

  // three towers side by side: their names stack, so none of the three is lost behind another
  const close = { ...all, nodes: Array.from({ length: 40 }, (_, i) => ({ ...all.nodes[0], id: `n${i}`, name: `Landmark number ${i}`, cluster: all.clusters[0].id, moc: false, person: false, ghost: false, isolated: false, inlinks: i < 3 ? 40 : 0 })), clusters: [all.clusters[0]], links: [], wanted: [] };
  same("a town with its tallest side by side mounts", await page.mount("city", undefined, close), null);
  await ev(`${A}.hold()`); await page.drawn();
  const hidden = await ev(`${A}.layout().landmarks.map(id => ${A}.layout().towers.find(t => t.n.id === id).n.name).filter(name => ![...document.querySelectorAll("div,button,span")].some(e => e.textContent === name && e.getClientRects().length))`);
  same("all three landmark names show", hidden, []);

  same("two notes mount", await page.mount("city", undefined, { ...all, nodes: all.nodes.slice(0, 2), links: [] }), null);
  ok((await text(".vgv-controls")).includes("City needs notes in topics, linked to one another."), "with too few notes it says what it needs");
  ok(await page.press("Open the graph"), "and offers the graph");
  // lit streets: the topics whose notes link to each other, on a vault where the answer is counted by hand
  const L2 = (source, target) => ({ source, target, kind: "link" });
  const linked = { ...data, nodes: [0, 1, 2].flatMap(c => Array.from({ length: 8 }, (_, i) => N(`r${c}-${i}`, { cluster: c, inlinks: i % 4 }))), clusters: [0, 1, 2].map(c => ({ id: c, name: `Topic ${c}`, label: `Topic ${c}`, size: 8 })),
    // topics 0 and 1: three links (r0-1 and r1-2 carry most) · 0 and 2: two · 1 and 2: one, too few for a street
    links: [L2("r0-1", "r1-2"), L2("r0-1", "r1-3"), L2("r0-4", "r1-2"), L2("r0-5", "r2-0"), L2("r2-0", "r0-6"), L2("r1-7", "r2-7"), L2("r0-2", "r0-3")] };
  const streets = () => ev(`${A}.streets()`), counted = list => list.map(r => [r.n, r.ends, r.shown, r.length > 1]);
  same("a linked town mounts at night", await page.mount("city", { night: true, quality: "full" }, linked), null);
  await ev(`${A}.hold()`); await page.drawn();
  same("a lit street joins each pair of topics with two links or more, from the note with most of them", counted(await streets()), [[3, ["r0-1", "r1-2"], true, true], [2, ["r0-5", "r2-0"], true, true]]);
  ok((await text(".vgv-legend")).includes("lit street = links between two topics"), "the legend says what a lit street is");
  await page.shot("city-routes-night");
  const route = await page.find("route");
  ok(!!route, "a lit street is on screen to click");
  if (route) {
    await ev("window.__opened = null"); await page.click(route); await page.drawn();
    const lit2 = (await streets()).filter(r => r.shown);
    same("a click on a street picks it and opens no note", [lit2.length, await ev("window.__opened")], [1, null]);
    ok((await ev("document.body.innerText")).includes("Street: "), "its name is on a chip");
    const ends = lit2[0].ends, seen2 = await ev("document.body.innerText");
    same("the note at each end is named", ends.filter(n => !seen2.includes(n)), []);
    await page.shot("city-route-picked");
    ok(await page.press("✕") || await ev(`(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.startsWith("Street: ")); if (b) b.click(); return !!b; })()`), "and the chip can be cleared");
    await page.drawn();
    same("after which every street is lit again", (await streets()).map(r => r.shown), [true, true]);
  }
  await ev(`${V}.update({ selected: "r2-0" })`); await page.drawn();
  same("picking a building leaves its topic's streets bright and dims the rest", (await streets()).map(r => r.bright), [false, true]);
  same("the same town by day", await page.mount("city", undefined, linked), null);
  await ev(`${A}.hold()`); await page.drawn();
  same("by day no street is lit until one is asked for", (await streets()).map(r => r.shown), [false, false]);
  ok(await page.press("Insights") || await page.press("How the notes relate to this view and how to improve them"), "the insights open");
  ok((await ev("document.body.innerText")).includes("Topic 0 and Topic 1 are the two topics most joined: 3 links"), "the insight names the two most joined topics and the count");
  ok(await page.press("Show street"), "and offers their street");
  await page.drawn();
  same("which lights that one alone", (await streets()).map(r => r.shown), [true, false]);
  await page.shot("city-route-day");
  same("a town with no links between topics has no streets to light", await page.mount("city", { night: true }, { ...linked, links: [L2("r0-2", "r0-3")] }), null);
  await ev(`${A}.hold()`); await page.drawn();
  same("and says nothing about them", [(await streets()).length, (await text(".vgv-legend")).includes("lit street")], [0, false]);

  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
