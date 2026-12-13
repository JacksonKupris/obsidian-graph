#!/usr/bin/env node
// 2026-12-12 step 2 of the views overhaul: the panel, dialogs and Customise look like the rest of HQ.
// The panel's Close is a button in its corner, a finished task says when it was done, a dialog's choices sit in an
// even grid, Customise's menus line up and its on/off marks have a space after the tick.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
    // one task finished today, so the Finished screen has a row to open
    await ev(`(() => { const d = VGRules.localDay(new Date()); DATA.hq.journals = [{ path: "Daily/" + d + ".md", date: d, tasks: [{ mark: "x", text: "Fixed the label printer ✅ " + d, line: 1 }] }, ...(DATA.hq.journals || [])]; })()`);
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { hqFocus: async () => {}, hqMark: async () => {}, openNote: () => {}, fetchText: async () => "" }, layout: "list" }); })()`);
    await sleep(250);
    // the panel
    await ev(`document.querySelector(".vg-hq-main .vg-hq-item").click()`); await sleep(200);
    const close = await ev(`(() => { const p = document.querySelector(".vg-hq-panel").getBoundingClientRect(), c = document.querySelector(".vg-hq-panel > .vg-hq-close")?.getBoundingClientRect(), h = document.querySelector(".vg-hq-panel h3").getBoundingClientRect(); return c ? [Math.round(p.right - c.right), Math.round(c.top - p.top), Math.round(h.top - c.top)] : null; })()`);
    check(close && close[0] < 40 && close[1] < 40 && close[2] < 30, `the panel's Close is not a button in its corner: ${JSON.stringify(close)}`);
    await ev(`document.querySelector(".vg-hq-panel > .vg-hq-close").click()`); await sleep(150);
    // a finished task says when it was done
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(200);
    const doneFacts = await ev(`(() => { const r = document.querySelector(".vg-hq-daylist .vg-hq-item.is-done") || document.querySelector(".vg-hq-daylist .vg-hq-item"); if (!r) return "no done row"; r.click(); return [...document.querySelectorAll(".vg-hq-panel p.vg-hq-rest")].map(p => p.textContent).join(" | "); })()`);
    check(/done (today|yesterday|\d+ days ago)/.test(doneFacts), `a finished task does not say when it was done: ${doneFacts}`);
    await ev(`document.querySelector(".vg-hq-panel > .vg-hq-close")?.click(); window.vaultHQ.setScreen("today")`); await sleep(150);
    // Customise
    await ev(`document.querySelector('.vg-hq-custom summary').click()`); await sleep(150);
    const lined = await ev(`(() => { const s = [...document.querySelectorAll(".vg-hq-custom .vg-hq-labelled select")].map(x => Math.round(x.getBoundingClientRect().left)); return s.length > 1 && new Set(s).size === 1; })()`);
    check(lined, "Customise's menus do not line up");
    const gap = await ev(`(() => { const b = document.querySelector('.vg-hq-custom [aria-pressed="true"]'); return b ? parseFloat(getComputedStyle(b, "::before").marginRight) : -1; })()`);
    check(gap > 0, `a tick in Customise touches its word (gap ${gap})`);
    await ev(`document.querySelector('.vg-hq-custom summary').click()`); await sleep(100);
    // a dialog's choices: an even grid
    await ev(`[...document.querySelectorAll(".vg-hq-main button")].find(b => b.textContent.trim() === "Plan my day").click()`); await sleep(250);
    check(await ev(`(() => { const e = document.querySelector(".vg-hq-dialog .vg-hq-end"); return !!e && getComputedStyle(e).display === "grid"; })()`), "a dialog's choices wrap raggedly instead of an even grid");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "the panel, dialogs and Customise look like the rest of HQ", "panels");
})();
