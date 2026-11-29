#!/usr/bin/env node
// A topic's "% healthy" is worked out over the same notes its count names: not its maps or people (Subway persona round,
// 2026-11-28: "15 notes" beside a share of 18).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data();
  let extra = 0;
  data.nodes.forEach(n => { const special = !!(n.moc || n.person); if (special && n.cluster >= 0) extra++; Object.assign(n, { words: 900, age: 1, broken: special ? 1 : 0 }); });
  const tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    check(extra > 0, "the sample needs a map or person inside a topic");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    check(await tab.waitFor("document.querySelector('.vg-cluster') ? 1 : 0", 30000), "the topic list must be there");
    await sleep(500);
    const rows = await tab.ev("[...document.querySelectorAll('.vg-cluster')].map(e => e.textContent)");
    for (const c of data.clusters) {
      const row = rows.find(r => r.includes(c.size + (c.size === 1 ? " note" : " notes") + " · 100% healthy"));
      check(!!row, "a topic of " + c.size + " healthy notes must read 100%: " + rows.map(r => (r.split("healthy")[0] || "").slice(-30)).join(" / "));
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "A topic's count and healthy share cover the same notes", "topic totals");
})();
