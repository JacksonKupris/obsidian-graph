#!/usr/bin/env node
// Subway says only what it draws: black interchange rings are named in the key only when a station has one, a busier note
// is a visibly bigger station, the help says what a line is, and the headline gives its time window (Subway personas, 2026-11-28).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  for (const [joined, W, H] of [[false, 1280, 800], [true, 1280, 800], [false, 760, 520]]) {
    // the same vault, with no note joining two topics, then with one that does
    const data = env.data();
    data.nodes.forEach(n => { n.bridge = false; n.recent = 0; });
    data.links = data.links.filter(l => { const c = id => data.nodes.find(n => n.id === id).cluster; return l.kind !== "link" || c(l.source) === c(l.target); });
    // every other note was named in 14 dailies, the rest in none, so whichever notes become stations, both kinds are there
    data.nodes.forEach((n, i) => { if (i % 2) n.recent = 14; });
    if (joined) data.nodes.forEach(n => { n.bridge = true; });
    const name = (joined ? "joined" : "apart") + " " + W;
    const tab = await openPage({ html: env.pageWith("", data), mobile: false });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`${D}.openView("subway")`); await sleep(2500);
      const words = await tab.ev(`[document.querySelector(".vg-legend").textContent, document.querySelector(".vg-viewcard").textContent, document.querySelector(".vg-today-text").textContent, [...document.querySelectorAll(".vg-toast")].map(t => t.textContent).join(" ")].join(" ¦ ")`);
      const [legend, help, today, toasts] = words.split(" ¦ ");
      check(/line = topic/.test(legend), `${name}: the key shows (the check can fail): ${legend}`);
      check(/connects topics/.test(legend) === joined, `${name}: "connects topics" is in the key only when a station has the ring: ${legend}`);
      check(!/black-ringed/.test(toasts), `${name}: the opening message doesn't promise rings: ${toasts}`);
      check(/second word/i.test(help), `${name}: the help says where a two-word name comes from: ${help}`);
      check(/neighbours/i.test(help), `${name}: the help says neighbours needn't be linked: ${help}`);
      check(/last 30 days/.test(help) && /bigger/i.test(help), `${name}: the help says what makes a station bigger: ${help}`);
      check(/last 30 days/.test(today), `${name}: the headline gives its time window: ${today}`);
      await tab.ev(`${D}.drawNow()`);
      const r = JSON.parse(await tab.ev(`JSON.stringify(${D}.subwayStations())`));
      const recent = new Set(data.nodes.filter(n => n.recent).map(n => n.id)), busy = r.filter(x => recent.has(x.id)), quiet = r.filter(x => !recent.has(x.id));
      check(busy.length > 2 && quiet.length > 2, `${name}: there are busy and quiet stations (${busy.length}, ${quiet.length})`);
      const mean = l => l.reduce((t, x) => t + x.r, 0) / Math.max(1, l.length);
      if (!joined) check(Math.min(...busy.map(x => x.r)) > Math.max(...quiet.map(x => x.r)) * 1.4, `a note named in 14 dailies is visibly bigger: ${mean(busy).toFixed(1)} against ${mean(quiet).toFixed(1)}`);
    } catch (e) { fails.push(`${name}: ${e.message}`); }
    await tab.close();
  }
  finish(fails, "Subway says only what it draws", "subway words");
})();
