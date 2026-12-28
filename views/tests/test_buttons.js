// The buttons under every view: each answers the pointer (hover) and the press, and the view's next step is the one filled
// button, so there is never a question which to use.
//   node tests/test_buttons.js
import { checks, openDev, skip } from "./kit.js";
const NAME = "buttons", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev, send } = page, sleep = ms => new Promise(r => setTimeout(r, ms));
// the view's next step, by the words on the filled button
const MAIN = { slime: "Simulate", neural: "Slice", clock: "Triage", cas9: "Open Find and replace" };
// computed here, not taken from the frame: filled means the button's ground differs from the others'
const buttons = () => ev(`[...document.querySelectorAll(".vgv-controls button")].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); return { t: b.textContent, main: b.classList.contains("is-main"), ground: s.backgroundColor, off: b.disabled, x: r.left + r.width / 2, y: r.top + r.height / 2 }; })`);
const look = t => ev(`(() => { const s = getComputedStyle([...document.querySelectorAll(".vgv-controls button")].find(b => b.textContent === ${JSON.stringify(t)})); return s.filter + " " + s.transform; })()`);
const mouse = (type, p) => send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
try {
  const views = await ev(`VaultGraphViews.VIEWS.map(v => v.id)`);
  let seen = 0;
  for (const id of views) {
    if (await page.mount(id) !== null) { ok(false, `${id} mounts`); continue; }
    await page.drawn();
    const all = await buttons(), filled = all.filter(b => b.main);
    ok(filled.length <= 1, `${id}: at most one filled button (${filled.map(b => b.t).join(" | ")})`);
    if (filled.length) ok(all.filter(b => !b.main).every(b => b.ground !== filled[0].ground), `${id}: the filled one looks unlike the rest`);
    if (MAIN[id]) { same(`${id}: its next step is the filled button`, filled.map(b => b.t), [MAIN[id]]); seen++; }
    const b = all.find(x => !x.off);
    if (!b) continue;
    await mouse("mouseMoved", { x: 1, y: 1 }); await sleep(200);
    const rest = await look(b.t);
    await mouse("mouseMoved", b); await sleep(200);
    const over = await look(b.t);
    await mouse("mousePressed", b); await sleep(200);
    const down = await look(b.t);
    await mouse("mouseMoved", { x: 1, y: 1 }); await mouse("mouseReleased", { x: 1, y: 1 });   // let go elsewhere: nothing is run
    ok(over !== rest, `${id}: the button under the pointer changes (${b.t})`);
    ok(down !== over, `${id}: and changes again as it is pressed`);
  }
  same("every view with a named next step was looked at", seen, Object.keys(MAIN).length);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, "the test itself failed: " + e.message); } finally { await page.close(); }
done();
