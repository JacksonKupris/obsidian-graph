#!/usr/bin/env node
// 2026-12-12: every To do layout wears the front page's design (top bar, cards, the same colours) and only arranges
// To do differently; Projects and Finished look the same whichever layout is chosen. Day, Compact and By system were
// the same list three times and now open as List. A wrapping row keeps its tick beside its words, and One at a time
// shows a handful of actions with the rest behind More.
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
    for (const layout of ["front", "list", "board", "one"]) {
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
    for (const old of ["day", "compact", "systems"]) {
      await mount(old); await sleep(200);
      check(await ev(`document.querySelector(".vg-hq").dataset.layout === "list"`), `a saved "${old}" layout does not open as List`);
    }
    await mount("board"); await sleep(250);
    check(await ev(`[...document.querySelectorAll('[data-zone="choose"] .vg-hq-item')].every(r => [...r.querySelectorAll(".vg-hq-btn")].some(b => b.textContent === "+ Today"))`), "Board: a row to choose from can only be dragged to Today");
    check(await ev(`!!document.querySelector(".vg-hq-needsbox > .vg-hq-kick .vg-hq-badge")`), "Needs you is not a card like the others");
    await mount("one"); await sleep(250);
    check(await ev(`document.querySelectorAll(".vg-hq-focus > .vg-hq-acts .vg-hq-btn").length <= 5`), "One at a time shows every action in a row");
    check(await ev(`!!document.querySelector('.vg-hq-focus details [data-key="onemore"]') || !!document.querySelector('.vg-hq-focus summary[data-key="onemore"]')`), "One at a time has no More for the other actions");
    check(await ev(`(() => { const s = document.querySelector(".vg-hq-picker"); return [...s.options].map(o => o.value).join() === "front,list,board,one"; })()`), "the layout menu lists something other than the four layouts");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "every layout shares the front page's design; four layouts; ticks beside their words; One at a time keeps a handful of actions", "layouts");
})();
