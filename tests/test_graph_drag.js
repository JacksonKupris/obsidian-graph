// Click and drag on the graph, 2D and 3D: a held note follows the pointer and the rest of the layout comes to rest under it,
// the picture is drawn at most 60 times a second however often the screen refreshes, and a click selects the note.
//   node tests/test_graph_drag.js [--vault <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
(async () => {
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    // a screen that refreshes 250 times a second, and a count of the pictures drawn (the canvas cleared whole)
    await tab.ev(`(() => { document.querySelectorAll(".vg-tour").forEach(x => x.remove()); document.hasFocus = () => true;
      window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 4);
      window.__drawn = 0; const cv = document.querySelector(".vg-cv"), P = CanvasRenderingContext2D.prototype;
      // nothing is painted, so this browser's slow software painting does not hide how often the graph asks to be drawn
      // one picture may clear the canvas more than once: clears within 2 ms of each other are one
      let last = 0; for (const name of ["clearRect", "fillRect"]) P[name] = function (x, y, w, h) { if (this.canvas !== cv || w < cv.clientWidth) return; const now = performance.now(); if (now - last > 2) window.__drawn++; last = now; };
      for (const name of ["fill", "stroke", "drawImage", "fillText", "strokeText", "strokeRect"]) P[name] = () => {};
      window.vaultGraph._debug.gl.noStars(); })()`);
    const mouse = (type, p, held) => tab.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: type === "mouseMoved" && !held ? "none" : "left", buttons: held ? 1 : 0, clickCount: 1 });
    const moving = () => tab.ev("window.vaultGraph._debug.moving()");
    const rest = async limit => { for (const end = Date.now() + limit; Date.now() < end;) { if (!await moving()) return true; await sleep(250); } return false; };
    const spot = id => tab.ev(`(() => { const r = document.querySelector(".vg-cv").getBoundingClientRect(), p = window.vaultGraph._debug.noteSpot(${JSON.stringify(id)}); return p && { x: p.x + r.left, y: p.y + r.top }; })()`);
    // a note with nothing over it
    const grab = () => tab.ev(`(() => { const cv = document.querySelector(".vg-cv"), r = cv.getBoundingClientRect(); for (let y = r.top + 120; y < r.bottom - 120; y += 5) for (let x = r.left + 80; x < r.right - 220; x += 5) {
      const id = window.vaultGraph._debug.noteAt(x - r.left, y - r.top); if (id && document.elementFromPoint(x, y) === cv) return { x, y, id }; } return null; })()`);
    for (const view of ["2d", "3d"]) {
      await tab.ev(`window.vaultGraph._debug.setView("${view}")`); await sleep(1500);
      that(view + ": the layout comes to rest before the test", await rest(60000));
      const at = await grab();
      if (!at) { that(view + ": there is a note to grab", false); continue; }
      const to = { x: at.x + 140, y: at.y + 90 };
      await mouse("mouseMoved", at, false); await mouse("mousePressed", at, true);
      await tab.ev("window.__drawn = 0"); const began = Date.now();
      for (let i = 1; Date.now() - began < 1500; i++) { await mouse("mouseMoved", i < 10 ? { x: at.x + 14 * i, y: at.y + 9 * i } : { x: to.x + (i % 2), y: to.y }, true); await sleep(5); }
      const rate = await tab.ev("window.__drawn") / ((Date.now() - began) / 1000);
      that(view + ": a drag is drawn at most 60 times a second", rate <= 75, Math.round(rate) + " a second");
      that(view + ": and is drawn as it moves", rate >= 10, Math.round(rate) + " a second");
      const held = await spot(at.id);
      that(view + ": the held note follows the pointer", held && Math.hypot(held.x - to.x, held.y - to.y) < 40, JSON.stringify({ held, to }));
      that(view + ": held still, the layout comes to rest", await rest(20000));
      await tab.ev("window.__drawn = 0"); await sleep(1500);
      const still = await tab.ev("window.__drawn");
      that(view + ": held still, nothing is redrawn", still <= 2, still + " pictures");
      await mouse("mouseReleased", to, false);
      that(view + ": let go, it settles again", await rest(30000));
      // a click (no drag) on a note selects it
      const again = await grab();
      await mouse("mouseMoved", again, false); await mouse("mousePressed", again, true); await mouse("mouseReleased", again, false);
      that(view + ": a click selects the note", await tab.waitFor(`document.querySelector(".has-inspector") ? 1 : 0`, 5000));
      await tab.ev(`window.vaultGraph._debug.select(null)`);
    }
  } finally { await tab.close(); }
  finish(fails, "a graph drag keeps to 60 pictures a second and rests when held still");
})();
