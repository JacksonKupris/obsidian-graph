#!/usr/bin/env node
// Neural view: the header's MAPS count is the same number the status line gives as "N maps" (bewildered persona, 0.6.249: MAPS 4 beside 6 maps).
//   node tests/test_neural_maps_count.js        exit 0 = pass
const { sleep, checks, finish, openPage, ownBrain } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await sleep(1500);
    await ownBrain(tab); await sleep(1500);
    const bar = await tab.ev(`(document.querySelector(".vg-status") || {}).textContent || ""`);
    const want = await tab.ev(`${D}.active().filter(n => n.moc).length`), stat = (bar.match(/([0-9]+) maps?/i) || [])[1];
    check(want > 0 && !!stat, "the sample has maps and the status line counts them (the test can't fail without it): " + bar);
    check(+stat === want, `status says ${stat} maps, ${want} are drawn`);
  } finally { await tab.close(); }
  finish(fails, "the header and the status count the same maps");
})().catch(e => { console.error(e); process.exit(1); });
