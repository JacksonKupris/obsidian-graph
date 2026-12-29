// Every view that draws a point per note names the ones in the middle once zoomed in: none from the opening distance, a
// few that cover nothing when close, pressing one opens its note, and they go on the way back out.
//   node tests/test_names_zoom.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "names on zoom", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) skip(NAME, "no browser");
const { ev } = page;
const shown = () => ev(`[...document.querySelectorAll(".vgv-name")].filter(n => n.style.display !== "none").map(n => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })`);
const wheel = by => ev(`{ const c = document.querySelector("#host canvas"), r = c.getBoundingClientRect(); for (let i = 0; i < 12; i++) c.dispatchEvent(new WheelEvent("wheel", { deltaY: ${by}, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })); }`);

for (const view of ["foodweb", "neural", "city", "weather", "genome", "cones"]) {
  same(`${view}: mounts`, await page.mount(view), null); await page.drawn();
  same(`${view}: no note names from the opening distance`, (await shown()).length, 0);
  await wheel(-120); await page.drawn(); await page.drawn();
  const near = await shown();
  ok(near.length > 0 && near.length <= 12, `${view}: zooming in names the notes in the middle (${near.length})`);
  ok(near.every((a, i) => near.every((b, j) => i === j || a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1)), `${view}: and no name covers another`);
  await ev(`window.__opened = null; document.querySelector(".vgv-name:not([style*='display: none'])")?.click()`);
  if (near.length) ok(await ev("window.__opened !== null"), `${view}: pressing a name opens that note`);
  await wheel(120); await wheel(120); await page.drawn();
  same(`${view}: and they go when zoomed back out`, (await shown()).length, 0);
}
await page.close();
done();
