#!/usr/bin/env node
// Neural has one look: no screen-style buttons and no readout heading drawn over the picture (plan 2b, 2026-12-26).
//   node tests/test_neural_no_styles.js        exit 0 = pass
const { sleep, checks, finish, openPage, ownBrain } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: false });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await sleep(1500);
    for (const picture of ["library", "plugin"]) {
      if (picture === "plugin") await ownBrain(tab); else await tab.ev(`${D}.openView("neural")`);
      await sleep(1500);
      check(await tab.ev(`${D}.st.view`) === "neural" && await tab.ev(`!!document.querySelector(".vg-lib:not([hidden]) canvas")`) === (picture === "library"), `the ${picture} picture is up (the checks can't pass on another)`);
      for (const sel of [".vg-vision", ".vg-visbtn", ".vg-hud", ".vg-hud-title", ".vg-hud-tele"])
        check(await tab.ev(`!document.querySelector("${sel}")`), `${picture}: ${sel} is still on the page`);
    }
    const card = await tab.ev(`(() => { document.querySelector(".vg-viewhelp").click(); return document.querySelector(".vg-viewcard").textContent; })()`);
    check(!/flashes/i.test(card), "the flat picture has no flashes, so How to read this must not describe them: " + card.slice(0, 120));
    await tab.ev(`(document.querySelector("[data-dim='3d']").click(), 1)`); await sleep(900);
    check(/model of nerve cells/.test(await tab.ev(`document.querySelector(".vg-wrap, body").textContent`)), "the brain still says its pulses come from a model");
  } finally { await tab.close(); }
  finish(fails, "Neural has one look, with nothing drawn over it");
})().catch(e => { console.error(e); process.exit(1); });
