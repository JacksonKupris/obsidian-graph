// Someone who has never seen a view can tell what it is for: one sentence on the picture says what they can find here, the help card
// opens with the same sentence, and neither the key nor the line above the buttons uses a word only the view's author would know.
//   node tests/test_goals.js
import { checks, openDev, skip } from "./kit.js";
const NAME = "goals", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page;
// words from each view's own science or drawing that say nothing about a note
const JARGON = /\b(nucleus|cones?|nodal|modes?|hot leg|cold leg|vessel|strut|spoke|base pair|guide|pier|sag|producers?|swings?|oat|flow|gravity well)\b/i;
const seen = sel => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e && e.offsetParent ? e.innerText.trim() : ""; })()`);
try {
  const views = await ev(`window.__views.lib.VIEWS.map(v => ({ id: v.id, goal: v.goal || "" }))`);
  ok(views.length >= 14, `the library's views are listed (${views.length})`);
  same("no two views say the same thing", new Set(views.map(v => v.goal)).size, views.length);
  for (const { id, goal } of views) {
    ok(/^(See|Find|Look) .+\.$/.test(goal) && goal.length <= 95, `${id}: says what a person can do with it, in one short sentence (${goal})`);
    if (await page.mount(id) !== null) { ok(false, `${id} mounts`); continue; }
    await page.drawn();
    same(`${id}: that sentence is on the picture`, await seen(".vgv-line"), goal);
    const key = await ev(`[...document.querySelectorAll(".vgv-legend > span")].map(s => s.innerText)`), hint = await ev(`(() => { const c = document.querySelector(".vgv-controls"), d = c && [...c.children].find(e => e.tagName === "DIV" && !e.querySelector("button")); return d ? d.innerText : ""; })()`);
    ok(key.length > 0, `${id}: it has a key`);
    for (const text of [goal, hint, ...key]) ok(!JARGON.test(text), `${id}: everyday words only (${text})`);
    ok(await page.press("How the notes relate to this view and how to improve them"), `${id}: "What is this?" is there to press`);
    ok((await seen(".vgv-insights")).startsWith(goal), `${id}: the card opens with what the view is for`);
  }
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, "the test itself failed: " + e.message); } finally { await page.close(); }
done();
