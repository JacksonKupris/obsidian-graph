#!/usr/bin/env node
// Subway: a station that has left the pane takes its name with it (names used to be pushed to the edge, beside the wrong
// line), and "Show it" can be undone: Clear and Escape put the map back where it was (Subway personas, 2026-11-28).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  const data = env.data(), names = data.nodes.map(n => n.name);
  for (const [w, h, mobile] of [[1280, 800, false], [390, 844, true]]) {
    const tab = await openPage({ html: env.pageWith(mobile ? "mobile: true," : "", data), mobile });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`${D}.openView("subway")`); await sleep(2500);
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      const cam = async () => JSON.parse(await tab.ev(`JSON.stringify(window.vaultGraph.viewport().cam)`));
      const same = (a, b) => ["k", "tx", "ty"].every(k => Math.abs(a[k] - b[k]) < (k === "k" ? 0.02 : 3));
      // the note names written in one frame
      const drawn = () => tab.ev(`(() => { const all = new Set(${JSON.stringify(names)}), seen = [], real = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t) { if (all.has(t)) seen.push(t); return real.apply(this, arguments); };
        ${D}.drawNow(); CanvasRenderingContext2D.prototype.fillText = real; return seen.length; })()`);
      check(await drawn() > 3, `${w}px: station names are written (the check can fail)`);
      const home = await cam();
      for (const dx of [6000, -6000]) {
        await tab.ev(`window.vaultGraph.restoreViewport({ cam: { tx: ${home.tx + dx} }, moved: true })`); await sleep(250);
        const n = await drawn();
        check(n === 0, `${w}px: no station name is written when every station is off the pane (${dx > 0 ? "right" : "left"}): ${n}`);
      }
      await tab.ev(`window.vaultGraph.restoreViewport({ cam: ${JSON.stringify(home)}, moved: true })`); await sleep(300);
      for (const how of ["Clear", "Escape"]) {
        const before = await cam();
        check(await tab.ev(`(() => { const b = document.querySelector(".vg-today-act"); if (!b || b.hidden || b.textContent !== "Show it") return false; b.click(); return true; })()`), `${w}px: Show it is offered`);
        await sleep(900);
        const during = await cam();
        check(!same(before, during), `${w}px: Show it moves the map (the check can fail)`);
        if (how === "Clear") check(await tab.ev(`(() => { const b = document.querySelector(".vg-status [data-clear]"); if (!b) return false; b.click(); return true; })()`), `${w}px: Clear is offered`);
        else await tab.ev(`document.activeElement.blur(); window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); document.querySelector(".vg-root").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
        await sleep(900);
        const after = await cam();
        check(same(before, after), `${w}px: ${how} puts the map back: ${JSON.stringify({ before: [before.k, before.tx, before.ty], after: [after.k, after.tx, after.ty] })}`);
      }
    } catch (e) { fails.push(`${w}px: ${e.message}`); }
    await tab.close();
  }
  finish(fails, "Subway names leave with their stations, and Show it can be undone", "subway framing");
})();
