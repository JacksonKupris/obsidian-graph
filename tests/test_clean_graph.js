#!/usr/bin/env node
// The graph starts clean, on a desktop and a phone: no colour key and no attention rings until Key is pressed, and Escape
// puts both away again.
const { noTour, sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
(async () => {
  for (const mobile of [false, true]) {
    const at = mobile ? "phone" : "desktop", tab = await openPage({ html: env.pageWith("", env.data()), mobile }), D = "window.vaultGraph._debug";
    try {
      check(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
      await noTour(tab);
      await tab.ev(`${D}.setView("2d")`); await sleep(800);
      const state = async () => { await sleep(400); return tab.ev(`(() => { const seen = s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== "none" && r.width > 8 && r.height > 8; };
        return { legend: seen(".vg-legend"), key: seen(".vg-legend-key"), rings: ${D}.ringMarks().n }; })()`); };
      const press = () => tab.ev(`document.querySelector(".vg-legend-key").click()`);
      let s = await state();
      check(!s.legend && s.rings === 0, `${at}: the graph starts with no key and no rings: ${JSON.stringify(s)}`);
      check(s.key, `${at}: there is a Key button to press`);
      await press(); await sleep(200); s = await state();
      check(s.legend && s.rings > 0, `${at}: Key shows the key and the rings: ${JSON.stringify(s)}`);
      const has = c => tab.ev(`(() => { const e = document.querySelector(${JSON.stringify(c)}); return !!e && getComputedStyle(e).display !== "none"; })()`);
      const esc = async () => { await tab.ev(`document.querySelector(".vg-root").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(300); };
      if (!mobile) {
        check(!await has(".vg-lg-attn-names"), "desktop: the reasons stay folded until asked");
        await tab.ev(`document.querySelector(".vg-lg-attn-head").click()`); await sleep(200);
        check(await has(".vg-lg-attn-names") && (await state()).legend, "desktop: the attention entry lists the reasons and leaves the key open");
        await esc();
        check(!await has(".vg-lg-attn-names") && (await state()).legend, "desktop: Escape folds the reasons first");
      }
      await tab.ev(`document.querySelector(".vg-root").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(300); s = await state();
      check(!s.legend && s.rings === 0, `${at}: Escape puts both away: ${JSON.stringify(s)}`);
    } finally { await tab.close(); }
  }
  finish(fails, "The graph starts clean, and Key brings the colour key and the rings");
})();
