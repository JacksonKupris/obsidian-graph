#!/usr/bin/env node
// Escape after something in the side panel was opened (a count tile, a map's row, a note's row) puts back what was there:
// the panel's tab and scroll, and the camera (persona pass B9). Real page, desktop and phone.
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const D = "window.vaultGraph._debug";
const OPENS = [["the broken links tile", '[data-stat="broken"]'], ["the topics tile", '[data-stat="topics"]'], ["the topic gaps tile", '[data-stat="gaps"]'], ["the unlinked tile", '[data-stat="unlinked"]'], ["a map's row", ".vg-maprow"], ["a note's row", '[data-panel="insights"] [data-id]']];
(async () => {
  const { fails, ok: check } = checks();
  for (const [w, h, mobile] of [[1280, 800, false], [390, 844, true]]) {
    const tab = await openPage({ html: env.pageWith(mobile ? "mobile: true," : "", env.data()), mobile });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await sleep(3000);
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      const state = () => tab.ev(`(() => { const c = window.vaultGraph.viewport().cam, side = document.querySelector(".vg-side"), p = [...document.querySelectorAll("[data-panel]")].find(x => !x.hidden);
        return { k: c.k, tx: c.tx, ty: c.ty, tab: p && p.dataset.panel, lens: !document.querySelector(".vg-lens").hidden, ins: !document.querySelector(".vg-inspector").hidden, multi: ${D}.st.multi ? ${D}.st.multi.size : 0, hl: ${D}.st.highlight ? 1 : 0, side: Math.round(side.getBoundingClientRect().left) }; })()`);
      for (const [what, sel] of OPENS) {
        const before = await state();
        const hit = await tab.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.focus({ preventScroll: true }); e.click(); return true; })()`);
        check(hit, `${w}px: ${what} exists (the test can't fail without it)`); if (!hit) continue;
        await sleep(900);
        const during = await state();
        if (mobile && during.ins) check(await tab.ev(`(() => { const t = document.querySelector(".vg-today"); return !!t && !t.hidden && t.getClientRects().length === 0; })()`), `${w}px: with ${what} opening a panel, the today strip leaves the graph (persona pass R11)`);
        check(JSON.stringify(during) !== JSON.stringify(before), `${w}px: ${what} changes something`);
        for (let i = 0; i < 2; i++) {
          const now = await state(); if (!now.lens && !now.ins && !now.multi && !now.hl && now.tab === before.tab) break;
          await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(900);
        }
        const after = await state();
        const cam = Math.abs(after.k - before.k) < 0.02 && Math.abs(after.tx - before.tx) < 4 && Math.abs(after.ty - before.ty) < 4;
        check(cam && ["tab", "lens", "ins", "multi", "hl"].every(k => after[k] === before[k]), `${w}px: Escape after ${what} puts everything back:\n    before ${JSON.stringify(before)}\n    during ${JSON.stringify(during)}\n    after  ${JSON.stringify(after)}`);
      }
    } catch (e) { fails.push("crashed: " + e.message); }
    await tab.close();
  }
  finish(fails, "Escape puts back what a panel's row or tile changed");
})();
