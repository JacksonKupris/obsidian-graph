// Legend and Insights on a phone-sized page: each maths view names its colours, the Insights button opens a card that says how the
// notes relate to the formula, every insight has a working action, and the legend and card never lie over the buttons or the pane's edge.
//   node tests/test_explain.js
import { checks, openDev, skip } from "./kit.js";
const NAME = "explain", { ok, same, done } = checks(NAME);
const page = await openDev({ mobile: true });
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views";
const rect = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })()`);
try {
  for (const view of ["loadpaths", "modes", "slime"]) {
    same(`${view} mounts`, await page.mount(view), null);
    await ev(`${V}.api.hold && ${V}.api.hold(0.25)`); await page.drawn();
    const legend = await ev(`[...document.querySelectorAll(".vgv-legend > span")].map(s => s.innerText)`);
    ok(legend.length >= 3, `${view}: the legend names its colours (${legend.join(" | ")})`);
    // on a phone the key is folded behind a Key button; the fit is judged with it open
    await ev(`(() => { const k = document.querySelector(".vgv-key"); if (k && k.offsetParent) k.click(); })()`);
    const lr = await rect(".vgv-legend"), W = await ev("innerWidth");
    ok(lr && lr.l >= 0 && lr.r <= W, `${view}: the legend fits the pane (${JSON.stringify(lr)})`);
    // a stat line that wraps (a long one, or wider fonts on another computer) moves the legend down, never under it
    const was = await ev(`document.querySelector(".vgv-stat").textContent`);
    await ev(`document.querySelector(".vgv-stat").textContent = "mean level 2.2 · top 3.4 · ".repeat(5)`);
    const sr = await rect(".vgv-stat"), under = await rect(".vgv-legend");
    ok(sr && under && sr.b - sr.t > 24 && under.t >= sr.b, `${view}: the legend sits below a two-line stat (stat ends ${sr && sr.b}, legend starts ${under && under.t})`);
    await ev(`document.querySelector(".vgv-stat").textContent = ${JSON.stringify(was)}`);
    ok(await page.press("How the notes relate to this view and how to improve them"), `${view}: the Insights button is there to press`);
    await page.shot("explain-" + view);
    const card = await ev(`(document.querySelector(".vgv-insights") || {}).innerText || ""`);
    ok(/^(See|Find) .+\.\s+Picture your notes as/.test(card), `${view}: the card starts with what the view is for, then a plain-words picture`);
    ok(card.length > 150, `${view}: the card says how the notes relate to the formula (${card.length} characters)`);
    const cr = await rect(".vgv-insights"), bar = await rect(".vgv-controls");
    ok(cr && cr.l >= 0 && cr.r <= W && cr.t >= 0, `${view}: the card fits the pane`);
    ok(cr && bar && cr.b <= bar.t + 1, `${view}: and ends above the buttons (card ${cr && cr.b}, buttons ${bar && bar.t})`);
    for (const head of ["What the marks mean", "What you can do", "What to do next", "How it is worked out"]) ok(card.toUpperCase().includes(head.toUpperCase()), `${view}: the card has a part headed ${head}`);
    ok(/Drag/.test(card) && /zoom/.test(card), `${view}: it says how to move the picture`);
    for (const name of await ev(`[...document.querySelectorAll(".vgv-controls button")].map(b => b.innerText.trim()).filter(t => t !== "Close")`)) ok(card.includes(name + ":"), `${view}: it says what the ${name} button does`);
    for (const key of legend) if (view === "slime") ok(!/oat|flow|hub/i.test(key), `slime: the key uses everyday words (${key})`);
    const rows = await ev(`[...document.querySelectorAll(".vgv-insights button")].length`);
    ok(rows >= 2, `${view}: its insights carry actions (${rows})`);
    await ev("window.__opened = null");
    const count = await ev(`document.querySelectorAll(".vgv-insights button").length`);
    for (let k = 0; k < count; k++) { await ev(`document.querySelectorAll(".vgv-insights button")[${k}] && document.querySelectorAll(".vgv-insights button")[${k}].click()`); await page.drawn(); }
    const opened = await ev("window.__opened"), ids = await ev(`${V}.api.ids ? ${V}.api.ids() : ${V}.api.notes()`);
    ok(ids.includes(opened), `${view}: an insight opens a real note (${opened})`);
    ok(await page.press("Close the insights") && !(await rect(".vgv-insights")), `${view}: Close puts the card away`);
  }
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, "the test itself failed: " + e.message); } finally { await page.close(); }
done();
