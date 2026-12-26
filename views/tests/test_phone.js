// Every view on a phone-sized touch page (420 x 900 in Chrome's device mode): it mounts and draws, its stat line and
// its buttons stay inside the page, a finger on a note opens it, and Cas9's site buttons are big enough to press.
//   node tests/test_phone.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";

const NAME = "phone", { ok, same, done } = checks(NAME);
const page = await openDev({ mobile: true });
if (!page) skip(NAME);
const { ev } = page, V = "window.__views";

try {
  same("the page is phone sized", await ev("[innerWidth, innerHeight]"), [420, 900]);
  const views = await ev("VaultGraphViews.VIEWS.map(v => v.id)");
  same("the views", views, ["neural", "cas9", "genome", "cones", "loadpaths", "modes", "slime", "clock", "foodweb", "subway", "weather", "city", "atom", "station", "reactor", "cosmos", "blackhole"]);
  const L = await ev("window.__DATA.nodes.filter(n => !n.ghost && !n.person && !n.moc).map(n => n.id).sort()");
  const scan = { guide: "kiosk", where: "in every note", notes: L.filter((_, i) => i % 9 === 4).map(path => ({ path, hits: 1 })) };
  // drawn as a phone draws it: this computer may only draw in software, which a phone doesn't
  await ev(`window.__quality = "light"`);
  for (const view of views) {
    same(`${view} mounts`, await page.mount(view, view === "cas9" ? { scan } : undefined), null);
    await ev(`(${V}.api.hold || (() => {}))(0.25)`);   // a view that rings or grows is held before it is read and tapped (the view itself holds while a finger is down: test_modesview.js)
    const pic = await page.pixels();
    // not faded into the fog: a faded scene keeps a few thousand dim pixels in a few colours
    ok(pic.lit > 20000 && pic.colours > 40, `${view} is drawn in full colour (${pic.lit} pixels, ${pic.colours} colour groups)`);
    same(`${view}: the page doesn't scroll sideways`, await ev("document.documentElement.scrollWidth <= innerWidth"), true);
    same(`${view}: its stat line and buttons are inside the page`, await page.outside(), []);
    // a finger target: a button at least 40 px each way, a label drawn on the canvas at least 24 (the floor)
    const small = await ev(`[...document.querySelectorAll(".vgv-frame button")].filter(b => b.getBoundingClientRect().width > 0).map(b => { const r = b.getBoundingClientRect(), lab = !!b.closest(".vgv-labels") || getComputedStyle(b).position === "absolute" && r.height < 40 && b.parentElement && /labels/i.test(b.parentElement.className || ""); return { t: (b.title || b.textContent).slice(0, 24), w: Math.round(r.width), h: Math.round(r.height), min: lab ? 24 : 40 }; }).filter(x => Math.min(x.w, x.h) < x.min)`);
    same(`${view}: no button is too small to press`, small, []);
    // the colour key is folded behind a Key button (it would take the top quarter of the screen): the button opens it and a second tap shuts it
    const key = () => ev(`(() => { const k = document.querySelector(".vgv-key"), l = document.querySelector(".vgv-legend"), shown = e => !!e && getComputedStyle(e).display !== "none"; return { items: l ? l.childElementCount : 0, key: shown(k) ? Math.round(k.getBoundingClientRect().height) : 0, legend: shown(l) }; })()`);
    const folded = await key();
    if (folded.items) {
      ok(folded.key >= 40 && !folded.legend, `${view}: on a phone the colour key is folded behind a Key button (${JSON.stringify(folded)})`);
      await ev(`document.querySelector(".vgv-key").click()`);
      ok((await key()).legend, `${view}: the Key button opens the colour key`);
      const spot = await ev(`(() => { const r = e => e.getBoundingClientRect(), k = document.querySelector(".vgv-key"), l = r(document.querySelector(".vgv-legend")); return { row: !!k.closest(".vgv-controls"), above: l.bottom <= r(k).top, inside: l.top >= 0 && l.left >= 0 && l.right <= innerWidth }; })()`);
      same(`${view}: Key sits with the view's buttons and opens just above them`, spot, { row: true, above: true, inside: true });
      await ev(`document.querySelector(".vgv-key").click()`);
      ok(!(await key()).legend, `${view}: a second tap folds it again`);
    }
    const stat = await ev(`(() => { const s = document.querySelector(".vgv-stat"); return s && s.innerText; })()`);
    ok(!!stat && stat === await ev(`${V}.stat()`), `${view}: the stat line is shown (${stat})`);
    await page.shot("phone-" + view);
    // a finger on a note opens it
    await ev("window.__opened = null");
    // (the Heat clock draws topics, not notes: a finger on a ring picks its topic, and the host is not asked to open anything)
    if (view === "clock") {
      const ring = await page.find("ring");
      ok(!!ring, `${view}: a ring is on screen to tap`);
      if (ring) { await page.tap(ring); same(`${view}: a tap on a ring picks its topic`, await ev(`${V}.api.focus()`), ring.id); }
    } else {
      const note = await page.find("note");
      ok(!!note, `${view}: a note is on screen to tap`);
      if (note) { await page.tap(note); same(`${view}: a tap on a note opens it`, await ev("window.__opened"), note.id); }
    }
    // a finger on nothing opens nothing
    await ev("window.__opened = null");
    const empty = (await page.grid(20)).find(p => !p.key);
    if (empty) { await page.tap(empty); same(`${view}: a tap on nothing opens nothing`, await ev("window.__opened"), null); }
  }
  // Cas9's controls: big enough for a finger (at least 32 px each way)
  await page.mount("cas9", { scan });
  const small = await ev(`[...document.querySelectorAll(".vgv-controls button")].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return { title: b.title, w: Math.round(r.width), h: Math.round(r.height) }; })`);
  ok(small.length >= 3, `Cas9's controls are shown (${small.length} buttons)`);
  same("each is at least 32 px each way", small.filter(b => b.w < 32 || b.h < 32), []);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
