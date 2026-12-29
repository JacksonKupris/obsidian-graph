// A note picked in the host (Search, a link, a report's Show) is found in every view: the screen names it.   node tests/test_find_note.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "find a note", { ok, done } = checks(NAME);
const page = await openDev();
if (!page) skip(NAME, "no browser");
const { ev } = page;
const views = await ev(`VaultGraphViews.VIEWS.map(v => v.id)`);
// a spread of notes: busy, middling and quiet ones
const picks = await ev(`(() => { const L = [...window.__DATA.nodes].sort((a, b) => ((b.inlinks || 0) + (b.outlinks || 0)) - ((a.inlinks || 0) + (a.outlinks || 0))); return [0, .25, .5, .75].map(q => L[Math.floor(q * L.length)]).map(n => ({ id: n.id, name: n.name })); })()`);
ok(picks.length === 4, "notes to look for");
const said = () => ev(`document.getElementById("host").innerText`);
let tried = 0;
for (const view of views) {
  const missed = [];
  for (const n of picks) {
    if (await page.mount(view)) break;
    await page.drawn();
    await ev(`window.__views.update({ selected: ${JSON.stringify(n.id)} })`); await page.drawn();
    tried++;
    if (!(await said()).includes(n.name)) missed.push(n.name);
  }
  ok(!missed.length, `${view}: a picked note is named on screen (not: ${missed.join(", ")})`);
}
// the tag opens its note, and goes when nothing is picked
const tag = `[...document.querySelectorAll(".vgv-found")].filter(e => e.style.display !== "none")`;
await page.mount("blackhole"); await page.drawn();
await ev(`window.__views.update({ selected: ${JSON.stringify(picks[2].id)} })`); await page.drawn();
ok((await ev(`${tag}.length`)) === 1, "one tag for the picked note");
await ev(`${tag}.forEach(e => e.click())`);
ok((await ev(`window.__opened`)) === picks[2].id, "the tag opens its note");
await ev(`window.__views.update({ selected: null })`); await page.drawn();
ok((await ev(`${tag}.length`)) === 0, "no tag once nothing is picked");
ok(tried >= views.length * 2, `views were tried (${tried})`);
await page.close();
done();
