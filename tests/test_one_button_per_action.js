#!/usr/bin/env node
// The strip at the top and the buttons at the bottom offered the same action twice ("Triage" on the Heat clock). One
// button per action: a view's own button stays, the strip keeps its words. On a phone the clock's day names also stay
// clear of the hint and buttons below them.
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: true });
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(500);
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
    let strips = 0;
    for (const view of ["clock", "slime", "genome", "city", "atom", "station", "cones", "modes"]) {
      await tab.ev(`window.vaultGraph._debug.openView(${JSON.stringify(view)})`); await sleep(2500);
      const r = await tab.ev(`(() => { const s = document.querySelector(".vg-today"), a = document.querySelector(".vg-today-act"); return { strip: !!s && !s.hidden, act: s && !s.hidden && a && !a.hidden ? a.textContent : null, bottom: [...document.querySelectorAll(".vg-lib:not([hidden]) .vgv-controls button")].map(b => b.textContent) }; })()`);
      if (r.strip) strips++;
      assert.ok(!r.act || !r.bottom.includes(r.act), view + ": one button per action: " + JSON.stringify(r));
      if (view !== "clock") continue;
      assert.ok(r.strip && r.bottom.includes("Triage"), "the clock says what is waiting and offers Triage: " + JSON.stringify(r));
      const clear = await tab.ev(`(() => { const lib = document.querySelector(".vg-lib:not([hidden])"), leaf = t => [...lib.querySelectorAll("*")].find(e => !e.children.length && e.textContent === t && e.getBoundingClientRect().width > 0); const day = leaf("Thu"), hint = leaf("Pick a loop to see its topic"); return day && hint ? { day: day.getBoundingClientRect().bottom, hint: hint.getBoundingClientRect().top } : null; })()`);
      assert.ok(clear, "the clock names Thursday and shows its hint");
      assert.ok(clear.day <= clear.hint, "the day names are above the hint: " + JSON.stringify(clear));
    }
    assert.ok(strips, "at least one view showed the strip");
    console.log("PASS: one button per action, and the clock's days are clear of the buttons");
  } finally { await tab.close(); }
})().catch(e => { console.error("FAIL: " + e.message); process.exit(1); });
