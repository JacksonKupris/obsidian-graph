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
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { hqFocus: async () => {}, hqMark: async () => {}, openNote: () => {}, fetchText: async () => "" }, layout: "todo" }); })()`);
    await sleep(250);
    // 2026-12-12: the line under the greeting names only counts that are there ("2 done today · 3 to go"), never "0 to go" or "(0 work)"
    const sub = await ev(`document.querySelector(".vg-hq-title p")?.textContent || "none"`);
    check(/ done today/.test(sub) && !/(^|[^0-9])0 (to go|done|work)|work\)/.test(sub), `the line under the greeting shows an empty count: ${sub}`);
    // 2026-12-12: the weather keeps its " · " with it, so a wrapped line never ends in a dot; on a phone it is a line of its own
    const weather = () => ev(`(() => { const p = document.querySelector(".vg-hq-title p"), w = p && p.querySelector(".vg-hq-weather"); if (!w) return "no weather"; const before = [...p.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(""); return [/·\\s*$/.test(before) ? "dot" : "", getComputedStyle(w).display, getComputedStyle(w).paddingLeft].join("|"); })()`);
    check(/^\|inline(-block)?\|0px$/.test(await weather()), `on a wide screen the weather is not inline after the date: ${await weather()}`);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await ev(`window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { fetchText: async () => "" }, layout: "todo" })`); await sleep(250);
    check(await weather() === "|block|0px", `on a phone the weather is not a line of its own, or leaves a dot behind: ${await weather()}`);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { hqFocus: async () => {}, hqMark: async () => {}, openNote: () => {}, fetchText: async () => "" }, layout: "todo" })`); await sleep(250);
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
    // 2026-12-12: Customise offers Obsidian's installed themes and HQ's colour on all of Obsidian, through the host's one switch
    await ev(`(() => { window.__app = { on: false, chose: "" }; window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { fetchText: async () => "" }, layout: "todo",
      appTheme: { on: () => window.__app.on, setOn: v => { window.__app.on = v; }, themes: () => ["Flexoki", "Minimal"], current: () => "Flexoki", choose: t => { window.__app.chose = t; } } }); })()`); await sleep(250);
    await ev(`document.querySelector('.vg-hq-custom summary').click()`); await sleep(150);
    const wide = await ev(`(() => { const b = document.querySelector('.vg-hq-custom [data-key="appwide"]'); if (!b) return "no switch"; b.click(); return window.__app.on && document.querySelector('.vg-hq-custom [data-key="appwide"]').getAttribute("aria-pressed"); })()`);
    check(wide === "true", `Customise has no working "Use for all of Obsidian" switch: ${wide}`);
    const chose = await ev(`(() => { const s = [...document.querySelectorAll(".vg-hq-custom select")].find(x => [...x.options].some(o => o.value === "Minimal")); if (!s) return "no menu"; s.value = "Minimal"; s.onchange ? s.onchange() : s.dispatchEvent(new Event("change")); return window.__app.chose; })()`);
    check(chose === "Minimal", `Customise's Obsidian theme menu does not switch the theme: ${chose}`);
    check(await ev(`(() => { const s = [...document.querySelectorAll(".vg-hq-custom .vg-hq-labelled select")].map(x => Math.round(x.getBoundingClientRect().left)); return s.length === 3 && new Set(s).size === 1; })()`), "Customise's three menus do not line up");
    await ev(`document.querySelector('.vg-hq-custom summary').click()`); await sleep(100);
    // 2026-12-12: one Colour menu; a paper colour and a colour theme are both picked there, and Edit colours shows only with a theme
    await ev(`window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "todo", paper: "night" })`); await sleep(200);
    await ev(`document.querySelector('.vg-hq-custom summary').click()`); await sleep(100);
    const pick = k => ev(`(() => { const s = document.querySelector('.vg-hq-custom select[data-key="Colour"]'); s.value = ${JSON.stringify(k)}; s.onchange(); })()`).then(() => sleep(150));
    check(await ev(`document.querySelectorAll(".vg-hq-custom select").length === 2 && !document.querySelector("[data-editcolors]")`), "Customise has more than Layout and Colour menus, or Edit colours, on a paper colour");
    await pick("ocean");
    check(await ev(`(() => { const r = document.querySelector(".vg-hq"); return !r.dataset.paper && r.dataset.vgPalette === "ocean" && !!document.querySelector("[data-editcolors]"); })()`), "picking Ocean from the Colour menu does not put the Ocean theme on");
    await pick("warm");
    check(await ev(`document.querySelector(".vg-hq").dataset.paper === "warm" && !document.querySelector("[data-editcolors]")`), "picking Warm from the Colour menu does not put the Warm paper on");
    await ev(`document.querySelector('.vg-hq-custom summary').click()`); await sleep(100);
    // a dialog's choices: an even grid
    await ev(`[...document.querySelectorAll(".vg-hq-main button")].find(b => b.textContent.trim() === "Plan my day").click()`); await sleep(250);
    check(await ev(`(() => { const e = document.querySelector(".vg-hq-dialog .vg-hq-end"); return !!e && getComputedStyle(e).display === "grid"; })()`), "a dialog's choices wrap raggedly instead of an even grid");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "the panel, dialogs and Customise look like the rest of HQ", "panels");
})();
