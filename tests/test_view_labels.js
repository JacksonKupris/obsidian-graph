#!/usr/bin/env node
// What the Subway map writes stays readable: no two station names touch, and none sits on a station. Read from what the page really draws (fillText on a canvas), on the real view code.
//   node tests/test_view_labels.js [--vault [dir]]        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
// every text drawn in the next repaint, with the box it covers on screen
const CAPTURE = `(() => { const d = window.vaultGraph._debug, p = CanvasRenderingContext2D.prototype, was = p.fillText, out = []; p.fillText = function (t, x, y, m) { const a = this.getTransform().a, w = this.measureText(t).width, al = this.textAlign, left = al === "center" ? x - w / 2 : al === "right" || al === "end" ? x - w : x; out.push({ t: String(t), x: left, y: y - 6, w, h: 12, font: this.font }); return was.call(this, t, x, y, m); };
  try { d.drawNow(); } finally { p.fillText = was; } return out; })()`;
const near = (a, b, gapX, gapY) => a.x < b.x + b.w + gapX && a.x + a.w + gapX > b.x && a.y < b.y + b.h + gapY && a.y + a.h + gapY > b.y;
(async () => {
  const tab = await openPage({ html: env.pageWith("") });
  const D = "window.vaultGraph._debug", ev = e => tab.ev(e);
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.waitFor(`document.querySelector(".vg-tour-card") ? 1 : 0`, 8000);
    await ev(`(() => { const s = [...document.querySelectorAll(".vg-tour-card button")].find(b => b.textContent.trim() === "Skip"); if (s) s.click(); })()`);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1384, height: 860, deviceScaleFactor: 1, mobile: false });

    // ---- Subway
    await ev(`${D}.setView("subway")`); await sleep(2400);
    const texts = await ev(CAPTURE), pos = await ev(`${D}.nodes.filter(n => ${D}.screen(n.id)).map(n => ({ id: n.id, name: n.name, ...${D}.screen(n.id) }))`);
    const names = new Set(pos.map(p => p.name)), clipped = s => [...names].some(n => n === s || (s.endsWith("…") && n.startsWith(s.slice(0, -1))));
    const stations = texts.filter(t => clipped(t.t));
    check(stations.length > 5, `Subway: only ${stations.length} station names drawn`);
    const close = []; stations.forEach((a, i) => stations.slice(i + 1).forEach(b => { if (near(a, b, 6, -2)) close.push(`${a.t} / ${b.t}`); }));
    check(!close.length, `Subway: station names touching (${close.length}): ${close.slice(0, 5).join("; ")}`);
    const onDot = []; stations.forEach(a => pos.forEach(p => { if (p.x > a.x && p.x < a.x + a.w && p.y > a.y && p.y < a.y + a.h) onDot.push(`${a.t} on ${p.name}`); }));
    check(!onDot.length, `Subway: names drawn over a station (${onDot.length}): ${onDot.slice(0, 5).join("; ")}`);

  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "Subway: station names don't touch and none sits on a station");
})();
