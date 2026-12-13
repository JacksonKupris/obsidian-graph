#!/usr/bin/env node
// 2026-12-12: every To do layout wears the front page's design (top bar, cards, the same colours) and only arranges
// To do differently; Projects and Finished look the same whichever layout is chosen. A wrapping row keeps its tick
// beside its words. Phase B (2026-12-12): To do and the Front page are the two layouts; List, Board, One at a time and
// every older name open To do.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const mount = layout => ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { hqFocus: async () => {}, hqMark: async () => {}, openNote: () => {}, setProjectNext: async () => {} }, layout: ${JSON.stringify(layout)} }); })()`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
    for (const layout of ["todo", "front"]) {
      await mount(layout); await sleep(250);
      const where = `${layout}:`;
      check(await ev(`document.querySelector(".vg-hq").classList.contains("is-front") && !!document.querySelector(".vg-hq").dataset.paper`), `${where} not the front page's design`);
      check(await ev(`!document.querySelector(".vg-hq-panel").childElementCount`), `${where} lists sit in the side panel with nothing opened`);
      check(await ev(`!!document.querySelector(".vg-hq-main .vg-hq-sheet .vg-hq-kick")`), `${where} no card with a heading`);
      const apart = await ev(`(() => { const r = [...document.querySelectorAll(".vg-hq-sheet .vg-hq-item")].find(x => x.querySelector(":scope > .vg-hq-tick") && x.offsetWidth); if (!r) return 0; return Math.abs(r.querySelector(".vg-hq-tick").getBoundingClientRect().top - r.querySelector(".vg-hq-a").getBoundingClientRect().top); })()`);
      check(apart < 16, `${where} a tick sits ${Math.round(apart)}px away from its words`);
      for (const screen of ["work", "past"]) {
        await ev(`window.vaultHQ.setScreen("${screen}")`); await sleep(150);
        check(await ev(`!!document.querySelector(${JSON.stringify(screen === "work" ? ".vg-hq-stage, .vg-hq-unblock" : ".vg-hq-strip")})`), `${where} ${screen} is not the shared design`);
      }
      await ev(`window.vaultHQ.setScreen("today")`); await sleep(150);
    }
    for (const old of ["list", "board", "one", "day", "compact", "systems"]) {
      await mount(old); await sleep(200);
      check(await ev(`document.querySelector(".vg-hq").dataset.layout === "todo"`), `a saved "${old}" layout does not open To do`);
    }
    await mount("todo"); await sleep(250);
    check(await ev(`[...document.querySelectorAll('.vg-hq-later > .vg-hq-item')].length > 0 && [...document.querySelectorAll('.vg-hq-later > .vg-hq-item')].every(r => [...r.querySelectorAll(".vg-hq-btn")].some(b => b.textContent === "+ Today"))`), "To do: a pick under Later has no + Today");
    check(await ev(`!!document.querySelector(".vg-hq-needsbox > .vg-hq-kick .vg-hq-badge")`), "To review is not a card like the others");
    check(await ev(`(() => { const s = document.querySelector(".vg-hq-picker"); return [...s.options].map(o => o.value).join() === "todo,front"; })()`), "the layout menu lists something other than To do and Front page");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "every layout shares the front page's design; To do and Front page; ticks beside their words; retired layouts open To do", "layouts");
})();
