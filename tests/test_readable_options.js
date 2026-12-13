#!/usr/bin/env node
// 2026-12-13 (Jackson's screenshot): under Glass the Theme menu's open list was pale text on the system's white list.
// A see-through menu box leaves the open list to the system, so every option needs its own solid background and the page's text colour.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
(async () => {
  const { fails, ok: check } = checks();
  const tab = await openPage({ html: env.hqPage("") });
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    for (const paper of ["glass", "night", "warm"]) {
      await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "todo", paper: ${JSON.stringify(paper)} }); })()`); await sleep(250);
      await ev(`document.querySelector(".vg-hq-custom summary").click()`); await sleep(100);
      const r = JSON.parse(await ev(`JSON.stringify((() => { const o = document.querySelector('.vg-hq-custom select[data-key="Theme"] option'); if (!o) return null; const s = getComputedStyle(o);
        const rgb = c => (c.match(/[\\d.]+/g) || []).map(Number), lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        const bg = rgb(s.backgroundColor), fg = rgb(s.color), hi = Math.max(lum(bg), lum(fg)), lo = Math.min(lum(bg), lum(fg));
        return { bg: s.backgroundColor, fg: s.color, solid: bg.length === 3 || bg[3] === 1, ratio: (hi + 0.05) / (lo + 0.05) }; })())`));
      check(r, `${paper}: no Theme menu to check`);
      if (!r) continue;
      check(r.solid, `${paper}: the Theme menu's options have no solid background (${r.bg}), so the system's white shows through`);
      check(r.ratio >= 4.5, `${paper}: the Theme menu's options are hard to read: ${r.fg} on ${r.bg} (${r.ratio.toFixed(1)}:1)`);
    }
  } catch (e) { check(false, e.message); }
  await tab.close();
  finish(fails, "menus' open lists are readable on every look", "readable options");
})();
