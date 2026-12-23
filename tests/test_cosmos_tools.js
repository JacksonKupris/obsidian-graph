#!/usr/bin/env node
// Cosmos tools: every button shows its name on a phone, Pause and the rest are inside the toolbar on a desktop, and the
// "place it" hint is written once, below the Paused pill (bewildered, returning and phone personas, 2026-11-25).
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  for (const [w, h, mobile] of [[390, 844, true], [1280, 800, false], [900, 700, false]]) {
    const tab = await openPage({ html: env.pageWith(mobile ? "mobile: true," : "", env.data()), mobile });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
      await tab.ev(`${D}.openView("cosmos")`); await sleep(1500);
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      const a = JSON.parse(await tab.ev(`(() => { const dock = document.querySelector(".vg-dock"), d = dock.getBoundingClientRect(), btns = [...dock.querySelectorAll("button")];
        return JSON.stringify({ n: btns.length, unnamed: [...dock.querySelectorAll(".vg-dockbtn")].filter(b => parseFloat(getComputedStyle(b).fontSize) < 9).map(b => b.title.split(":")[0]),
          clipped: btns.filter(b => { const r = b.getBoundingClientRect(); return r.left < d.left - 1 || r.right > d.right + 1; }).map(b => b.textContent.trim()), inside: d.left >= 0 && d.right <= innerWidth }); })()`));
      check(a.n > 10, `${w}px: the toolbar has its buttons`);
      check(!a.unnamed.length, `${w}px: every tool shows its name: ${a.unnamed.join(", ")}`);
      check(a.inside, `${w}px: the toolbar is on screen`);
      if (!mobile) check(!a.clipped.length, `${w}px: no tool is cut off: ${a.clipped.join(", ")}`);
      // Pause and Speed carry the same names, and go through the same speeds, as in the library's views (views/src/play.js)
      const p = JSON.parse(await tab.ev(`(() => { const P = VaultGraphViews.PLAY, s = document.querySelector(".vg-warpbtn"), b = document.querySelector(".vg-pausebtn"), seen = [];
        const said = () => b.textContent.replace(/[^A-Za-z]/g, ""), names = [said(), b.title.split(" (")[0]]; b.click(); names.push(said(), b.title.split(" (")[0]); b.click(); names.push(said());
        for (let i = 0; i < P.SPEEDS.length; i++) { s.click(); seen.push(s.textContent); }
        return JSON.stringify({ names, want: [P.pause.label, P.pause.title, P.play.label, P.play.title, P.pause.label], seen, speeds: P.SPEEDS.map(x => x + "×Speed"), title: s.title === P.speed.title, back: ${D}.st.warp }); })()`));
      check(JSON.stringify(p.names) === JSON.stringify(p.want), `${w}px: the button says Pause, then Play: ${p.names.join(" | ")}`);
      check(p.title && p.seen.slice().sort().join() === p.speeds.slice().sort().join() && p.back === 1, `${w}px: Speed goes through the shared speeds and back to 1: ${p.seen.join(" | ")}`);
      // pause, then pick a tool: the hint is drawn under the pill, and said once
      const b = JSON.parse(await tab.ev(`(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), seen = [], real = CanvasRenderingContext2D.prototype.fillText;
        document.querySelector(".vg-pausebtn").click(); await wait(200);
        CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { if (/TO PLACE/.test(t)) seen.push({ t, y: y + this.canvas.getBoundingClientRect().top }); return real.apply(this, arguments); };
        document.querySelector('.vg-dockbtn[data-body="star"]').click(); ${D}.drawNow(); const toasts = [...document.querySelectorAll(".vg-toast")].map(t => t.textContent);   // read before it can fade
        await wait(200); CanvasRenderingContext2D.prototype.fillText = real;
        const pill = document.querySelector(".vg-pausepill").getBoundingClientRect();
        const dock = document.querySelector(".vg-dock").getBoundingClientRect();
        return JSON.stringify({ hint: seen[0] || null, pill: [pill.top, pill.bottom], dockTop: dock.top, toasts }); })()`));
      check(b.pill[1] > b.pill[0], `${w}px: the Paused pill shows`);
      check(b.hint && b.hint.y > b.pill[1] + 4 && b.hint.y < b.dockTop, `${w}px: the hint is below the pill: ${JSON.stringify(b)}`);
      check(b.hint && (mobile ? /^TAP/ : /^CLICK/).test(b.hint.t), `${w}px: the hint says how to place on this device: ${b.hint && b.hint.t}`);
      check(b.toasts.length > 0 && !b.toasts.some(t => /to place/i.test(t)), `${w}px: the message doesn't repeat the hint: ${b.toasts.join(" | ")}`);
    } catch (e) { fails.push(`${w}px: ${e.message}`); }
    await tab.close();
  }
  finish(fails, "Cosmos tools are named, whole, and the placing hint is clear", "cosmos tools");
})();
