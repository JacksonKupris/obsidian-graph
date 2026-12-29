// Where stars crowd together, their names never print over each other: the picked star and the fullest ones are named, the rest wait for room.
//   node tests/test_cosmos_names_apart.js        exit 0 = pass
// The names are read as the page draws them, so a name drawn without asking for its place is caught too.
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
const WATCH = `(() => { const cv = document.querySelector(".vg-cv"), P = CanvasRenderingContext2D.prototype, was = P.fillText; window.__said = []; window.__plates = []; const rect = P.fillRect;
  P.fillRect = function (x, y, w, h) { if (this.canvas === cv && w < 600 && h < 60) window.__plates.push([x, y, w, h]); return rect.apply(this, arguments); };
  P.fillText = function (t, x, y) { if (this.canvas === cv && this.textBaseline === "top" && this.textAlign === "center") { const w = this.measureText(t).width; window.__said.push([String(t), x - w / 2, y, w, 9]); } return was.apply(this, arguments); }; })()`;
(async () => {
  for (const [w, h, mobile] of [[1280, 800, false], [390, 780, true]]) {
    const tab = await openPage({ html: env.pageWith("", env.data()), mobile });
    try {
      if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      await tab.ev('window.vaultGraph._debug.openView("cosmos")');
      // wait for what is drawn, not a fixed time: on a busy machine the view was not up yet and no star was placed
      if (!await tab.waitFor("window.vaultGraph._debug.bodySpots().length ? 1 : 0", 60000)) throw new Error("Cosmos drew no stars of its own");
      const seeded = await tab.ev("window.vaultGraph._debug.bodySpots().length");
      // five stars in one small patch, in the middle of the view
      await tab.ev(`(() => { const D = window.vaultGraph._debug; for (const [x, y] of [[0, 0], [14, 6], [-12, 10], [8, -14], [-6, -10]]) D.placeBody("star", ${w / 2} + x, ${h / 2} + y); })()`);
      if (!await tab.waitFor(`window.vaultGraph._debug.bodySpots().length >= ${seeded + 5} ? 1 : 0`, 60000)) throw new Error("the five stars were not placed");
      await sleep(600); await tab.ev(WATCH);
      const r = await tab.ev(`(() => { const D = window.vaultGraph._debug; window.__said = []; window.__plates = []; D.drawNow();
        const T = window.__said.filter(t => t[1] + t[3] > 0 && t[1] < ${w} && t[2] > 0 && t[2] < ${h}), hits = [];
        T.forEach((a, i) => T.slice(i + 1).forEach(b => { if (a[1] < b[1] + b[3] - 1 && a[1] + a[3] - 1 > b[1] && a[2] < b[2] + b[4] && a[2] + a[4] > b[2]) hits.push(a[0] + " / " + b[0]); }));
        const bare = D.bodySpots().filter(({ box: [x, y, w, h] }) => !window.__plates.some(p => p[0] <= x && p[1] <= y && p[0] + p[2] >= x + w && p[1] + p[3] >= y + h - 3)).length;
        return { bare, said: T.length, spots: D.bodySpots().length, hits: hits.slice(0, 6), count: hits.length }; })()`);
      that(`${w}px: names are drawn`, r.said > 1 && r.spots > 0, JSON.stringify(r));
      that(`${w}px: every star's name has a dark backing, so it reads over a glow`, r.bare === 0, JSON.stringify(r));
      that(`${w}px: no two names overlap`, r.count === 0, JSON.stringify(r));
    } finally { await tab.close(); }
  }
  finish(fails, "Star names keep clear of each other", "star names print over each other");
})();
