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
    // GitHub's machines fall back to a wider font than this PC: measure with a wide one, and limit what surrounds the words
    await tab.ev(`document.head.insertAdjacentHTML("beforeend", "<style>.vg-root, .vg-root * { font-family: Verdana !important }</style>")`); await sleep(300);
    for (const view of ["2d", "slime"]) {
      await tab.ev(`window.vaultGraph._debug.openView(${JSON.stringify(view)})`); await sleep(2000);
      const r = await tab.ev(`(() => { const c = document.querySelector(".vg-today"), s = document.querySelector(".vg-status"), t = c.querySelector(".vg-today-text");
        if (c.hidden || !s.offsetHeight) return null; c.classList.remove("is-open");
        const a = c.getBoundingClientRect(), b = s.getBoundingClientRect();
        const words = Math.max(t.offsetHeight, c.querySelector(".vg-today-act").offsetHeight);
        return { words, around: b.bottom - a.top - words, card: a.height, count: b.height, stack: b.bottom - a.top, gap: b.top - a.bottom, cut: t.scrollHeight > t.clientHeight + 1 }; })()`);
      assert.ok(r, view + ": the card and the counter are showing");
      assert.ok(!r.cut, view + ": the sentence shows whole: " + JSON.stringify(r));
      assert.ok(r.gap >= 0, view + ": the counter does not overlap the card: " + JSON.stringify(r));
      assert.ok(r.count <= 20, view + ": the counter is one small line: " + JSON.stringify(r));
      assert.ok(r.around <= 26, view + ": padding, gap and counter add at most 26px to the words: " + JSON.stringify(r));
    }
    console.log("PASS: on a phone the card and counter together stay short");
  } finally { await tab.close(); }
})().catch(e => { console.error("FAIL: " + e.message); process.exit(1); });
