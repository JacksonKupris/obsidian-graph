#!/usr/bin/env node
// The two mention tiles read as a total and its recent part (2D persona round, 2026-11-28: "2 daily mentions" beside
// "1 last 30 days" read as two unrelated counts).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data(), tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    check(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the page must be up");
    await sleep(800);
    const n = data.nodes.find(n => !n.ghost && !n.moc && !n.person && n.recent > 0);
    check(!!n, "the sample needs a recently mentioned note");
    await tab.ev("window.vaultGraph._debug.select(" + JSON.stringify(n.id) + ")"); await sleep(700);
    const t = await tab.ev("document.querySelector('.vg-inspector').textContent");
    check(new RegExp(n.recent + "\\s*of those, in " + data.recent_days + " days").test(t), "the recent tile says it is part of the mentions: " + t.replace(/\s+/g, " ").slice(0, 300));
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "The recent mentions tile reads as part of the total", "mention tiles");
})();
