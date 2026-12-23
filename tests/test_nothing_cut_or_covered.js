#!/usr/bin/env node
// 2026-12-14: two faults seen in the view-name pictures. (1) In a narrow panel a chart's labels left of its axis were cut
// off ("75%" read "5%"): chart text grows in the chart's units there, past the room left for it. (2) On a phone a view's
// message (toast) sat over the scene's own buttons. Every chart label is inside its drawing, and a message never covers a
// button row.
// 2026-12-14: it measured 600 ms after opening a view, so a lens that loads its charts later (the neural-net lens runs a
// study first) was read before its charts existed, or between the drawing and the fit: it passed or failed by machine speed.
// It now waits for chartsSettled() (no lens loading, no fit still to run), and a label is cut off on any side. A third
// pass draws chart text in a wide font (Verdana, or DejaVu Sans on Linux), so a fit that only works with narrow fonts fails here.
//   node tests/test_nothing_cut_or_covered.js
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  const WIDE = `Verdana, "DejaVu Sans", sans-serif`;
  for (const [w, h, mobile, font] of [[1100, 800, false, ""], [390, 844, true, ""], [390, 844, true, WIDE]]) {
    const at = font ? `${w}px, wide font` : `${w}px`;
    const tab = await openPage({ html: env.pageWith("", env.data()), mobile });
    const V = "window.vaultGraph._debug";
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      check(await tab.waitFor(`window.vaultGraph && ${V} ? 1 : 0`, 30000), "the graph must mount");
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      if (font) await tab.ev(`document.head.appendChild(Object.assign(document.createElement("style"), { textContent: ${JSON.stringify(`.vg-root svg text { font-family: ${font} !important; }`)} }))`);
      const keys = (await tab.ev(`${V}.allViews().map(v => v.key)`)).filter(k => k.startsWith("lens:"));
      let charts = 0;
      for (const k of keys) {
        await tab.ev(`${V}.openView(${JSON.stringify(k)})`);
        check(await tab.waitFor(`${V}.chartsSettled() ? 1 : 0`, 30000), `${at}, ${k}: the charts must settle (the lens loaded and fitted)`);
        const r = await tab.ev(`(() => { const out = []; for (const s of document.querySelectorAll("svg.vg-sci-chart, svg.vg-st")) { const b = s.getBoundingClientRect(); if (!b.width) continue; out.push("#chart");
          for (const t of s.querySelectorAll("text")) { const r = t.getBoundingClientRect(); if (r.width && (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1)) out.push((t.textContent || "").slice(0, 14)); } } return out; })()`);
        charts += r.filter(x => x === "#chart").length;
        const cut = r.filter(x => x !== "#chart");
        check(!cut.length, `${at}, ${k}: chart labels cut off at an edge: ${[...new Set(cut)].slice(0, 5).join(", ")}`);
      }
      check(charts >= 2, `${at}: at least two charts must show, or this test reads nothing: ${charts}`);
      if (font) continue;   // the wide font is for chart text only
      // a message over a scene's buttons: every view that has a button row, a message shown, and the two must not overlap
      const views = await tab.ev(`${V}.allViews().map(v => v.key)`);
      let rows = 0;
      for (const k of views) {
        await tab.ev(`${V}.openView(${JSON.stringify(k)})`); await sleep(700);
        const has = await tab.ev(`[...document.querySelectorAll(".vgv-controls, .vg-dock")].some(r => r.getBoundingClientRect().height) ? 1 : 0`);
        if (!has) continue; rows++;
        // as tall as the row gets where a font is wider and the hints wrap: a message must follow the row, not a height typed for one computer
        await tab.ev(`document.querySelectorAll(".vgv-controls").forEach(r => { r.style.paddingTop = "60px"; })`);
        await tab.ev(`${V}.toast ? ${V}.toast("A message to check where it sits", "ok") : null`); await sleep(400);
        const hit = await tab.ev(`(() => { const t = document.querySelector(".vg-toast:last-child"); if (!t) return "no message shown"; const a = t.getBoundingClientRect();
          for (const r of document.querySelectorAll(".vgv-controls, .vg-dock")) { const b = r.getBoundingClientRect(); if (b.height && a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left && a.left < b.right) return "covers the buttons"; } return ""; })()`);
        check(!hit, `${w}px, ${k}: a message ${hit}`);
      }
      check(rows >= 2, `${w}px: at least two views with a button row must show, or the message check reads nothing: ${rows}`);
    } finally { await tab.close(); }
  }
  finish(fails, "chart labels stay inside their charts, and messages never cover buttons", "nothing cut or covered");
})();
