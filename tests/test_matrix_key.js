#!/usr/bin/env node
// The topic matrix says what its three kinds of cell are, and how many are gaps (2D persona round, 2026-11-28: the same
// "0/2" was red in one cell and plain in another with no stated rule).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data(), tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    check(await tab.waitFor("document.querySelector('[data-stat=gaps]') ? 1 : 0", 30000), "the gaps tile must be there");
    await sleep(500);
    await tab.ev("document.querySelector('[data-stat=gaps]').click()"); await sleep(1500);
    const r = await tab.ev("(() => { const p = [...document.querySelectorAll('.vg-lens-note')].find(e => /co-mentions/.test(e.textContent) && /Red/.test(e.textContent)); return p ? p.textContent : ''; })()");
    const pairs = new Set((data.gaps || []).filter(g => g.comentions > 0).map(g => [g.a, g.b].sort().join("|"))).size;
    check(pairs > 0, "the sample needs a gap");
    check(r.includes("Red: one of the " + pairs + " listed gaps"), "red is the listed gaps, counted (" + pairs + "): " + r);
    check(/Green: has links, not a listed gap/.test(r) && /Plain: no links, not a listed gap/.test(r), "green and plain say what they are: " + r);
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "The topic matrix states what its cells mean", "matrix key");
})();
