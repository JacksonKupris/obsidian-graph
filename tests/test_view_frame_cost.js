#!/usr/bin/env node
// What the flat map's frame loop must not redo while the layout settles:
//   the status line is a region a screen reader announces, so it is written only when its words change;
//   theme colours are kept between frames, and a new one still reaches the next frame.
//   node tests/test_view_frame_cost.js        exit 0 = pass
const { sleep, checks, finish, openPage, noTour } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await noTour(tab);
    await tab.ev(`${D}.gl.noStars()`);   // the theme's ink is what the 2D canvas writes with; over the star field it is always night
    await sleep(1500);
    await tab.ev(`(() => { window.__writes = 0; window.__reads = 0;
      new MutationObserver(l => { window.__writes += l.length; }).observe(document.querySelector(".vg-status"), { childList: true });
      const real = CSSStyleDeclaration.prototype.getPropertyValue;
      CSSStyleDeclaration.prototype.getPropertyValue = function (v) { if (v === "--vg-fg") window.__reads++; return real.call(this, v); };
      const sw = document.querySelector("#vg-l-mocs") || document.querySelector(".vg-l-mocs"); if (!sw) throw new Error("the Maps switch is gone"); sw.click(); })()`);
    await sleep(1500);
    const r = await tab.ev(`({ writes: window.__writes, reads: window.__reads })`);
    ok(r.writes <= 3, `the status line was written ${r.writes} times while the layout settled`);
    ok(r.reads <= 3, `a theme colour was looked up ${r.reads} times while nothing changed it`);
    for (const [how, change] of [["the view's style", `document.querySelector(".vg-root").style.setProperty("--vg-fg", "#ff0001")`],
      ["a stylesheet", `(() => { const s = document.createElement("style"); s.textContent = ".vg-root { --vg-fg: #ff0002 !important; }"; document.head.appendChild(s); })()`]]) {
      await tab.ev(`window.__reads = 0; ${change}; ${D}.reheat()`);
      await sleep(600);
      ok(await tab.ev(`window.__reads`) >= 1, `a colour changed through ${how} was not read again`);
    }
  } catch (e) { fails.push(`crashed: ${e.message}`); }
  await tab.close();
  finish(fails, "the frame loop keeps theme colours and leaves an unchanged status line alone");
})();
