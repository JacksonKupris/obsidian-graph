// Someone who has never seen a view can tell what it is for: the help card says what they can find here in one sentence (it does
// not also hang over the picture), and neither the key nor the line above the buttons uses a word only the view's author would know.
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
  const views = await ev(`VaultGraphViews.VIEWS.map(v => ({ id: v.id, goal: v.goal || "" }))`);
  ok(views.length >= 14, `the library's views are listed (${views.length})`);
  same("no two views say the same thing", new Set(views.map(v => v.goal)).size, views.length);
  for (const { id, goal } of views) {
    ok(/^(See|Find|Look) .+\.$/.test(goal) && goal.length <= 95, `${id}: says what a person can do with it, in one short sentence (${goal})`);
    if (await page.mount(id) !== null) { ok(false, `${id} mounts`); continue; }
    await page.drawn();
    ok(!(await ev(`document.querySelector(".vgv-frame").innerText.includes(${JSON.stringify(goal)})`)), `${id}: the sentence does not hang over the picture`);
    const key = await ev(`[...document.querySelectorAll(".vgv-legend > span")].map(s => s.textContent)`), hint = await ev(`(() => { const c = document.querySelector(".vgv-controls"), d = c && [...c.children].find(e => e.tagName === "DIV" && !e.querySelector("button")); return d ? d.innerText : ""; })()`);
    ok(key.length > 0, `${id}: it has a key`);
    // an entry names the mark a person sees, then what it means: "one group" beside a dot said neither (Jackson, 2026-12-23). Neural's topic names are the only bare ones.
    const topics = id === "neural" ? await ev(`(window.__FOLD, __DATA.clusters.map(c => c.label || c.name))`) : [];
    const bare = key.filter(k => !/^.{2,45} = .{2,}$/.test(k) && !topics.some(t => t.startsWith(k.replace("…", "").trim())));
    same(`${id}: each entry reads "what you see = what it means"`, bare, []);
    for (const k of key) ok(!/stale|rests? on|relied on/i.test(k), `${id}: the key says what a word like stale means (${k})`);
    // the key is part of "What is this?": no button of its own, nothing over the picture until asked
    const shown = () => ev(`[...document.querySelectorAll(".vgv-legend > span")].filter(e => e.offsetParent && !e.classList.contains("vgv-mark")).length`);
    same(`${id}: no key over the picture until asked`, await shown(), 0);
    ok(!(await ev(`!!document.querySelector(".vgv-key")`)), `${id}: there is no separate Key button`);
    await ev(`document.querySelector('button[title^="How the notes"]').click()`);
    same(`${id}: "What is this?" shows the whole key`, await shown(), key.length);
    ok(await ev(`!!document.querySelector(".vgv-insights .vgv-legend")`), `${id}: inside its card`);
    await ev(`document.querySelector('button[title="Close the insights"]').click()`); same(`${id}: and closing puts it away`, await shown(), 0);
    for (const text of [goal, hint, ...key]) ok(!JARGON.test(text), `${id}: everyday words only (${text})`);
    ok(await page.press("How the notes relate to this view and how to improve them"), `${id}: "What is this?" is there to press`);
    ok((await seen(".vgv-insights")).startsWith(goal), `${id}: the card opens with what the view is for`);
    // what to do next comes before the explanations: its first button is on screen as the card opens, also where letters are wider (Linux)
    const first = await ev(`(() => { const c = document.querySelector(".vgv-insights"); c.style.letterSpacing = "0.06em"; const b = c.querySelector("button"); if (!b) return null;
      const r = b.getBoundingClientRect(), box = c.getBoundingClientRect(); return { label: b.innerText, below: Math.max(0, Math.round(r.bottom - box.bottom)) }; })()`);
    ok(first && first.below === 0, `${id}: the first suggestion shows without scrolling (${JSON.stringify(first)})`);
  }
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, "the test itself failed: " + e.message); } finally { await page.close(); }
done();
