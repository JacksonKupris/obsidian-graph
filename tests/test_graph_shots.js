#!/usr/bin/env node
// Screenshot comparison of the graph's toolbar and note panel, at phone and desktop size. The drawing itself is hidden:
// where notes settle is not part of this picture.
//   node tests/test_graph_shots.js            compare
//   node tests/test_graph_shots.js --approve  the change is wanted: make today's pictures the approved ones
// The sample vault, the clock and the random numbers are fixed, so a difference means the screen changed.
const { openPage, sleep, checks, finish, shotSet, noTour, steady } = require("./kit");
const env = require("./env");

const approve = process.argv.includes("--approve");
const SIZES = [[390, 844], [1366, 900]];
// the same "random" numbers each run
const SEED = "<script>(() => { let s = 1; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; })()</script>";

(async () => {
  const { data } = env.fixedSample(), { fails, ok: check } = checks();
  const shots = shotSet("test_graph_shots.js", { approve, fails });
  // the best-linked note: its panel has the most on it
  const links = new Map(); for (const l of data.links) for (const k of [l.source, l.target]) links.set(k, (links.get(k) || 0) + 1);
  const note = [...links].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0];
  for (const [w, h] of SIZES) {
    const phone = w < 500, html = env.atDay(env.pageWith(phone ? "mobile: true," : "", data)).replace("<script", () => SEED + "<script");
    const tab = await openPage({ html });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: phone });
      if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
      await noTour(tab);
      await tab.ev(`(() => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important} canvas{visibility:hidden!important}"; document.head.append(s); })()`);
      for (const [what, id] of [["toolbar", null], ["panel", note]]) {
        await tab.ev(`(window.vaultGraph._debug.select(${JSON.stringify(id)}), 1)`);
        await tab.ev("document.fonts.ready.then(() => 1)"); await sleep(500);
        // a layout still settling puts a spinner in the status line
        await steady(tab, `document.querySelector(".vg-spin") ? null : document.querySelector(".vg-root").innerText`, { still: 1000, limit: 90000 });
        if (id) check(await tab.ev(`document.querySelector(".vg-root").innerText.includes(${JSON.stringify(data.nodes.find(n => n.id === id).title || data.nodes.find(n => n.id === id).name || "")})`), `${w}: the panel does not name the picked note`);
        await shots.take(tab, `${w}-graph-${what}.png`);
      }
    } catch (e) { fails.push(`${w}: crashed: ${e.message}`); }
    await tab.close();
  }
  finish(fails, shots.end("the toolbar and note panel match their approved pictures"), "shots");
})();
