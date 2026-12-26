// Black hole, in the library: where each note circles and where light goes (known answers), then the real dev page in headless
// Chrome: drawn, a real click on a light opens its note, and Tour does what it says.
//   node tests/test_blackhole.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { blackHoleLayout, trace, turned, MOST } from "../src/scenes/blackhole.js";

const NAME = "blackhole", { ok, same, done } = checks(NAME);
const N = (id, extra) => ({ id, name: id, cluster: 0, inlinks: 0, age: 1, ...extra });
const L = blackHoleLayout({ nodes: [N("old", { age: 90 }), N("new", { age: 0 }), N("mid", { age: 9, inlinks: 9 }), N("p", { person: true, age: 0 })] });
same("people are left out, newest first", L.notes.map(n => n.id), ["new", "mid", "old"]);
ok(L.notes[0].r < L.notes[1].r && L.notes[1].r < L.notes[2].r, "the newer a note, the nearer the hole");
ok(L.notes[1].size > L.notes[0].size, "a note others link to is a wider light");
const many = blackHoleLayout({ nodes: Array.from({ length: MOST + 50 }, (_, i) => N("n" + i, { age: i })) });
same("the disc holds its limit and counts every note", [many.notes.length, many.total], [MOST, MOST + 50]);
ok(turned(L.notes[0], 10) - L.notes[0].angle > turned(L.notes[2], 10) - L.notes[2].angle, "gas nearer the hole goes round faster");
// light passing closer than 3*sqrt(3)/2 horizon radii falls in; a little further out it escapes, bent
const past = b => trace([b, 0.001, 40], [0, 0, -1]);
same("light passing inside 2.6 falls in, outside it gets away", [past(2.4).fell, past(2.8).fell], [true, false]);
ok(past(6).way[0] < -0.1 && trace([6, 0.001, 40], [0, 0, -1], 0).way[0] === 0, "gravity bends it toward the hole, and not with bending off");

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("the Black hole mounts", await page.mount("blackhole"), null);
  await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 20000 && pic.colours > 10, `the black hole is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/notes?, newest nearest the hole$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  await page.shot("blackhole");
  const off = await ev(`(() => { const p = ${V}.pageAt([0, 0, 0]), b = document.querySelector("#host canvas").getBoundingClientRect(); return Math.abs(p.x - b.left - b.width / 2); })()`);
  ok(off < 2, `the hole stands in the middle of the picture (${off.toFixed(0)} px off)`);
  const note = await page.find("note");
  ok(!!note, "a light is found on screen by following the light's bent path");
  if (note) { await page.click(note); same("a click on it opens the note", await ev("window.__opened"), note.id); }
  const press = label => ev(`[...document.querySelectorAll("button")].find(b => b.textContent.startsWith(${JSON.stringify(label)})).click()`);
  same("no switch that only shows off the physics", await ev(`[...document.querySelectorAll("button")].filter(b => /light|brighter/i.test(b.textContent)).length`), 0);
  await page.drawn(); await page.shot("blackhole-flat");
  same("it mounts moving", await page.mount("blackhole", undefined, undefined, { motion: true }), null);
  const before = await ev(`${V}.turn()`);
  // a time-lapse: a note not written yet has no light and can't be pressed
  const one = (await page.find("note")).id;
  await ev(`${V}.hide([${JSON.stringify(one)}])`);
  same("a hidden note's light can't be pressed", (await page.find("note", one)) || null, null);
  same("nor is it painted", await ev(`${A}.lit().includes(${JSON.stringify(one)})`), false);
  await ev(`${V}.hide(null)`);
  same("and it comes back", await ev(`${A}.lit().includes(${JSON.stringify(one)})`), true);
  await press("Tour"); await page.waitFor(`${V}.turn().yaw > ${before.yaw + 0.1}`, 30000);
  const touring = await ev(`${V}.turn()`);
  ok(touring.yaw - before.yaw > 0.1 && touring.dist < before.dist, `the tour swings round and comes closer (yaw ${touring.yaw.toFixed(2)}, distance ${touring.dist.toFixed(0)})`);
  // a vault has notes in no topic (cluster -1): they are lights too
  same("it mounts with a note in no topic", await page.mount("blackhole", undefined, await ev("({ ...window.__DATA, nodes: window.__DATA.nodes.map(n => ({ ...n, cluster: -1 })) })")), null);
  same("no errors", await page.errors(), []);
} finally { await page.close(); }
done();
