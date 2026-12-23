// A topic has one name everywhere: its map's name when it has one (label), else the words found in its notes (name).
// Every view is drawn with topics that have both, and none may show the raw words: not in its text, its button titles, its
// drawn labels or what a press on the picture finds. Found on the real vault, 2026-12-23: Neural, the Heat clock and Before and
// after a note named the same topic differently from the City, the Reactor and the Graph.
//   node tests/test_topic_names.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "topic names", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page;
try {
  await ev(`(() => { window.__drawn = []; const P = CanvasRenderingContext2D.prototype, real = P.fillText; P.fillText = function (t, ...rest) { window.__drawn.push(String(t)); return real.call(this, t, ...rest); }; })()`);
  const sample = await ev("window.__DATA");
  const data = { ...sample, clusters: sample.clusters.map((c, i) => ({ ...c, name: `rawwords${i}`, label: `Shown ${i}` })) };
  const views = await ev("VaultGraphViews.VIEWS.map(v => v.id)"), showing = [];
  ok(views.length > 10, `the library lists its views (${views.length})`);
  for (const id of views) {
    await ev("window.__drawn.length = 0");
    same(`${id} mounts`, await page.mount(id, undefined, data), null);
    await page.drawn();
    const found = JSON.stringify(await page.grid(8));
    const seen = (await ev(`[document.body.innerText, ...[...document.querySelectorAll("[title],[aria-label]")].map(e => e.title + " " + (e.getAttribute("aria-label") || "")), ...window.__drawn].join(" | ")`)) + found;
    same(`${id} never shows a topic's raw words`, [...new Set(seen.match(/rawwords[0-9]+/gi) || [])], []);
    if (/Shown [0-9]/.test(seen)) showing.push(id);
  }
  for (const id of ["neural", "clock", "cones", "reactor", "city"]) ok(showing.includes(id), `${id} names its topics (without that the check above can't fail); seen in ${showing.join(", ")}`);
} catch (e) { ok(false, "crashed: " + e.message); }
await page.close(); done();
