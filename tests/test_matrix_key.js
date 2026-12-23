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
  // no gaps: the list says what that means, and the key doesn't explain a red that isn't there
  const bare = await openPage({ html: env.pageWith("", { ...data, gaps: [] }), mobile: false });
  try {
    check(await bare.waitFor("document.querySelector('[data-stat=gaps]') ? 1 : 0", 30000), "the gaps tile is there with no gaps too");
    await sleep(500);
    await bare.ev("document.querySelector('[data-stat=gaps]').click()"); await sleep(1500);
    const all = await bare.ev("[...document.querySelectorAll('.vg-lens-note')].map(e => e.textContent).join(' | ')");
    check(/no two related topics link less than two topics their size usually do/.test(all), "an empty list says what no gaps means: " + all);
    check(/Cell = links/.test(all) && !/Red:/.test(all), "the key names no red cells when none are red: " + all);
  } catch (e) { fails.push("no gaps: " + e.message); }
  await bare.close();
  finish(fails, "The topic matrix states what its cells mean", "matrix key");
})();
