#!/usr/bin/env node
// A star's name and "in orbit" line don't sit under a ring's number badge: badges are drawn over everything, so the
// caption moves out of their way (phone, 2026-11-28; the same rule as the Neural captions).
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
(async () => {
  let seen = 0;
  for (const [w, h, mobile] of [[390, 780, true], [1280, 800, false]]) {
    const tab = await openPage({ html: env.pageWith("", env.data()), mobile });
    try {
      assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      // the sky is waited for, not timed: a slow machine takes longer to place its badges and captions
      await tab.ev(`window.vaultGraph._debug.openView("cosmos")`);
      await tab.waitFor("(() => { const D = window.vaultGraph._debug; D.drawNow(); return D.ringBadges().length && D.bodySpots().length ? 1 : 0; })()", 30000);
      await sleep(1500);   // then let the camera finish arriving
      const r = await tab.ev(`(() => { const D = window.vaultGraph._debug, over = ([x, y, w, h]) => D.ringBadges().some(b => b.x + b.r - 6 > x && b.x - b.r + 6 < x + w && b.y + b.r - 6 > y && b.y - b.r + 6 < y + h);
        let badges = 0, captions = 0, met = 0; const hits = [];
        for (let i = 0; i < 40; i++) { D.cam.k *= i < 20 ? 0.96 : 1 / 0.96; D.drawNow(); const S = D.bodySpots(); badges = Math.max(badges, D.ringBadges().length); captions = Math.max(captions, S.length); met += S.filter(s => over(s.home)).length; const n = S.filter(s => over(s.box)).length; if (n) hits.push([i, n]); }
        return { badges, captions, met, hits }; })()`);
      assert.ok(r.badges > 0 && r.captions > 0, `${w}px: the test needs badges and captions on screen (${JSON.stringify(r)})`);
      assert.deepStrictEqual(r.hits, [], `${w}px: star captions under a ring badge [frame, count] of ${r.captions}`);
      seen += r.met;
    } finally { await tab.close(); }
  }
  assert.ok(seen > 0, "a badge never reached a caption's usual place, so nothing was tested");
  console.log("PASS: Cosmos captions steer around ring badges");
})().catch(e => { console.error("FAIL: " + e.message); process.exit(1); });
