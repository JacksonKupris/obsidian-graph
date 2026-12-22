// Leaving notes out of the picture, for a time-lapse: a hidden note is not drawn, named or picked, what stays doesn't move, and
// showing all of them again is the picture as it was. Real dev page, every view that says it can.
//   node tests/test_hide.js
import { checks, openDev, skip } from "./kit.js";
const NAME = "hide", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async () => { await page.drawn(); return ev(`${V}.snapshot()`); };
const hide = async ids => { await ev(`${V}.hide(${JSON.stringify(ids)})`); await page.drawn(); };
const where = ids => ev(`Object.fromEntries(${JSON.stringify(ids)}.map(id => [id, ${V}.where(id)]))`);
const names = () => ev(`[...document.querySelectorAll("#host .vgv-labels > *")].filter(e => e.title.startsWith("Open ") && e.offsetParent && e.style.visibility !== "hidden").map(e => e.textContent)`);
// (a district's sign may carry the same words as a note: only names that open the note count)
// how many pixels of two pictures differ
const differ = (a, b) => ev(`(async () => { const read = async s => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  const [p, q] = [await read(${JSON.stringify(a)}), await read(${JSON.stringify(b)})]; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) n++; return n; })()`);
try {
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });   // no traffic, no growing mould: two pictures can be compared
  const list = await ev("VaultGraphViews.VIEWS.map(v => ({ id: v.id, time: v.time }))"), views = list.filter(v => v.time).map(v => v.id);
  ok(views.length >= 10, `ten views can leave notes out (${views.join(", ")})`);
  for (const v of list.filter(v => !v.time)) { await page.mount(v.id); same(`${v.id}: can't, and says nothing about it`, await ev(`${V}.hide(["x"]) === undefined`), true); }
  for (const view of views) {
    await page.mount(view); await page.drawn();
    const all = await ev("window.__DATA.nodes.map(n => n.id)"), at = await where(all), shown = all.filter(id => at[id]);
    ok(shown.length > 4, `${view}: draws notes (${shown.length})`);
    const whole = await shot(), box = await ev(`JSON.stringify(${V}.extent ? ${V}.extent() : null)`);
    same(`${view}: the picture is steady before anything is hidden`, await differ(whole, await shot()), 0);
    const away = shown.filter((_, i) => i % 2), stay = shown.filter((_, i) => !(i % 2));
    await hide(away);
    const half = await shot(), now = await where(shown), gone = away.filter(id => !now[id]);
    ok(gone.length >= away.length - 1, `${view}: a hidden note is nowhere (${away.length - gone.length} of ${away.length} still there; only the note a view is about may stay)`);
    same(`${view}: the others stay where they were`, stay.filter(id => JSON.stringify(now[id]) !== JSON.stringify(at[id])), []);
    same(`${view}: the room they are framed in is the same`, await ev(`JSON.stringify(${V}.extent ? ${V}.extent() : null)`), box);
    ok(await differ(whole, half) > 20, `${view}: the picture shows fewer`);
    const picked = (await page.grid(14)).filter(p => p.key && gone.includes(p.key.id)).map(p => p.key.id);
    same(`${view}: nothing hidden can be picked`, picked, []);
    const named = await names(), called = new Map(await ev("window.__DATA.nodes.map(n => [n.id, n.name])"));
    same(`${view}: nor is it named`, gone.map(id => called.get(id)).filter(n => n.length > 3 && named.includes(n)), []);
    // everything but one: what is left is drawn, and the picture without it is another
    await hide(shown.slice(1)); const one = await shot(); await hide(shown); const none = await shot();
    ok(await differ(one, none) > 0 || !gone.includes(shown[1]) || (await where([shown[0]]))[shown[0]], `${view}: a single note makes a difference`);
    await hide(null);
    same(`${view}: showing them all is the first picture again`, await differ(whole, await shot()), 0);
  }
  await page.send("Emulation.setEmulatedMedia", { features: [] });
  // with motion on, a note that comes back grows into place and then rests
  await ev(`window.__rig = view => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:500px;height:400px"; document.body.appendChild(el);
    window.__m = VaultGraphViews.mountViews(el, { view, data: window.__DATA, motion: true, onOpen() {}, onAction() {} }); window.__el = el; return window.__m.view; }`);
  await ev(`window.__rig("loadpaths"); window.__m.hide(window.__DATA.nodes.map(n => n.id))`); await sleep(400);
  const empty = await ev("window.__m.snapshot()"); await ev("window.__m.hide([])"); await sleep(1500);
  const grown = await ev("window.__m.snapshot()"); await sleep(600);
  ok(await differ(empty, grown) > 20, "they come back");
  ok(await differ(grown, await ev("window.__m.snapshot()")) * 3 < await differ(empty, grown), "and then only the view's own motion is left");
  await ev("window.__m.dispose(); window.__el.remove()");
  same("no errors on the page", await page.errors(), []);
} catch (e) { ok(false, "threw: " + (e && e.stack || e)); }
await page.close(); done();
