#!/usr/bin/env node
// The library's views (City, Atom and the rest) answer the host's own controls: a picked note is flown to, whichever way it was
// picked, and clearing it comes back to the angle before; +, − and 0 and the buttons zoom and fit; the arrows move the picture,
// or walk to a linked note when one is picked.
//   node tests/test_library_focus.js [--vault <dir>] [--mobile]        exit 0 = pass
const { openPage, steady, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
(async () => {
  const tab = await openPage({ html: env.page(), mobile: process.argv.includes("--mobile") });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    const D = "window.vaultGraph._debug", h = `${D}.scenes()[${D}.st.view].api.handle()`;
    const turn = async () => JSON.parse(await steady(tab, `(() => { ${D}.drawNow(); return JSON.stringify(${h}.turn()); })()`));
    const key = k => tab.ev(`document.querySelector(".vg-root").dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true }))`);
    const same = (a, b) => Object.keys(a).every(k => Math.abs(a[k] - b[k]) < 1e-6);
    for (const view of ["city", "genome", "cones"]) {
      await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove()); ${D}.setView(${JSON.stringify(view)})`);
      await steady(tab, `${D}.drawNow(), ${D}.st.view === ${JSON.stringify(view)} && ${h} ? 1 : null`);
      const start = await turn();
      // a note this view shows that has a linked note it shows too, so the arrows have somewhere to go
      const id = await tab.ev(`(() => { const on = new Set(${D}.active().map(n => n.id)), seen = i => !!${h}.where(i); return [...on].filter(seen).sort((a, b) => ${D}.nb[b].size - ${D}.nb[a].size)[0] || null; })()`);
      that(`${view}: has a note to pick`, !!id, String(id)); if (!id) continue;
      await tab.ev(`${D}.select(${JSON.stringify(id)})`);
      const near = await turn();
      that(`${view}: picking a note flies to it`, near.dist < start.dist * 0.7, JSON.stringify([start, near]));
      const spot = JSON.parse(await tab.ev(`(() => { const p = ${h}.where(${JSON.stringify(id)}), c = document.querySelector(".vg-lib").getBoundingClientRect(), i = document.querySelector(".vg-inspector"), r = i.getBoundingClientRect(), x = c.left + p.x, y = c.top + p.y; return JSON.stringify({ x: p.x / c.width, y: p.y / c.height, under: !i.hidden && x > r.left && x < r.right && y > r.top && y < r.bottom }); })()`));
      that(`${view}: it is in the picture, not under the note's panel`, spot.x > 0.1 && spot.x < 0.9 && spot.y > 0.1 && spot.y < 0.9 && !spot.under, JSON.stringify(spot));
      await tab.ev(`${D}.select(null)`);
      const back = await turn();
      that(`${view}: clearing it comes back to the angle before`, same(back, start), JSON.stringify([start, back]));
      await key("+"); const closer = await turn(); that(`${view}: + comes closer`, closer.dist < start.dist * 0.9, `${start.dist} ${closer.dist}`);
      await key("ArrowRight"); const moved = await turn(); that(`${view}: an arrow moves the picture`, !same(moved, closer), JSON.stringify(moved));
      await key("0"); that(`${view}: 0 is the view as it opened`, same(await turn(), start), "");
      await tab.ev(`document.querySelector(".vg-zoomout").click()`); that(`${view}: the zoom button goes out`, (await turn()).dist > start.dist, "");
      await tab.ev(`document.querySelector(".vg-fit").click()`); that(`${view}: Fit is the view as it opened`, same(await turn(), start), "");
      // a view already turned comes back turned, also where the panel's opening and closing builds the view again for another shape
      await key("ArrowLeft"); const own = await turn(); await tab.ev(`${D}.select(${JSON.stringify(id)})`); await turn(); await tab.ev(`${D}.select(null)`);
      const kept = await turn(); that(`${view}: a turned view comes back turned`, !same(own, start) && same(kept, own), JSON.stringify([own, kept])); await key("0"); await turn();
      // walking: from the picked note one of the four arrows reaches a linked note
      await tab.ev(`${D}.select(${JSON.stringify(id)})`); await turn();
      let walked = null; for (const k of ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]) { await key(k); await turn(); walked = await tab.ev(`${D}.st.selected`); if (walked !== id) break; }
      that(`${view}: an arrow walks to a linked note`, !!walked && walked !== id && await tab.ev(`${D}.nb[${JSON.stringify(id)}].has(${JSON.stringify(walked)})`), `${id} -> ${walked}`);
      await tab.ev(`${D}.select(null)`); await turn();
    }
  } catch (e) { fails.push(e.stack || e.message); }
  await tab.close();
  finish(fails, "the library's views fly to a picked note and answer zoom, fit and the arrows", "library views and the host's controls");
})();
