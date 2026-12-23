#!/usr/bin/env node
// 2026-12-12: Jackson picked "Glass" for a sleek, futuristic look: frosted see-through panels over a deep purple-to-teal glow.
// It is one more paper, so it reaches HQ and the whole app (sidebars, tabs, dialogs, menus).
const fs = require("fs"), path = require("path");
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
(async () => {
  const { fails, ok: check } = checks();
  const build = require("../build"), css = build.buildPlugin(build.loadRules())["styles.css"];
  const glassRules = css.split("}").filter(r => /data-vg-paper\^?="glass/.test(r));
  check(glassRules.length > 0, "no CSS for body[data-vg-paper=\"glass\"]");
  for (const part of [".vg-root", ".inline-title", ".status-bar", ".workspace-split", ".modal", ".menu", ".prompt", ".workspace-tab-header-container"])
    check(glassRules.some(r => r.includes(part) && /backdrop-filter|background|--vg-panel/.test(r)), `Glass leaves Obsidian's ${part} solid`);
  // the theme file on its own (plugin off): dark mode is Glass unless HQ sets a paper
  const theme = build.buildTheme()["theme.css"];
  check(/\.theme-dark:not\(\[data-vg-paper\]\):not\(\[data-vg-palette\]\) \{[^}]*--vg-glow: radial-gradient/.test(theme) && /body:not\(\[data-vg-paper\]\):not\(\[data-vg-palette\]\) \.app-container \{[^}]*var\(--vg-glow\)/.test(theme), "the Vault Modern theme file has no Glass for dark mode");
  check(/body:not\(\[data-vg-paper\]\):not\(\[data-vg-palette\]\) \.modal[^{]*\{[^}]*backdrop-filter/.test(theme), "the theme file's dialogs are not frosted");
  check(!/\.theme-dark:not\(\[data-vg-paper\]\) [.{]/.test(theme), "the theme file's Glass covers a colour theme picked in HQ");
  // in light mode Glass has its own colours, on the same structure rules
  check(/body\.theme-light\[data-vg-paper="glass"\]/.test(css), "Glass has no colours for Obsidian's light mode");
  check(/\.theme-light:not\(\[data-vg-paper\]\):not\(\[data-vg-palette\]\) \{[^}]*--vg-glow/.test(theme), "the theme file has no Glass light for light mode");
  check(!/rgba\(255, 255, 255, 0\.1\); box-shadow/.test(css), "a Glass structure rule still has a dark-only colour written in");
  const tab = await openPage({ html: env.hqPage("") });
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
    check(await ev(`VGShared.PAPERS.some(p => p[0] === "glass") && VGShared.MODE_PAPERS.includes("glass") && !VGShared.PAPERS.some(p => /glass-/.test(p[0]))`), "Glass is not one entry that follows the mode");
    check(await ev(`(() => { const b = document.createElement("div"); b.classList.add("theme-light"); VGShared.applyPaper(b, "night"); VGShared.applyPaper(b, "glass"); return b.classList.contains("theme-light") && !b.classList.contains("theme-dark") && b.dataset.vgPaper === "glass"; })()`), "Glass doesn't keep Obsidian's own light or dark mode");
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", paper: "glass" }); })()`); await sleep(300);
    const s = JSON.parse(await ev(`JSON.stringify((() => { const hq = document.querySelector(".vg-hq"), lead = document.querySelector(".vg-hq-lead"), main = document.querySelector(".vg-hq-btn.is-primary");
      return { paper: hq.dataset.paper, bg: getComputedStyle(hq).backgroundImage, blur: lead ? getComputedStyle(lead).backdropFilter : "", leadBg: lead ? getComputedStyle(lead).backgroundColor : "", btn: main ? getComputedStyle(main).backgroundImage : "" }; })())`));
    // colours edited in dark mode stay in dark mode: light mode has its own set
    check(await ev(`(() => { const was = document.body.className, map = { glass: { text: "#e2e9e8" } }; const of = m => { document.body.classList.toggle("theme-light", m === "light"); document.body.classList.toggle("theme-dark", m !== "light"); return VGShared.editsOf(map, VGShared.themeOf("glass")).text || "none"; };
      const r = of("dark") + " " + of("light"); document.body.className = was; return r; })()`) === "#e2e9e8 none", "Glass colours edited in dark mode are put on the light page too");
    check(s.paper === "glass", `HQ's paper is ${s.paper}, not glass`);
    check(/radial-gradient/.test(s.bg), "HQ has no glow behind it");
    check(/blur/.test(s.blur), "the lead block is not frosted");
    check(/rgba\(.*0\.\d+\)/.test(s.leadBg), `the lead block is solid (${s.leadBg})`);
    check(/gradient/.test(s.btn), "the main button is not a gradient");
    // one menu: picking Glass light is the look of HQ and, through the plugin, all of Obsidian; there is no separate switch
    const on = await ev(`(async () => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", paper: "night", onPaper: p => { window.__paper = p; }, appTheme: { themes: () => ["Flexoki"], current: () => "Flexoki", choose: () => {} } });
      await new Promise(r => setTimeout(r, 200)); document.querySelector(".vg-hq-custom summary").click(); await new Promise(r => setTimeout(r, 100));
      const s = document.querySelector("[data-palette]"); s.value = "glass"; s.dispatchEvent(new Event("change", { bubbles: true })); return window.__paper === "glass" && document.querySelector(".vg-hq").dataset.paper === "glass" && !document.querySelector('[data-key="appwide"]'); })()`);
    check(on, "picking Glass in the Theme menu didn't make it the look");
  } catch (e) { check(false, e.message); }
  await tab.close();
  finish(fails, "Glass: frosted panels over a glow, in HQ and across Obsidian", "glass");
})();
