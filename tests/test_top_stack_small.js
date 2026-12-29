#!/usr/bin/env node
// On a phone the suggestion card and the counter under it took about a tenth of the screen before any note showed.
// Together they stay short, the card keeps its whole sentence, and the two never touch.
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: true });
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(500);
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
    for (const view of ["2d", "slime"]) {
      await tab.ev(`window.vaultGraph._debug.openView(${JSON.stringify(view)})`); await sleep(2000);
      const r = await tab.ev(`(() => { const c = document.querySelector(".vg-today"), s = document.querySelector(".vg-status"), t = c.querySelector(".vg-today-text");
        if (c.hidden || !s.offsetHeight) return null; c.classList.remove("is-open");
        const a = c.getBoundingClientRect(), b = s.getBoundingClientRect();
        return { card: a.height, count: b.height, stack: b.bottom - a.top, gap: b.top - a.bottom, cut: t.scrollHeight > t.clientHeight + 1 }; })()`);
      assert.ok(r, view + ": the card and the counter are showing");
      assert.ok(!r.cut, view + ": the sentence shows whole: " + JSON.stringify(r));
      assert.ok(r.gap >= 0, view + ": the counter does not overlap the card: " + JSON.stringify(r));
      assert.ok(r.count <= 20, view + ": the counter is one small line: " + JSON.stringify(r));
      assert.ok(r.stack <= 72, view + ": card and counter together are at most 72px: " + JSON.stringify(r));
    }
    console.log("PASS: on a phone the card and counter together stay short");
  } finally { await tab.close(); }
})().catch(e => { console.error("FAIL: " + e.message); process.exit(1); });
