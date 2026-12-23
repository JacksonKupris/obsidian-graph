// The real dev page (dist/dev.html) in headless Chrome, on the City view: it draws, a click on a note reaches the
// host's onOpen, a drag and a click on nothing don't, bad data is refused, dispose cleans up, and the benchmark
// returns a result. Without Chrome on this computer the test is skipped and says so; on CI a missing Chrome is a
// failure (cdp.cjs).
//   node tests/test_page.js [--shots dir]
import { GLOBAL } from "../build.js";
import { checks, openDev, skip } from "./kit.js";

const NAME = "dev page", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) skip(NAME);
const { ev } = page, V = "window.__views";

try {
  same("the page started without an error", await ev("window.__error || null"), null);
  // the first test scene, every note as a sphere, is gone: no host can ask for it, and a host that names no view gets City
  same("there is no Notes view", await ev(`${GLOBAL}.VIEWS.filter(v => v.id === "bodies" || v.name === "Notes").length`), 0);
  same("a host that names no view gets City", await ev(`(() => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0"; document.body.appendChild(d); const v = ${GLOBAL}.mountViews(d, { data: window.__DATA, onOpen() {}, onAction() {} }); const id = v.view; v.dispose(); d.remove(); return id; })()`), "city");
  ok((await ev("window.__DATA.nodes.length")) > 10, "the page has the sample data");
  same("the City view mounts", await page.mount("city"), null);
  same("the view says which it is", await ev(`${V}.view`), "city");

  // a failure's line goes away once another view mounts, so it never sits over a view that works
  ok(!!(await page.mount("no-such-view")), "an unknown view fails");
  ok((await ev(`document.getElementById("said").textContent`)).startsWith("Failed"), "the page says it failed");
  await page.mount("city");
  same("the failure line is gone after a good mount", await ev(`document.getElementById("said").textContent`), "");

  // browsers keep about 16 3D canvases and drop the oldest, so a closed view gives its own back at once
  const was = `(window.__was = [...document.querySelectorAll("canvas")].map(c => c.getContext("webgl2")).filter(g => g && !g.isContextLost()), window.__was.length)`;
  same("one view, one 3D canvas", await ev(was), 1);
  await page.mount("loadpaths");
  same("a closed view gives its 3D canvas back", await ev("window.__was.map(g => g.isContextLost())"), [true]);
  await page.mount("city");

  // views whose extra input is made for the sample graph, so a run on other data can't draw them (npm run look3d)
  same("the page lists the views that need their own input", await ev("Object.keys(window.__needs || {}).sort().join()"), "foodweb,genome,neural,subway,weather");
  for (const [view, need] of Object.entries(await ev("window.__needs || {}"))) ok(await ev(`!!window.${need.global}`), `${view}: the page has its ${need.input}`);

  // it draws: many pixels that are not the background, in more than one colour
  const pic = await page.pixels();
  ok(pic.w > 300 && pic.h > 300, `the canvas fills the page (${pic.w} x ${pic.h})`);
  ok(pic.lit > 2000, `notes are drawn (${pic.lit} pixels differ from the background)`);
  ok(pic.colours > 3, `topics have their own colours (${pic.colours} colour groups)`);
  await page.shot("city");

  // what is under each point of a grid
  const grid = await page.grid(12), hits = grid.filter(p => p.key && p.key.kind === "note"), empty = grid.find(p => !p.key);
  ok(hits.length > 20 && new Set(hits.map(h => h.key.id)).size > 5, `notes can be picked (${hits.length} grid points on ${new Set(hits.map(h => h.key.id)).size} notes)`);
  ok(!!empty, "there is empty space to click");
  const hit = hits[hits.length >> 1];
  same("noteAt gives the same note as keyAt", await ev(`${V}.noteAt(${hit.x}, ${hit.y})`), hit.key.id);
  ok(await ev(`window.__DATA.nodes.some(n => n.id === ${JSON.stringify(hit.key.id)})`), "the picked id is a note in the data");

  await page.click(empty);
  same("a click on empty space opens nothing", await ev("window.__opened || null"), null);

  await page.drag(hit, { x: hit.x + 120, y: hit.y + 40 });
  same("a drag turns the view and opens nothing", await ev("window.__opened || null"), null);
  ok((await ev(`${V}.noteAt(${hit.x}, ${hit.y})`)) !== hit.key.id, "the drag turned the view (another note, or none, is under the same point)");

  // a real click, at a point found again after the turn
  const target = await page.find("note");
  ok(!!target, "a note is still on screen after the turn");
  if (target) {
    await page.click(target);
    same("a click on a note calls onOpen with that note's id", await ev("window.__opened"), target.id);
    same("the page shows what was opened", await ev("document.body.innerText.includes('Open: ' + window.__opened)"), true);
  }

  // refusals: the host is told what is wrong instead of getting a blank canvas
  ok((await page.refused("{ data: {}, onOpen() {} }")).includes("data.nodes should be array"), "data without notes is refused, and the message says why");
  ok((await page.refused("{ data: window.__DATA }")).includes("onOpen is required"), "a host without onOpen is refused");

  // dispose takes the canvas and the frame out again
  same("dispose removes the canvas and the frame", await ev(`(() => { const d = document.createElement("div"); document.body.appendChild(d); const v = ${GLOBAL}.mountViews(d, { data: window.__DATA, onOpen() {}, onAction() {} }); const had = [d.querySelectorAll("canvas").length, d.querySelectorAll(".vgv-frame").length]; v.dispose(); return [had, d.querySelectorAll("canvas").length, d.querySelectorAll(".vgv-frame").length, d.childNodes.length]; })()`), [[1, 1], 0, 0, 0]);

  // the benchmark runs and reports (a short run: this checks it works, not how fast this computer is)
  const el = "document.createElement('div')";
  const b = await ev(`(async () => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0"; document.body.appendChild(d); try { return await ${GLOBAL}.bench({ host: d, detail: "medium", pbr: true, warmup: 300, run: 3000 }); } catch (e) { return { error: e.message }; } })()`);
  same("the benchmark ran", b.error || null, null);
  ok(b.atoms > 11000, `the benchmark draws the Cas9 model (${b.atoms} atoms)`);
  same("a sphere an atom: 80 triangles each at medium", b.triangles, b.atoms * 80);
  ok(b.fps > 0 && b.frames > 0 && b.worstMs > 0, `the benchmark measured frames (${b.fps} fps over ${b.frames} frames)`);
  // no time left after the first frame, as on a very slow computer
  const slow = await ev(`(async () => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0"; document.body.appendChild(d); try { return await ${GLOBAL}.bench({ host: d, detail: "medium", pbr: true, warmup: 0, run: 0 }); } catch (e) { return { error: e.message }; } })()`);
  ok(slow.frames > 0 && slow.fps > 0, `a benchmark that runs out of time still measures a frame (${slow.fps} fps over ${slow.frames})`);
  ok(typeof b.gpu === "string" && b.gpu.length > 0, "the benchmark names the GPU");
  same("a bad detail is rejected with the choices", await ev(`${GLOBAL}.bench({ host: ${el}, detail: "ultra" }).then(() => "no error", e => e.message)`), "bench: detail is one of low, medium, high");
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
