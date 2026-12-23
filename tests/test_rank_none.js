#!/usr/bin/env node
// A note that no route runs through has no rank (2D persona round, 2026-11-28: "tied #33 most connecting" was the rank
// shared by every note with a score of zero).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const data = env.data(), tab = await openPage({ html: env.pageWith("", data), mobile: false });
  const tile = () => tab.ev("(() => { const t = [...document.querySelectorAll('.vg-inspector *')].find(e => !e.children.length && e.textContent.trim() === 'most connecting'); return t ? t.parentElement.textContent.trim() : document.querySelector('.vg-inspector .vg-ins-title') ? '(no tile)' : '(no panel)'; })()");
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    check(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the page must be up");
    await sleep(800);
    const real = data.nodes.filter(n => !n.ghost && !n.moc && !n.person && !n.isolated);
    const none = real.find(n => !n.bc), top = real.slice().sort((a, b) => (b.bc || 0) - (a.bc || 0))[0];
    check(!!none && !!top && top.bc > 0, "the sample needs a note with no routes and one with some");
    for (const [n, re, what] of [[none, /^\(no tile\)$/, "no routes: no rank, so no tile"], [top, /#1\s*most connecting/, "the top note keeps its rank"]]) {
      await tab.ev("window.vaultGraph._debug.select(" + JSON.stringify(n.id) + ")"); await sleep(700);
      const t = await tile();
      check(re.test(t), what + ": " + n.name + " reads " + JSON.stringify(t));
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "Only notes that routes run through are ranked", "rank none");
})();
