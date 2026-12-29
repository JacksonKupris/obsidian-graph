#!/usr/bin/env node
// On a phone the strip under the top buttons ("… reaches the most … Show it") stood about 130px tall, a sixth of the screen:
// padded text over a button on its own line. It is one row now: the words, the action beside them, Hide. No words are cut.
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
const SAID = "Retrospective of Latest Issue with Post… reaches the most: 566 notes in its future";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: true });
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    for (const w of [360, 390]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 780, deviceScaleFactor: 1, mobile: true }); await sleep(500);
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove()); window.vaultGraph._debug.openView("2d")`); await sleep(1200);
      const r = await tab.ev(`(() => { const t = document.querySelector(".vg-today-text"); if (!t || t.closest("[hidden]")) return null;
        const bar = t.closest(".vg-today"), act = bar.querySelector(".vg-today-act"), x = bar.querySelector(".vg-today-x");
        bar.classList.remove("is-open"); t.textContent = ${JSON.stringify(SAID)}; act.hidden = false; act.textContent = "Show it";
        const B = e => e.getBoundingClientRect();
        return { bar: B(bar).height, right: B(bar).right, text: [B(t).top, B(t).bottom, B(t).right], act: [B(act).top, B(act).height, B(act).left], x: B(x).right,
          cut: t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1 }; })()`);
      assert.ok(r, w + ": the strip is showing");
      assert.ok(!r.cut, w + ": the sentence shows whole: " + JSON.stringify(r));
      assert.ok(r.act[0] < r.text[1] && r.act[2] >= r.text[2], w + ": the action sits beside the words, not under them: " + JSON.stringify(r));
      assert.ok(r.act[1] >= 36, w + ": the action is still easy to tap: " + JSON.stringify(r));
      assert.ok(r.x <= r.right && r.right <= w, w + ": everything stays inside the screen: " + JSON.stringify(r));
      assert.ok(r.bar <= 84, w + ": the strip is at most 84px tall: " + JSON.stringify(r));
    }
    console.log("PASS: on a phone the strip is one short row with the whole sentence");
  } finally { await tab.close(); }
})().catch(e => { console.error("FAIL: " + e.message); process.exit(1); });
