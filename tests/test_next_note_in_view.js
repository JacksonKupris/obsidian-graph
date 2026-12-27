#!/usr/bin/env node
// On a phone, "Next note" brings the note into the part of the view the sheet leaves clear (Subway persona round, 2026-11-28).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks(), D = "window.vaultGraph._debug";
(async () => {
  const data = env.data(), tab = await openPage({ html: env.pageWith("mobile: true,", data), mobile: true });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
    check(await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000), "the graph must mount");
    for (const view of ["2d", "weather"]) {
      await tab.ev(`${D}.openView("${view}")`); await sleep(3000);
      await tab.ev(`${D}.select(${JSON.stringify(data.nodes.find(n => !n.ghost && n.cluster >= 0).id)})`); await sleep(400);
      let looked = 0;
      for (let i = 0; i < 4; i++) {
        await tab.ev(`document.querySelector(".vg-inspector .vg-next").click()`); await sleep(1400);
        const title = await tab.ev(`document.querySelector(".vg-inspector .vg-ins-title").textContent`);
        const n = data.nodes.find(m => m.name === title && !m.ghost); if (!n) continue;
        const r = await tab.ev(`(() => { const p = ${D}.screen(${JSON.stringify(n.id)}); if (!p) return null; const c = document.querySelector(".vg-root canvas").getBoundingClientRect(); return { x: p.x + c.left, y: p.y + c.top, top: document.querySelector(".vg-inspector").getBoundingClientRect().top }; })()`);
        if (!r) continue;
        looked++;
        check(r.x > 0 && r.x < 390 && r.y > 0 && r.y < r.top, `${view}: ${title} is at ${Math.round(r.x)},${Math.round(r.y)}, the sheet starts at ${Math.round(r.top)}`);
      }
      check(looked >= 2, `${view}: only ${looked} notes could be located`);
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "Next note brings the note into view above the sheet", "next note in view");
})();
