#!/usr/bin/env node
// In a view from the library, nothing of its frame's head (the key, the line, the Key button) lies under the plugin's status pill, at any pane
// width, with the today strip open or closed. Seen 2026-12-21: the pill covered the end of the key in every library view.
//   node tests/test_key_clear_of_status.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug", SIZES = [[1600, 900], [1280, 800], [1000, 700], [820, 700], [520, 800], [360, 740]];
(async () => {
  let looked = 0;
  await Promise.all([SIZES.slice(0, 3), SIZES.slice(3)].map(async sizes => { for (const [width, height] of sizes) {
    const tab = await openPage({ html: env.page(), width, height, mobile: width < 500 });
    try {
      if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove())`);
      const views = await tab.ev(`Object.entries(${D}.scenes()).filter(([k, s]) => s.lib && !s.game && !s.flat && !s.hidden).map(([k]) => k)`);
      ok(views.length >= 9, `the library's views are listed: ${views}`);
      for (const v of views) {
        await tab.ev(`${D}.setView(${JSON.stringify(v)})`); await tab.waitFor(`document.querySelector(".vg-lib .vgv-legend") && document.querySelector(".vg-status").textContent ? 1 : 0`, 8000); await sleep(350);
        for (const strip of [true, false]) {
          if (!strip) { await tab.ev(`(b => b && b.click())(document.querySelector(".vg-today:not([hidden]) button[aria-label*='ismiss'], .vg-today:not([hidden]) .vg-today-x"))`); await sleep(120); }
          const r = await tab.ev(`(() => { const box = e => e.getBoundingClientRect(), pill = document.querySelector(".vg-status"), p = box(pill);
            const parts = [...document.querySelectorAll(".vg-lib .vgv-head > :not(.vgv-legend), .vg-lib .vgv-legend > *")].filter(e => e.offsetParent && box(e).width > 2 && getComputedStyle(e).visibility !== "hidden");
            const head = box(document.querySelector(".vg-lib .vgv-head")), covered = Math.min(head.right, p.right) - Math.max(head.left, p.left) > 1 && head.top < p.bottom - 1;
            return { pill: p.width, covered, under: parts.filter(e => Math.min(box(e).right, p.right) - Math.max(box(e).left, p.left) > 1 && Math.min(box(e).bottom, p.bottom) - Math.max(box(e).top, p.top) > 1).map(e => e.textContent.trim().slice(0, 40)) }; })()`);
          if (r.pill > 2) looked++;
          ok(!r.covered, `${v} at ${width}px${strip ? "" : ", strip closed"}: the top of the view's frame starts under the status pill`);
          ok(!r.under.length, `${v} at ${width}px${strip ? "" : ", strip closed"}: under the status pill: ${r.under.join(", ")}`);
        }
      }
    } finally { await tab.close(); }
  } }));
  ok(looked > 60, `a pill and a key were on screen to compare (${looked} times)`);
  finish(fails, `a library view's key stays clear of the status pill (${looked} looks)`, "key and status");
})().catch(e => { console.error(e); process.exit(1); });
