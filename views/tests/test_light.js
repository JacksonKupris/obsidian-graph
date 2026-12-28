// Lighting notes, for a search: every view glows the notes it is given and dims the rest, and putting the lights out
// gives the picture back. Real dev page, every view.
//   node tests/test_light.js
import { checks, openDev, skip } from "./kit.js";
const NAME = "light", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views";
const light = async ids => { await ev(`${V}.light(${JSON.stringify(ids)})`); await page.drawn(); };
// the glows on screen, by their middles (page coordinates of the view's overlay), and how faded the drawing is
const glows = () => ev(`[...document.querySelectorAll("#host .vgv-lit")].filter(e => e.style.display !== "none").map(e => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, id: e.dataset.note }; })`);
const faded = () => ev(`document.querySelector("#host canvas").style.filter`);
try {
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const views = await ev("VaultGraphViews.VIEWS.map(v => v.id)");
  ok(views.length >= 14, `every view is asked (${views.length})`);
  const all = await ev("window.__DATA.nodes.map(n => n.id)");
  for (const view of views) {
    await page.mount(view); await page.drawn();
    same(`${view}: no lights until asked`, [(await glows()).length, await faded()], [0, ""]);
    await light(all);
    const every = await glows();
    ok(every.length > 4, `${view}: lighting every note glows the ones it draws (${every.length})`);
    ok(/^brightness\(0\.\d+\)$/.test(await faded()), `${view}: the rest is dimmed (${await faded()})`);
    ok(every.every(g => g.w >= 12), `${view}: each glow is big enough to see`);
    // one note: a glow sits on it, and most others go out
    const at = await ev(`(() => { const h = ${V}, c = document.querySelector("#host canvas").getBoundingClientRect(); for (const n of window.__DATA.nodes) { const p = h.where(n.id); if (p && p.x > 20 && p.y > 20 && p.x < c.width - 20 && p.y < c.height - 20) return { id: n.id, x: p.x + c.left, y: p.y + c.top }; } return null; })()`);
    // the Heat clock draws topics and days, not notes: there one note lights its topic's loops and no others
    const loops = view === "clock";
    ok(!!at !== loops, `${view}: ${loops ? "has no place for a single note" : "a note is on screen to light"}`);
    const some = at ? at.id : await ev("window.__DATA.nodes.find(n => n.tasks > 0).id");
    await light([some]);
    const one = await glows();
    ok(one.length > 0 && one.length < every.length, `${view}: one note lights fewer than all (${one.length} of ${every.length})`);
    if (at) ok(one.some(g => Math.hypot(g.x - at.x, g.y - at.y) < 6), `${view}: a glow sits on the lit note (${JSON.stringify(one.slice(0, 3))})`);
    await light(["no/such note.md"]);
    same(`${view}: a note it doesn't draw lights nothing and dims nothing`, [(await glows()).length, await faded()], [0, ""]);
    await light(all); await light(null);
    same(`${view}: the lights go out`, [(await glows()).length, await faded()], [0, ""]);
  }
  same("no errors on the page", await page.errors(), []);
} catch (e) { ok(false, "threw: " + (e && e.stack || e)); }
await page.close(); done();
