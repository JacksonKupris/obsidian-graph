#!/usr/bin/env node
// A view's first framing leaves the Key button clear, and no legend sits over it: no note is covered (Subway persona round, 2026-11-28: it covered a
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
      for (const view of ["weather", "2d"]) {
        await tab.ev(`${D}.openView("${view}")`); await sleep(3500);
        const r = await tab.ev(`(() => { const l = document.querySelector(".vg-legend-key").getBoundingClientRect(), c = document.querySelector(".vg-root canvas").getBoundingClientRect();
          const under = ${ids}.filter(id => { const p = ${D}.screen(id); if (!p) return false; const x = p.x + c.left, y = p.y + c.top; return x > l.left && x < l.right && y > l.top - 4 && y < l.bottom; });
          const low = ${ids}.filter(id => { const p = ${D}.screen(id); return p && p.y + c.top > l.top - 4; }).length;
          return { low, shown: l.height > 0 && !document.querySelector(".vg-legend").getBoundingClientRect().height, under: under.length }; })()`);
        check(r.shown, `${w}px ${view}: the Key button is there and the legend waits behind it`);
        check(r.under === 0, `${w}px ${view}: ${r.under} notes under the Key button`);
        check(r.low === 0, `${w}px ${view}: ${r.low} notes in the Key button's row, where another day's layout puts them under it`);
      }
    } catch (e) { fails.push(e.message); }
    await tab.close();
  }
  finish(fails, "The first framing leaves the legend clear", "fit clear of legend");
})();
