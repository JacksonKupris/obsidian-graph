// Reef in headless Chrome: it is drawn, a real click on a part opens it, Back climbs out, the notes go in and come out,
// and it stands up with no links or notes at all.
//   node tests/test_reef.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";

const NAME = "reef", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("the Reef mounts", await page.mount("reef"), null);
  await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 2000, `the reef is drawn (${pic.lit} pixels)`);
  same("it opens on the whole reef", await ev(`${A}.path()`), ["Reef"]);
  ok((await text(".vgv-stat")).startsWith("Reef · "), `the stat line: ${await text(".vgv-stat")}`);
  await page.shot("reef");
  const at = await page.find("part", "0");
  ok(!!at, "a colony is on screen to click");
  if (at) { await page.click(at); same("a click opens the part", await ev(`${A}.path()`), ["Reef", "Colony"]); }
  for (let i = 0; i < 4; i++) await ev(`${A}.open(${i === 3 ? 1 : 0})`);
  await page.drawn();
  same("down to the atoms", await ev(`${A}.path()`), ["Reef", "Colony", "Polyp", "Aragonite crystal", "Calcium carbonate", "Carbonate ion"]);
  await page.shot("reef-ion");
  ok(await page.press("Back to the whole this is part of"), "Back is offered");
  same("and climbs out one level", (await ev(`${A}.path()`)).length, 5);
  ok(await page.press("Put your topics in as colonies and your notes as polyps"), "the notes can be put in");
  await page.drawn();
  await ev(`${A}.open(0)`); await ev(`${A}.open(0)`); await page.drawn();
  ok(!!(await ev("window.__opened")), "opening a note's polyp opens the note");
  same("its path ends at the note", (await ev(`${A}.path()`)).length, 3);
  await page.shot("reef-notes");
  same("it needs no notes at all", await page.mount("reef", undefined, { nodes: [], links: [], clusters: [], wanted: [] }), null);
  await page.drawn();
  ok((await page.pixels()).lit > 2000 && !(await text(".vgv")).includes("Show my notes"), "drawn, with nothing to switch on");
} finally { await page.close(); }
done();
