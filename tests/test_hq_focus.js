#!/usr/bin/env node
// One question per screen (Jackson, 2026-12-07: the HQ views were noisy and lost focus). The header holds the screen's name,
// Next, search and one menu button; the week strip is Home's; Home's extras and each list's tail are folded, not removed.
const { sleep, checks, finish, openPage, tools } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  let tab;
  try {
    tab = await openPage({ html: env.hqPage("") });
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 20000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    const t = tools(tab, { wait: 150 });
    const seen = `e => !!e && e.getClientRects().length > 0 && !e.closest("details:not([open]) > :not(summary)") && getComputedStyle(e).visibility !== "hidden"`;
    for (const s of ["home", "today", "needs", "people", "projects", "calendar"]) {
      await t.screen(s);
      const r = await tab.ev(`(() => { const seen = ${seen}; return { header: [...document.querySelectorAll(".vg-hq-top button, .vg-hq-top select")].filter(seen).length, menu: !!document.querySelector('.vg-hq-top [data-tray="menu"]'), strip: !!document.querySelector(".vg-hq-strip") }; })()`);
      check(r.menu && r.header <= 4, `${s}: the header is at most Back, Next, Clear and the menu (${r.header} controls)`);
      check(r.strip === (s === "home"), `${s}: the week strip is on Home only`);
    }
    await t.screen("home");
    const home = await tab.ev(`(() => { const seen = ${seen}, more = document.querySelector(".vg-hq-homemore"); return { more: !!more, folded: more && !more.open, extras: !!(more && more.querySelector(".vg-hq-status")), shown: seen(document.querySelector(".vg-hq-homemore .vg-hq-status")), next: seen(document.querySelector(".vg-hq-tile")) }; })()`);
    check(home.next, "Home shows Do next");
    check(home.more && home.folded && home.extras && !home.shown, "Home's extras are on Home, folded until asked for " + JSON.stringify(home));
    // an open fold stays open when new data redraws the screen
    await tab.ev(`document.querySelector(".vg-hq-homemore").open = true; window.vaultHQ.setScreen("home")`); await sleep(150);
    check(await tab.ev(`document.querySelector(".vg-hq-homemore").open`), "an open fold stays open through a redraw");
  } catch (e) { fails.push("crashed: " + e.message); }
  if (tab) await tab.close();
  finish(fails, "each HQ screen shows its own job first", "hq focus");
})();
