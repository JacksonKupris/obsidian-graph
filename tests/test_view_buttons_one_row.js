#!/usr/bin/env node
// On a phone a view's bottom buttons wrapped onto two rows and covered the picture. They keep to one row now, and the ones
// that don't fit wait behind "···", where they still work.
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: true });
  const shown = `[...document.querySelectorAll(".vg-lib .vgv-controls button")].filter(b => b.getBoundingClientRect().width > 0)`;
  const all = `[...document.querySelectorAll(".vg-lib .vgv-controls button")]`;
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(500);
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
    await tab.ev(`document.head.insertAdjacentHTML("beforeend", "<style>.vg-root, .vg-root * { font-family: Verdana !important }</style>")`);
    let tucked = 0;
    for (const view of ["slime", "clock"]) {
      await tab.ev(`window.vaultGraph._debug.openView(${JSON.stringify(view)})`); await sleep(2500);
      const r = await tab.ev(`(() => { const s = ${shown}; return { rows: new Set(s.map(b => Math.round(b.getBoundingClientRect().top))).size, shown: s.map(b => b.textContent), all: ${all}.map(b => b.textContent) }; })()`);
      assert.ok(r.shown.length, view + ": the view has buttons: " + JSON.stringify(r));
      assert.strictEqual(r.rows, 1, view + ": the buttons keep to one row: " + JSON.stringify(r));
      if (!r.all.includes("···")) continue;
      tucked++;
      await tab.ev(`${all}.find(b => b.textContent === "···").click()`); await sleep(300);
      const open = await tab.ev(`(() => { const s = ${shown}; return { shown: s.map(b => b.textContent), all: ${all}.length, inside: s.every(b => { const a = b.getBoundingClientRect(); return a.left >= 0 && a.right <= innerWidth && a.top >= 0; }) }; })()`);
      assert.strictEqual(open.shown.length, open.all, view + ": \u00b7\u00b7\u00b7 shows every other button: " + JSON.stringify(open));
      assert.ok(open.inside, view + ": and they are all on the screen: " + JSON.stringify(open));
      await tab.ev(`${all}.find(b => b.textContent === "What is this?").click()`); await sleep(500);
      assert.ok(await tab.ev(`!!document.querySelector(".vg-lib .vgv-insights")?.getClientRects().length`), view + ": a button behind \u00b7\u00b7\u00b7 still works");
      assert.strictEqual((await tab.ev(`new Set(${shown}.map(b => Math.round(b.getBoundingClientRect().top))).size`)), 1, view + ": and the menu has closed");
    }
    assert.ok(tucked, "at least one view had more buttons than one row holds");
    // turned on its side there is room for all of them, and upright again they tuck away again
    const size = async (width, height) => { await tab.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: true }); await sleep(1500); return tab.ev(`(() => { const s = ${shown}; return { rows: new Set(s.map(b => Math.round(b.getBoundingClientRect().top))).size, more: ${all}.some(b => b.textContent === "···") }; })()`); };
    await tab.ev(`window.vaultGraph._debug.openView("slime")`); await sleep(2000);
    assert.deepStrictEqual(await size(1280, 800), { rows: 1, more: false }, "wide: every button is in the row");
    assert.strictEqual((await size(844, 390)).rows, 1, "on its side: still one row");   // whether "···" is needed there depends on the font
    assert.deepStrictEqual(await size(390, 844), { rows: 1, more: true }, "upright again: one row and ···");
    console.log("PASS: on a phone a view's buttons keep to one row, the rest behind \u00b7\u00b7\u00b7");
  } finally { await tab.close(); }
})().catch(e => { console.error("FAIL: " + e.message); process.exit(1); });
