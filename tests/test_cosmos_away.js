// Cosmos never stops orbiting. With another program in front it is drawn a few times a second instead of at every frame, and
// goes back to full rate when Obsidian is in front again.
//   node tests/test_cosmos_away.js [--vault <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
(async () => {
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    // frames of the picture in which the canvas was cleared, over two seconds
    await tab.ev(`(() => { window.__front = true; document.hasFocus = () => window.__front; window.__drawn = 0; const cv = document.querySelector(".vg-cv").getContext("2d"), P = CanvasRenderingContext2D.prototype;
      for (const name of ["clearRect", "fillRect"]) { const was = P[name]; let seen = false; P[name] = function (x, y, w, h) { if (this === cv && !seen && w >= this.canvas.clientWidth) { seen = true; window.__drawn++; requestAnimationFrame(() => { seen = false; }); } return was.apply(this, arguments); }; }
      document.querySelectorAll(".vg-tour").forEach(x => x.remove()); window.vaultGraph._debug.setView("cosmos"); })()`);
    const rate = async () => { await sleep(800); const a = await tab.ev("window.__drawn"); await sleep(2000); return (await tab.ev("window.__drawn") - a) / 2; };
    const front = await rate();
    that("in front, Cosmos moves", front > 6, front + " a second");
    await tab.ev("window.__front = false");
    const behind = await rate();
    that("behind another program, at most 4 pictures a second", behind <= 4, behind + " a second");
    await tab.ev("window.__front = true");
    that("in front again, it moves as before", await rate() > 6);
  } finally { await tab.close(); }
  finish(fails, "Cosmos slows down behind another program", "Cosmos keeps working behind another program");
})();
