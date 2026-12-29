#!/usr/bin/env node
// 2026-12-28, on the phone: the title block, the filters and the buttons under them filled about half the screen before
// the first task. On a phone the filters and the screen's tools share one row, and the title is not said twice (the tab
// already names the screen). Also: the Next task card never offers the same button twice.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.hqPage(""), mobile: true });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    for (const screen of ["today", "work", "past"]) {
      await ev(`window.vaultHQ.setScreen("${screen}")`); await sleep(300);
      const at = JSON.parse(await ev(`JSON.stringify((() => { const c = document.querySelector(".vg-hq-controls"), h = document.querySelector(".vg-hq-title h1"), r = h && h.getBoundingClientRect();
        return { buttons: c ? c.querySelectorAll("button").length : 0, row: c ? c.getBoundingClientRect().height : 0, heading: h ? h.textContent : "", seen: r ? r.width * r.height : 0,
          side: document.querySelector(".vg-hq-main").scrollWidth - document.querySelector(".vg-hq-main").clientWidth }; })())`));
      check(at.buttons > 0, `${screen}: no filters to measure`);
      check(at.row <= 56, `${screen}: the filters and tools take ${at.row}px, more than one row`);
      check(at.heading && at.seen <= 4, `${screen}: the title should be there for a screen reader and take no room: ${JSON.stringify(at)}`);
      check(at.side <= 1, `${screen}: the page scrolls sideways by ${at.side}`);
    }
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(300);
    const names = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll(".vg-hq-lead .vg-hq-acts button")].map(b => b.textContent.trim()))`));
    check(names.length && new Set(names).size === names.length, `the Next task card repeats a button: ${names.join(", ")}`);
  } catch (e) { fails.push(String(e)); }
  finish(fails, "HQ phone header");
})();
