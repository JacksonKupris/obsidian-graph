// Cosmos never stops orbiting, and the flat map keeps moving while its layout settles. With another program in front both are
// drawn a few times a second instead of at every frame, and go back to full rate when Obsidian is in front again.
//   node tests/test_cosmos_away.js [--vault <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
(async () => {
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    // frames of the picture in which the canvas was cleared, over two seconds
    await tab.ev(`(() => { window.__front = true; document.hasFocus = () => window.__front; window.__drawn = 0; const cv = document.querySelector(".vg-cv").getContext("2d"), P = CanvasRenderingContext2D.prototype;
      let seen = false; for (const name of ["clearRect", "fillRect"]) { const was = P[name]; P[name] = function (x, y, w, h) { if (this === cv && !seen && w >= this.canvas.clientWidth) { seen = true; window.__drawn++; requestAnimationFrame(() => { seen = false; }); } return was.apply(this, arguments); }; }
      document.querySelectorAll(".vg-tour").forEach(x => x.remove()); window.vaultGraph._debug.setView("cosmos"); })()`);
    const rate = async () => { await sleep(800); const a = await tab.ev("window.__drawn"); await sleep(2000); return (await tab.ev("window.__drawn") - a) / 2; };
    const front = await rate();
    that("in front, Cosmos moves", front > 6, front + " a second");
    await tab.ev("window.__front = false");
    const behind = await rate();
    that("behind another program, at most 4 pictures a second", behind <= 4, behind + " a second");
    await tab.ev("window.__front = true");
    that("in front again, it moves as before", await rate() > 6);
    // the flat map, settling: pictures drawn over the first second and a half, then whether it comes to rest
    await tab.ev('window.vaultGraph._debug.setView("2d")'); await sleep(8000);
    const settling = async front => { await tab.ev(`window.__front = ${front}; window.__drawn = 0; window.__ticks = 0; window.vaultGraph._debug.reheat()`); await sleep(1500); return tab.ev("window.__drawn"); };
    // against the frames the browser offered, not a fixed number: a slow machine offers few, and a slowed map draws few of many
    await tab.ev('(() => { window.__ticks = 0; const t = () => { window.__ticks++; requestAnimationFrame(t); }; requestAnimationFrame(t); })()');
    const seen = await settling(true), offered = await tab.ev("window.__ticks");
    that("in front, a settling map is drawn as it moves", seen >= 3 && seen > offered / 5, seen + " pictures of " + offered);
    await sleep(8000);
    const unseen = await settling(false);
    that("behind another program, a settling map is drawn at most 3 times a second", unseen >= 1 && unseen <= 6, unseen + " pictures");
    // the layout settles a step a frame, so it takes longer on a slow machine and behind another program: wait for it, within a limit
    const still = async () => { const a = await tab.ev("window.__drawn"); await sleep(1500); return await tab.ev("window.__drawn") === a; };
    let rest = false;
    for (const end = Date.now() + 60000; !rest && Date.now() < end;) rest = await still();
    that("and it comes to rest", rest);
  } finally { await tab.close(); }
  finish(fails, "Cosmos and a settling map slow down behind another program", "drawing goes on behind another program");
})();
