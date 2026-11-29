#!/usr/bin/env node
// A view's first framing leaves the legend clear: no note sits under it (Subway persona round, 2026-11-28: it covered a
// whole line on a computer).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks(), D = "window.vaultGraph._debug";
(async () => {
  const data = env.data(), ids = JSON.stringify(data.nodes.filter(n => !n.ghost).map(n => n.id));
  for (const [w, h] of [[1280, 800], [1024, 700]]) {
    const tab = await openPage({ html: env.pageWith("", data), mobile: false });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      check(await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000), "the graph must mount");
      for (const view of ["subway", "2d"]) {
        await tab.ev(`${D}.openView("${view}")`); await sleep(3500);
        const r = await tab.ev(`(() => { const l = document.querySelector(".vg-legend").getBoundingClientRect(), c = document.querySelector(".vg-root canvas").getBoundingClientRect();
          const under = ${ids}.filter(id => { const p = ${D}.screen(id); if (!p) return false; const x = p.x + c.left, y = p.y + c.top; return x > l.left && x < l.right && y > l.top - 4 && y < l.bottom; });
          return { shown: l.height > 0, under: under.length }; })()`);
        check(r.shown, `${w}px ${view}: the legend must be there to test against`);
        check(r.under === 0, `${w}px ${view}: ${r.under} notes under the legend`);
      }
    } catch (e) { fails.push(e.message); }
    await tab.close();
  }
  finish(fails, "The first framing leaves the legend clear", "fit clear of legend");
})();
