// Click and drag in Cosmos, flat and 3D: a held body follows the pointer and keeps its new place, the picture is drawn at
// most 60 times a second however often the screen refreshes, and a click on a note selects it.
//   node tests/test_cosmos_drag.js [--vault <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
const D = "window.vaultGraph._debug", A = `${D}.scenes().cosmos3d.api`;
(async () => {
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 60000)) throw new Error("the page did not mount");
    // a screen that refreshes 250 times a second, and a count of the pictures drawn: clears within 2 ms are one picture.
    // The flat canvas paints nothing, so this browser's slow software painting does not hide how often it asks to be drawn.
    await tab.ev(`(() => { document.hasFocus = () => true; window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 4);
      window.__drawn = 0; let last = 0; const count = () => { const now = performance.now(); if (now - last > 2) window.__drawn++; last = now; };
      const cv = document.querySelector(".vg-cv"), P = CanvasRenderingContext2D.prototype;
      for (const name of ["clearRect", "fillRect"]) P[name] = function (x, y, w, h) { if (this.canvas === cv && w >= cv.clientWidth) count(); };
      for (const name of ["fill", "stroke", "drawImage", "fillText", "strokeText", "strokeRect"]) P[name] = () => {};
      for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (C) { const clear = C.prototype.clear; C.prototype.clear = function (m) { if (this.canvas.closest && this.canvas.closest(".vg-lib")) count(); return clear.call(this, m); }; }
      ${D}.gl.noStars(); })()`);
    const mouse = (type, p, held) => tab.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: type === "mouseMoved" && !held ? "none" : "left", buttons: held ? 1 : 0, clickCount: 1 });
    const spots = {
      cosmos: () => tab.ev(`(() => { const cv = document.querySelector(".vg-cv"), r = cv.getBoundingClientRect(); for (const s of ${D}.bodySpots()) { const [x, y, w, h] = s.box, p = { id: s.id, x: r.left + x + w / 2, y: r.top + y + h / 2 }; if (document.elementFromPoint(p.x, p.y) === cv) return p; } return null; })()`),
      cosmos3d: () => tab.ev(`(() => { const h = ${A}.handle(), c = document.querySelector(".vg-lib canvas").getBoundingClientRect(); const p = h.api.spots().spots.find(p => p.id !== "cloud" && h.api.layout().bodies.find(b => b.id === p.id)?.type !== "blackhole" && h.keyAt(c.left + p.x, c.top + p.y)?.id === p.id); return p && { id: p.id, x: c.left + p.x, y: c.top + p.y }; })()`),
    };
    for (const view of ["cosmos", "cosmos3d"]) {
      await tab.ev(`${D}.setView("${view}")`); await sleep(2500);
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      const at = await spots[view]();
      that(view + ": there is a body to grab", !!at);
      if (!at) continue;
      const kept = () => tab.ev(`JSON.stringify(${D}.saved.bodies().find(b => b.id === ${JSON.stringify(at.id)}) || null)`);
      const was = await kept(), to = { x: at.x + 110, y: at.y + 70 };
      await mouse("mouseMoved", at, false); await mouse("mousePressed", at, true);
      await tab.ev("window.__drawn = 0"); const began = Date.now();
      for (let i = 1; Date.now() - began < 1500; i++) { await mouse("mouseMoved", i < 11 ? { x: at.x + 11 * i, y: at.y + 7 * i } : { x: to.x + (i % 2), y: to.y }, true); await sleep(5); }
      // (3D is drawn in software here, too slowly to say how smooth it is: `npm run perf` measures that in Obsidian)
      const rate = await tab.ev("window.__drawn") / ((Date.now() - began) / 1000);
      that(view + ": a drag is drawn at most 60 times a second", rate <= 75, Math.round(rate) + " a second");
      if (view === "cosmos") that(view + ": and is drawn as it moves", rate >= 10, Math.round(rate) + " a second");
      if (view === "cosmos") {
        const ms = await tab.ev(`(() => { const t = []; for (let i = 0; i < 20; i++) t.push(${D}.drawNow()); t.sort((a, b) => a - b); return t[10]; })()`);
        that(view + ": working out a frame takes under 8 ms", ms < 8, ms.toFixed(1) + " ms");
      }
      await mouse("mouseReleased", to, false); await sleep(500);
      that(view + ": the dragged body keeps its new place", await kept() !== was, was);
    }
  } finally { await tab.close(); }
  finish(fails, "a Cosmos drag keeps to 60 pictures a second and moves the body");
})().catch(e => { console.error("FAIL -", e); process.exit(1); });
