// A host can mark notes (the plugin marks the ones that need attention) and every view rings them when asked, with one legend item,
// because the rings come from the frame and each scene's targets(), not from a scene. Real dev page, every view that lists notes.
//   node tests/test_marks.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "marks", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views";
const rings = () => ev(`[...document.querySelectorAll(".vgv-rings > div")].filter(e => e.style.display !== "none" && e.style.border).length`);
// the one button that lists the marked notes and rings them; false when the view has none
const toggle = () => ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(b => / (marked|to fix)$/.test(b.textContent) || b.textContent === "Close list"); if (b) b.click(); return !!b; })()`);
const press = label => `[...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === ${JSON.stringify(label)}).click()`;
const legend = () => ev(`[...document.querySelectorAll(".vgv-mark")].map(e => e.textContent)`);
try {
  for (const view of ["slime", "loadpaths", "modes", "cones"]) {
    if (await page.mount(view) !== null) { ok(false, `${view} mounts`); continue; }
    await page.drawn();
    const ids = [...new Set((await page.grid(16)).filter(p => p.key && p.key.kind === "note").map(p => p.key.id))], pick = ids.length >= 2 ? ids.slice(0, 2) : null;
    if (!pick) { ok(false, `${view} lists its notes to the test`); continue; }
    same(`${view}: nothing is ringed until the host marks notes`, await rings(), 0);
    await ev(`${V}.mark({ ${JSON.stringify(pick[0])}: 1, ${JSON.stringify(pick[1])}: 2 }, "needs attention")`); await page.drawn();
    same(`${view}: marked notes wait for the button, the picture stays clean`, await rings(), 0);
    ok(await toggle(), `${view}: one button lists them`); await page.drawn();
    same(`${view}: and then the two are ringed`, await rings(), 2);
    await toggle(); await page.drawn();
    same(`${view}: closing the list takes the rings away again`, await rings(), 0);
    await toggle(); await page.drawn();
    same(`${view}: one legend item says what the ring means`, await legend(), ["ring = needs attention"]);
    await ev(`${V}.mark(null)`); await page.drawn();
    same(`${view}: clearing takes the rings and the legend item away`, [await rings(), (await legend()).length], [0, 0]);
  }
  // a host that knows what is wrong with a marked note gets the reason and the fix listed beside Open, from one button, however few
  if (await page.mount("slime") === null) {
    await page.drawn();
    const two = [...new Set((await page.grid(16)).filter(p => p.key && p.key.kind === "note").map(p => p.key.id))].slice(0, 2);
    await ev(`window.__fixed = []; ${V}.mark(${JSON.stringify(Object.fromEntries(two.map(id => [id, 1])))}, "needs attention", id => ({ why: "Nothing links here", fixes: [{ label: "Link to…", run: () => window.__fixed.push(id) }] }))`); await page.drawn();
    ok(await page.press("List the 2 notes with something to fix"), "one button lists what is wrong");
    const card = await ev(`document.querySelector(".vgv-insights").innerText`);
    ok(/Nothing links here/.test(card), `each row says what is wrong (${card.slice(0, 120)})`);
    await ev(`[...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === "Link to…").click()`);
    ok(two.includes((await ev("window.__fixed"))[0]), "and its button runs the fix on that note");
    // one note at a time: its own buttons, its place in the queue, and the next one once it is fixed or passed over
    const labels = () => ev(`[...document.querySelectorAll(".vgv-insights button")].map(b => b.textContent).join()`);
    const text = () => ev(`document.querySelector(".vgv-insights").innerText`);
    same("one note's buttons at a time", await labels(), "Link to…,Open,Previous,Next");
    ok((await text()).includes("1 of 2"), "it says where in the queue");
    await ev(`window.__fixed = []; ${press("Next")}; ${press("Link to…")}`);
    ok((await text()).includes("2 of 2"), "Next moves on");
    const second = (await ev("window.__fixed"))[0];
    ok(two.includes(second), "and the fix is that note's");
    await ev(`${V}.mark(${JSON.stringify(Object.fromEntries(two.map(id => [id, 1])))} , "needs attention", id => ({ why: "Nothing links here", fixes: [{ label: "Link to…", run: () => window.__fixed.push(id) }] }))`); await page.drawn();
    ok((await text()).includes("2 of 2"), "marking again keeps the place");
    await ev(`window.__fixed = []; ${V}.mark({ [${JSON.stringify(two)}.find(id => id !== ${JSON.stringify(second)})]: 1 }, "needs attention", id => ({ why: "Nothing links here", fixes: [{ label: "Link to…", run: () => window.__fixed.push(id) }] }))`); await page.drawn();
    ok(await page.ev(`!!document.querySelector(".vgv-insights").innerText`), "a fixed note gives way to the next");
    await ev(press("Link to…"));
    ok((await ev("window.__fixed"))[0] !== second, "which is the one still marked");
    await ev(`${V}.mark(null)`);
  }
  // a host can lay the overlay out lower than the canvas (the plugin has a toolbar above it): a ring still sits on its note
  if (await page.mount("slime") === null) {
    await page.drawn();
    const note = (await page.grid(16)).find(p => p.key && p.key.kind === "note");
    await ev(`document.querySelector(".vgv-frame").style.top = "52px"; ${V}.mark({ ${JSON.stringify(note.key.id)}: 1 })`); await page.drawn(); await toggle(); await page.drawn();
    const hit = await ev(`(() => { const e = [...document.querySelectorAll(".vgv-rings > div")].find(x => x.style.display !== "none" && x.style.width); const r = e.getBoundingClientRect(); return ${V}.keyAt(r.left + r.width / 2, r.top + r.height / 2); })()`);
    same("an overlay laid out lower than the canvas: the ring is still centred on its note", hit && hit.id, note.key.id);
  }
  // a ringed note's name stands beside its ring, not under the line (Atom flat, 2026-12-21: rings struck through the names)
  let named = 0;
  for (const view of ["atom", "city", "cosmos", "station", "weather", "foodweb", "genome", "loadpaths"]) for (const tilted of [false, true]) {
    if (await page.mount(view) !== null) { ok(false, `${view} mounts`); continue; }
    await page.drawn();
    if (!await ev(`(() => { const a = ${V}.api; return !a.tilt || a.tilt(${tilted}) === ${tilted}; })()`)) continue;
    await page.drawn();
    await ev(`${V}.mark(Object.fromEntries(window.__DATA.nodes.map(n => [n.id, 1])))`); await page.drawn(); await toggle(); await page.drawn(); await page.drawn();
    const r = await ev(`(() => { const rings = new Map([...document.querySelectorAll(".vgv-rings > div")].filter(e => e.style.display !== "none").map(e => [e.dataset.note, e.getBoundingClientRect()]));
      const out = { seen: 0, struck: [] };
      for (const e of document.querySelectorAll(".vgv-frame [data-note]")) { if (e.closest(".vgv-rings") || e.style.display === "none") continue; const c = rings.get(e.dataset.note); if (!c) continue; out.seen++;
        const b = e.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2, dx = Math.max(b.left - x, 0, x - b.right), dy = Math.max(b.top - y, 0, y - b.bottom);
        if (Math.hypot(dx, dy) < c.width / 2 - 1.5) out.struck.push(e.textContent + " " + Math.round(b.top) + "-" + Math.round(b.bottom) + " ring " + Math.round(c.top) + "-" + Math.round(c.bottom)); }
      return out; })()`);
    named += r.seen; same(`${view}${tilted ? "" : " flat"}: no ring strikes through its own note's name (${r.seen} names)`, r.struck, []);
  }
  ok(named > 10, `there were ringed notes with names to look at (${named})`);
  // the animation stopping or restarting rebuilds the labels: the rings must survive it (they were thrown away with the old labels)
  if (await page.mount("slime") === null) {
    await page.drawn();
    const note = (await page.grid(16)).find(p => p.key && p.key.kind === "note");
    await ev(`${V}.mark({ ${JSON.stringify(note.key.id)}: 1 })`); await page.drawn(); await toggle(); await page.drawn();
    same("slime: the marked note is ringed before the labels are rebuilt", await rings(), 1);
    await ev(`${V}.api.hold(); ${V}.api.setStep(0); ${V}.api.setStep(${V}.api.steps())`); await page.drawn();
    same("slime: the ring is still there after the labels are rebuilt (animation stopped)", await rings(), 1);
  }
  // a ring on a note that something solid stands in front of is faint; looking straight down, nothing is in front
  if (await page.mount("city") === null) {
    await page.drawn();
    const all = await ev("window.__DATA.nodes.map(n => n.id)");
    await ev(`${V}.mark(Object.fromEntries(${JSON.stringify(all)}.map(id => [id, 1])))`); await page.drawn(); await toggle();
    const faint = `[...document.querySelectorAll(".vgv-rings > div")].filter(e => e.style.display !== "none" && e.style.border).map(e => Number(getComputedStyle(e).opacity) < 0.6)`;
    const looked = async () => { for (let i = 0; i < 14; i++) await page.drawn(); };   // the marks take turns being looked at, one a frame
    let low = 0, shown = 0;
    for (const yaw of [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6]) {
      await ev(`${V}.turn({ yaw: ${yaw}, pitch: 0.3 })`); await looked();
      const f = await ev(faint); low += f.filter(Boolean).length; shown += f.length;
    }
    ok(low > 0, `from low down, some ringed notes are behind buildings and their rings are faint (${low} of ${shown})`);
    ok(low < shown / 2, "most are in the open");
    await ev(`${V}.turn({ yaw: 0, pitch: 1.4 })`); await looked();
    const top = await ev(faint);
    ok(top.length === 12 && top.filter(Boolean).length <= 1, `from above they are in the open (${top.filter(Boolean).length} faint of ${top.length})`);
  }
  // layers and glass that are seen through hide nothing: most of what these show from the front is in the open
  for (const view of ["foodweb", "cones", "modes"]) {
    if (await page.mount(view) !== null) { ok(false, `${view} mounts`); continue; }
    await page.drawn();
    await ev(`${V}.mark(Object.fromEntries(window.__DATA.nodes.map(n => [n.id, 1])))`); await page.drawn(); await toggle(); await page.drawn();
    const f = await ev(`[...document.querySelectorAll(".vgv-rings > div")].filter(e => e.style.display !== "none" && e.style.border).map(e => Number(getComputedStyle(e).opacity) < 0.6)`);
    ok(f.length > 0 && f.filter(Boolean).length <= f.length * 0.75, `${view} as it opens: ${f.filter(Boolean).length} of ${f.length} rings faint`);
  }
  // the button counts the notes to fix, not the ones this view happens to draw: one number in every view, before and after a click
  const counts = {};
  for (const view of ["slime", "city", "cones", "modes", "atom", "genome"]) {
    if (await page.mount(view) !== null) { ok(false, `${view} mounts`); continue; }
    await page.drawn();
    const all = await ev("window.__DATA.nodes.map(n => n.id)");
    await ev(`${V}.mark(Object.fromEntries(window.__DATA.nodes.map(n => [n.id, 1])))`); await page.drawn();
    const count = `(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => x.textContent.endsWith(" marked")); return b ? parseInt(b.textContent, 10) : null; })()`;
    const before = await ev(count);
    const note = (await page.grid(16)).find(p => p.key && p.key.kind === "note");
    if (note) { await page.click(note); await page.drawn(); await page.drawn(); }
    counts[view] = [before, note ? await ev(count) : before, all.length];
  }
  same("every view counts every note to fix, and a click does not change it", Object.entries(counts).filter(([, [a, b, n]]) => a !== n || (b !== null && b !== n)), []);
  // a big vault marks hundreds of notes: twelve rings at most, and one button that counts the rest and lists them all
  if (await page.mount("city") === null) {
    await page.drawn();
    const all = await ev("window.__DATA.nodes.map(n => n.id)");
    const worst = (await page.grid(16)).find(p => p.key && p.key.kind === "note").key.id;
    const markAll = `${V}.mark(Object.assign(Object.fromEntries(${JSON.stringify(all)}.map(id => [id, 1])), { ${JSON.stringify(worst)}: 3 }))`;
    const more = `[...document.querySelectorAll(".vgv-controls button")].find(b => b.textContent.endsWith(" marked"))`;
    const rows = `[...document.querySelectorAll(".vgv-insights button")]`;
    await ev(markAll); await page.drawn();
    same("a crowd of marks shows none until asked", await rings(), 0);
    const total = await ev(`(() => { const b = ${more}; return b ? parseInt(b.textContent, 10) : 0; })()`);
    ok(total > 30, `one button counts them (${total} marked in all)`);
    await ev(`${more}.click()`); await page.drawn();
    same("a crowd of marks shows twelve rings", await rings(), 12);
    const doubled = `[...document.querySelectorAll(".vgv-rings > div")].filter(e => e.style.display !== "none" && e.style.boxShadow !== "none").length`;
    same("the note with the most wrong is one of them", await ev(doubled), 1);
    same("it shows one note, not a long list", await ev(`${rows}.length`), 3);
    same("and Next reaches every marked note", await ev(`(() => { const seen = new Set(), card = () => document.querySelector(".vgv-insights"); for (let i = 0; i < ${total}; i++) { seen.add(card().firstElementChild.textContent); ${press("Next")}; } return seen.size; })()`), total);
    ok(await ev(`(document.querySelector(".vgv-insights").innerText || "").includes("3 things")`), "the list says how much is wrong with a note");
    await ev(`window.__opened = null; ${rows}[0].click()`);
    same("the first row is the note with the most wrong, and opens it", await ev("window.__opened"), worst);
    await page.shot("marks-list");
    const box = `(() => { const c = document.querySelector(".vgv-insights").getBoundingClientRect(), o = document.querySelector(".vgv-frame").getBoundingClientRect(); return { width: c.width, off: Math.abs((c.left - o.left) - (o.right - c.right)), frame: o.width }; })()`;
    const wide = await ev(box);
    ok(wide.frame > 700 && wide.width <= 640 && wide.off <= 1, `on a wide screen the list is a centred column (${Math.round(wide.width)} of ${Math.round(wide.frame)} px)`);
    await ev(`[...document.querySelectorAll(".vgv-controls button")].find(b => b.textContent === "Close list").click()`);
    same("the list closes", await ev(`getComputedStyle(document.querySelector(".vgv-insights")).display`), "none");
    await page.shot("marks-crowd");
    await ev(`(() => { document.querySelector(".vgv-frame").parentElement.style.width = "390px"; ${V}.resize(); ${markAll}; })()`); await page.drawn();
    await ev(`${more}.click()`); await page.drawn();
    ok(await rings() > 0 && await rings() <= 12, "in a phone-sized pane, twelve rings at most");
    const narrow = await ev(`(() => { const c = document.querySelector(".vgv-insights").getBoundingClientRect(), o = document.querySelector(".vgv-frame").getBoundingClientRect(); return { width: c.width, frame: o.width, off: Math.abs((c.left - o.left) - (o.right - c.right)) }; })()`);
    ok(narrow.width >= narrow.frame - 22 && narrow.off <= 1, `on a phone it uses the width (${Math.round(narrow.width)} of ${Math.round(narrow.frame)} px)`);
    await ev(`[...document.querySelectorAll(".vgv-controls button")].find(b => b.textContent === "Close list").click()`);
    ok(await ev(`(() => { const b = ${more}; if (!b) return false; const r = b.getBoundingClientRect(), o = document.querySelector(".vgv-frame").getBoundingClientRect(); return r.height >= 40 && r.left >= o.left && r.right <= o.right + 0.5; })()`), "and the button is big enough to tap and on the screen");
    await ev(`${V}.mark({ ${JSON.stringify(all[0])}: 1 })`); await page.drawn();
    same("one mark still has its button", await ev(`!!${more}`), true);
  }
} catch (e) { ok(false, "threw: " + (e && e.stack || e)); }
await page.close(); done();
