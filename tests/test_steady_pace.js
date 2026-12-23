// A view that moves by itself has one pace (paceFps in src/graph/view/30-interact.js): 30 pictures a second in use, 10 once left alone,
// and the same speed of movement on any screen. A game has its full rate only while it is played.
//   node tests/test_steady_pace.js [--vault <dir>]        exit 0 = pass
// The page's clock and frames are run by the test, as a screen that refreshes 60 or 144 times a second, so a slow machine changes nothing.
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
const CLOCK = `(() => {
  let t = performance.now(), queue = new Map(), id = 1e6, seen = false; window.__drawn = 0;
  performance.now = () => t; document.hasFocus = () => true;
  window.requestAnimationFrame = f => { queue.set(++id, f); return id; }; window.cancelAnimationFrame = i => queue.delete(i);
  const cv = document.querySelector(".vg-cv").getContext("2d"), P = CanvasRenderingContext2D.prototype;
  for (const name of ["clearRect", "fillRect"]) { const was = P[name]; P[name] = function (x, y, w, h) { if (this === cv && w >= this.canvas.clientWidth) seen = true; return was.apply(this, arguments); }; }
  // runs the page for so many seconds on a screen of so many hertz: pictures and simulation steps, per second
  window.__run = (seconds, hz) => { const D = window.vaultGraph._debug, s0 = D.simClock(); let drawn = 0, frames = 0;
    for (let i = 0; i < seconds * hz; i++) { t += 1000 / hz; seen = false; const now = [...queue.values()]; queue.clear(); if (now.length) frames++; for (const f of now) f(t); if (seen) drawn++; }
    return { drawn: drawn / seconds, steps: (D.simClock() - s0) / seconds, frames: frames / seconds }; };
  document.querySelectorAll(".vg-tour").forEach(x => x.remove());
})()`;
(async () => {
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug && window.vaultGraph._debug.simClock ? 1 : 0", 60000)) throw new Error("the page did not mount, or says nothing of its simulation clock");
    const run = (s, hz) => tab.ev(`window.__run(${s}, ${hz})`), near = (v, want) => Math.abs(v - want) <= want * 0.12;
    const view = v => tab.ev(`window.vaultGraph._debug.setView(${JSON.stringify(v)})`), touch = () => tab.ev('document.querySelector(".vg-cv").dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 5, clientY: 5 }))');
    // the notes glide in, then a real timer (up to 1.6 s after opening) frames the view: a camera move is drawn at full rate, so let it finish
    const open = async v => { await view(v); await run(3, 60); await sleep(2000); await run(3, 60); };
    await tab.ev(CLOCK);
    await open("cosmos");
    for (const hz of [60, 144]) { const r = await run(4, hz);
      that(`Cosmos in use draws about 30 times a second on a ${hz} Hz screen`, near(r.drawn, 30), JSON.stringify(r));
      that(`and its orbits run at the same speed on a ${hz} Hz screen`, near(r.steps, 60), JSON.stringify(r)); }
    await run(62, 60); const left = await run(4, 60);
    that("left alone for a minute, Cosmos draws about 10 times a second", near(left.drawn, 10), JSON.stringify(left));
    that("and its orbits keep their speed", near(left.steps, 60), JSON.stringify(left));
    await touch(); const back = await run(4, 60);
    that("the mouse over it brings the full rate back", near(back.drawn, 30), JSON.stringify(back));
    // a game: its title screen, then played
    await open("triage");
    const title = await run(4, 60);
    that("a game's opening screen, where nothing moves, is drawn once a second", title.drawn >= 0.5 && title.drawn <= 2, JSON.stringify(title));
    await tab.ev('document.querySelector(".vg-cv").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 5, clientY: 300 }))');
    that("a press on it is drawn at once", (await run(0.05, 60)).drawn > 0);
    await tab.ev('window.vaultGraph._debug.scenes().triage.api.start(["One", "Two"].map(title => ({ key: title, kind: "carried", age: 5, title, why: "Daily", path: "A.md", line: 3, text: title, ids: ["A.md"], date: "2026-10-01" })))');
    const play = await run(4, 60);
    that("played, it has its full rate", play.drawn > 50, JSON.stringify(play));
    await tab.ev('window.vaultGraph._debug.scenes().triage.api.end()');
    that("the end of a game is shown at once", (await run(0.05, 60)).drawn > 0);
    await open("dungeon"); const turning = await run(4, 60);
    that("the Dungeon's opening screen turns, so it keeps the pace of the other views", near(turning.drawn, 30), JSON.stringify(turning));
  } finally { await tab.close(); }
  finish(fails, "Every view keeps one steady pace", "a view draws more than it has to");
})();
