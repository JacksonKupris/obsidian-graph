#!/usr/bin/env node
// The tour promises the change list only when Insights has one (2D persona round, 2026-11-28).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  for (const has of [false, true]) {
    const data = env.data();
    if (has) data.changes = { since: "2026-10-01" }; else delete data.changes;
    const tab = await openPage({ html: env.pageWith("tour: true,", data), mobile: false });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      check(await tab.waitFor("document.querySelector('.vg-tour') ? 1 : 0", 30000), "the tour must open on a first visit");
      let text = "";
      for (let i = 0; i < 8; i++) {
        const t = await tab.ev("(document.querySelector('.vg-tour') || {}).textContent || ''");
        if (/your topics and the gaps/i.test(t)) { text = t; break; }
        await tab.ev("[...document.querySelectorAll('.vg-tour button')].find(b => /next/i.test(b.textContent))?.click()"); await sleep(400);
      }
      check(!!text, "the tour has an Insights step");
      check(/what changed since you last looked/i.test(text) === has, (has ? "with" : "without") + " a change list: " + text);
    } catch (e) { fails.push(e.message); }
    await tab.close();
  }
  finish(fails, "The tour describes the Insights panel that is there", "tour insights");
})();
