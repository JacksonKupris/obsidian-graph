// Flying to a note and back, the zoom and arrow moves a host's keys use, and a drag that starts on a name. Real dev page, every
// view the library lists; a view with motion glides, one without is there at once.
//   node tests/test_focus.js
import { checks, openDev, skip } from "./kit.js";
const NAME = "focus", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", sleep = ms => new Promise(r => setTimeout(r, ms));
const turn = async () => JSON.parse(await ev(`JSON.stringify(${V}.turn())`));
try {
  const views = await ev("VaultGraphViews.VIEWS.map(v => v.id)");
  ok(views.length > 5, `the library lists its views (${views.length})`);
  let flew = 0;
  for (const view of views) {
    await page.mount(view);
    const ids = await ev(`window.__DATA.nodes.map(n => n.id)`), was = await turn();
    let id = null; for (const i of ids.slice(0, 60)) if (await ev(`${V}.focus(${JSON.stringify(i)})`)) { id = i; break; }
    same(`${view}: a note it doesn't have is refused`, await ev(`${V}.focus("no such note")`), false);
    if (!id) { same(`${view}: nothing to go back to`, await ev(`${V}.back()`), false); continue; }
    flew++;
    same(`${view}: back answers once, and the view is as it was`, [await ev(`${V}.back()`), await ev(`${V}.back()`), await turn()], [true, false, was]);
  }
  ok(flew >= 6, `most views can fly to a note (${flew} of ${views.length})`);

  // the city: the note ends up near, in the middle of the picture, and note after note back() returns to the first view
  await page.mount("city");
  const from = await turn(), ids = await ev(`window.__DATA.nodes.map(n => n.id).filter(i => ${V}.focus(i)).slice(0, 3)`);
  await ev(`${V}.back()`); same("the city starts over", await turn(), from);
  await ev(`${V}.focus(${JSON.stringify(ids[0])}); ${V}.focus(${JSON.stringify(ids[1])})`);
  ok((await turn()).dist < from.dist * 0.5, "it is near the note");
  await page.drawn(); const spot = await ev(`(() => { const p = ${V}.where(${JSON.stringify(ids[1])}), c = document.querySelector(".vgv canvas, canvas").getBoundingClientRect(), head = document.querySelector(".vgv-head").getBoundingClientRect().bottom - c.top, row = [...document.querySelector(".vgv-controls").children].find(e => e.offsetHeight).getBoundingClientRect().top - c.top; return { x: p.x / c.width, y: (p.y - head) / (row - head) }; })()`);
  ok(Math.abs(spot.x - 0.5) < 0.15 && Math.abs(spot.y - 0.5) < 0.25, `the note is in the middle half of the room between the top text and the buttons (${JSON.stringify(spot)})`);
  await ev(`${V}.back(); ${V}.focus(${JSON.stringify(ids[1])}, { x: 120, y: 200 })`);
  const left = await ev(`${V}.where(${JSON.stringify(ids[1])})`); ok(Math.abs(left.x - 120) < 4 && Math.abs(left.y - 200) < 4, `or where asked, beside a panel (${left.x.toFixed(0)}, ${left.y.toFixed(0)})`);
  await ev(`${V}.back()`); same("back is the view before the first note, not the note before", await turn(), from);
  await ev(`${V}.zoom(1.25)`); ok((await turn()).dist < from.dist, "zoom comes closer");
  await ev(`${V}.nudge(1, 0)`); ok((await turn()).yaw !== from.yaw, "an arrow turns it");
  // a host that mounts it again gives turn() what keep() says: the view behind a picked note, nothing while it is as it opened
  await ev(`${V}.home()`); same("nothing to keep as it opened", await ev(`${V}.keep()`), null);
  await ev(`${V}.focus(${JSON.stringify(ids[0])})`); same("nor behind a note picked from there", await ev(`${V}.keep()`), null);
  await ev(`${V}.back(); ${V}.nudge(1, 0)`); const own = await turn(); await ev(`${V}.focus(${JSON.stringify(ids[0])})`); same("a turned view is kept behind a picked note", await ev(`${V}.keep()`), own); await ev(`${V}.back()`);
  await ev(`${V}.home()`); same("home is as it opened", await turn(), from);

  // with motion the same move takes a moment; without, the picture is there at once
  await ev(`window.__rig = (view, motion) => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:600px;height:450px;z-index:9"; document.body.appendChild(el);
    window.__m = VaultGraphViews.mountViews(el, { view, data: window.__DATA, motion, onOpen(id) { window.__got = id; }, onAction() {} }); window.__el = el; return window.__m.view; }`);
  const M = "window.__m", off = `${M}.dispose(); window.__el.remove()`, dist = () => ev(`${M}.turn().dist`);
  await ev(`window.__rig("city", true)`); await sleep(300);
  const far = await dist(), at = await ev(`(${M}.focus(${JSON.stringify(ids[0])}), ${M}.turn().dist)`);
  ok(at > far * 0.9, "with motion it sets off from where it was"); ok(await page.waitFor(`${M}.turn().dist < ${far * 0.5}`, 6000), "and arrives"); await ev(off);
  await ev(`window.__rig("city", false)`);
  ok(await ev(`(${M}.focus(${JSON.stringify(ids[0])}), ${M}.turn().dist)`) < far * 0.5, "without motion it is there at once"); await ev(off);

  // a body that moves is kept in view: the point looked at moves on with it
  await ev(`window.__rig("cosmos", true)`); await sleep(300);
  const body = await ev(`window.__DATA.nodes.map(n => n.id).find(i => ${M}.focus(i)) || null`);
  ok(body, "the cosmos has a note to fly to"); await sleep(1500);
  const a = await ev(`JSON.stringify(${M}.turn())`); await sleep(1200); const b = await ev(`JSON.stringify(${M}.turn())`);
  ok(a !== b, `a note on the move is followed (${a})`); await ev(off);

  // a drag that starts on a name turns the view and opens nothing
  await page.mount("city");
  const name = await ev(`(() => { const b = [...document.querySelectorAll(".vgv-labels button")].find(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return r.width && document.elementFromPoint(x, y) === e; }); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  ok(name, "a name that can be pressed is on screen");
  if (name) {
    const before = await turn(); await ev("window.__opened = null");
    await page.drag(name, { x: name.x + 90, y: name.y + 10 }); await page.drawn();
    ok(Math.abs((await turn()).yaw - before.yaw) > 0.2, "a drag from a name turns the view");
    same("and opens nothing", await ev("window.__opened"), null);
  }
  same("no page errors", await page.errors(), []);
} finally { await page.close(); }
done();
