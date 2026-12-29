#!/usr/bin/env node
// On a phone, the legend is not lost: every canvas view that has one shows a Key button, the button opens the legend, a second
// tap and Escape close it. (The legend used to be hidden under 460 px wide, so a phone had no key to what the colours mean.)
// Neural and Cosmos draw their own labels and hide the legend on every screen; they are the only exceptions.
// A library view draws its own key inside the view: that is its legend, and it has to be on screen.
const { noTour, sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
const OWN_LABELS = ["neural", "cosmos"];
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: true }), D = "window.vaultGraph._debug";
  try {
    check(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    await noTour(tab);
    const views = (await tab.ev(`${D}.allViews()`)).filter(v => v.kind !== "lens" && !OWN_LABELS.includes(v.key));
    check(views.length >= 20, "the sweep must find the canvas views: " + views.length);
    const state = () => tab.ev(`(() => { const own = document.querySelector(".vg-lib:not([hidden]) .vgv-legend"), l = own || document.querySelector(".vg-legend"), k = own ? document.querySelector('.vg-lib:not([hidden]) .vgv-controls button[title^="How the notes"], .vg-lib:not([hidden]) .vgv-controls button[title="Close the insights"]') : document.querySelector(".vg-legend-key");
      const seen = e => { if (!e) return false; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== "none" && cs.visibility !== "hidden" && b.width > 8 && b.height > 8 && b.right <= innerWidth + 1; };
      return { legend: seen(l), key: seen(k), text: ((l || {}).textContent || "").trim().length }; })()`);
    for (const v of views) {
      await tab.ev(`${D}.setView(${JSON.stringify(v.key)})`); await sleep(v.key.endsWith("-lib") ? 1900 : 500);
      await tab.ev(`${D}.drawNow && ${D}.drawNow()`); await sleep(100);
      let s = await state(); if (!s.text) continue;   // test_view_legends.js holds every view to having one
      if (!s.legend) {
        // on a phone the button may wait behind "···": that is one press more
        if (!s.key) { await tab.ev(`document.querySelector(".vg-lib:not([hidden]) .vgv-more")?.click()`); await sleep(100); s = await state(); }
        check(s.key, `${v.key}: the legend is hidden on a phone and there is nothing to press for it`);
        if (!s.key) continue;
    // a library view's key is inside "What is this?", which a second tap shuts; the plugin's own key shuts on Escape
        const own = !!(await tab.ev(`!!document.querySelector(".vg-lib:not([hidden]) .vgv-legend")`)), press = sel => tab.ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
        await press(own ? '.vg-lib:not([hidden]) .vgv-controls button[title^="How the notes"]' : ".vg-legend-key"); await sleep(200);
        check((await state()).legend, `${v.key}: pressing for the key doesn't open the legend`);
        if (own) await press('.vg-lib:not([hidden]) .vgv-controls button[title="Close the insights"]');
        else await tab.ev(`document.querySelector(".vg-root").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
        for (let i = 0; i < 30 && (await state()).legend; i++) await sleep(100);   // a loaded machine closes it late
        check(!(await state()).legend, v.key + ': the legend does not shut');
      }
    }
  } finally { await tab.close(); }
  finish(fails, "On a phone every canvas view's legend is one press away and shuts again");
})();
