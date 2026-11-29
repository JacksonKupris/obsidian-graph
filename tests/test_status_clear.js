#!/usr/bin/env node
// While notes are highlighted, the status pill's Clear is on screen and can be tapped, however long the highlight's name is
// (2D persona round, 2026-11-28: on a phone "Show both topics" pushed it off the screen).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data();
  data.clusters.forEach(c => { c.name = c.name + " and everything filed under it this quarter"; });
  for (const [W, H, mobile] of [[390, 844, true], [1100, 700, false]]) {
    const tab = await openPage({ html: mobile ? env.pageWith("mobile: true,", data) : env.pageWith("", data), mobile });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile });
      check(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), W + ": the graph must mount");
      await tab.ev('window.vaultGraph._debug.openView("2d")'); await sleep(2500);
      for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });   // the tour
      await sleep(400);
      check(await tab.ev("(() => { const c = document.querySelector('.vg-tour-card'); return !c || !c.getBoundingClientRect().height; })()"), W + ": the tour must be closed");
      const shown = await tab.ev("(() => { const b = [...document.querySelectorAll('.vg-today button')].find(b => /both topics/i.test(b.textContent)); if (b) b.click(); return !!b; })()");
      check(shown, W + ": the headline must offer Show both topics");
      await sleep(1500);
      const r = await tab.ev("(() => { const b = document.querySelector('.vg-status-clear'); if (!b) return null; const q = b.getBoundingClientRect(), s = b.parentElement.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { on: q.left >= 0 && q.right <= innerWidth, inPill: q.right <= s.right + 1, tap: hit === b }; })()");
      check(r, W + ": there must be a Clear button");
      if (r) check(r.on && r.inPill && r.tap, W + ": Clear must be inside the pill, on screen and tappable: " + JSON.stringify(r));
    } catch (e) { fails.push(W + ": " + e.message); }
    await tab.close();
  }
  finish(fails, "Clear stays reachable in the status pill", "status clear");
})();
