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
      // another system's font is wider (GitHub's is): the row has to hold with letters spread out too
      await ev(`document.querySelectorAll(".vg-hq-controls button").forEach(b => { b.style.letterSpacing = "1px"; })`); await sleep(100);
      const at = JSON.parse(await ev(`JSON.stringify((() => { const c = document.querySelector(".vg-hq-controls"), h = document.querySelector(".vg-hq-title h1"), r = h && h.getBoundingClientRect();
        return { buttons: c ? c.querySelectorAll("button").length : 0, row: c ? c.getBoundingClientRect().height : 0, heading: h ? h.textContent : "", seen: r ? r.width * r.height : 0,
          side: document.querySelector(".vg-hq-main").scrollWidth - document.querySelector(".vg-hq-main").clientWidth }; })())`));
      const cut = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll(".vg-hq-controls > * button, .vg-hq-controls summary")].filter(b => b.offsetWidth && !b.closest(".ds-more-body") && b.getBoundingClientRect().right > innerWidth + 1).map(b => b.textContent.trim()))`));
      check(!cut.length, `${screen}: cut off at the screen's edge: ${cut.join(", ")}`);
      check(at.buttons > 0, `${screen}: no filters to measure`);
      check(at.row <= 56, `${screen}: the filters and tools take ${at.row}px, more than one row`);
      check(at.heading && at.seen <= 4, `${screen}: the title should be there for a screen reader and take no room: ${JSON.stringify(at)}`);
      check(at.side <= 1, `${screen}: the page scrolls sideways by ${at.side}`);
    }
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(300);
    const menu = JSON.parse(await ev(`JSON.stringify((() => { const f = document.querySelector(".vg-hq-controls > .vg-hq-fold"); if (!f) return null; f.querySelector("summary").click();
      return [...f.querySelectorAll(".ds-more-body button")].map(b => { const r = b.getBoundingClientRect(); return { name: b.textContent.trim(), on: r.width > 0 && r.left >= 0 && r.right <= innerWidth && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b }; }); })())`));
    check(menu && menu.length && menu.every(b => b.on), `the lesser tools are not all pressable from the menu: ${JSON.stringify(menu)}`);
    const names = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll(".vg-hq-lead .vg-hq-acts button")].map(b => b.textContent.trim()))`));
    check(names.length && new Set(names).size === names.length, `the Next task card repeats a button: ${names.join(", ")}`);
  } catch (e) { fails.push(String(e)); }
  finish(fails, "HQ phone header");
})();
