#!/usr/bin/env node
// 2026-12-12: Jackson picked "Glass" for a sleek, futuristic look: frosted see-through panels over a deep purple-to-teal glow.
// It is one more paper, so it reaches HQ and, with "Use for all of Obsidian", the whole app (sidebars, tabs, dialogs, menus).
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
  // Glass light shares every structure rule and is the theme file's light mode
  check(/body\[data-vg-paper\^="glass"\] \.modal/.test(css), "Glass light doesn't share the dialog rules");
  check(/\.theme-light:not\(\[data-vg-paper\]\):not\(\[data-vg-palette\]\) \{[^}]*--vg-glow/.test(theme), "the theme file has no Glass light for light mode");
  check(!/rgba\(255, 255, 255, 0\.1\); box-shadow/.test(css), "a Glass structure rule still has a dark-only colour written in");
  const tab = await openPage({ html: env.hqPage("") });
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
    check(await ev(`VGShared.PAPERS.some(p => p[0] === "glass") && VGShared.DARK_PAPERS.includes("glass")`), "Glass is not a dark paper in the Colour menu");
    check(await ev(`(() => { const b = document.createElement("div"); VGShared.applyPaper(b, "glass"); return b.classList.contains("theme-dark") && b.dataset.vgPaper === "glass"; })()`), "Glass doesn't switch Obsidian to dark");
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", paper: "glass" }); })()`); await sleep(300);
    const s = JSON.parse(await ev(`JSON.stringify((() => { const hq = document.querySelector(".vg-hq"), lead = document.querySelector(".vg-hq-lead"), main = document.querySelector(".vg-hq-btn.is-primary");
      return { paper: hq.dataset.paper, bg: getComputedStyle(hq).backgroundImage, blur: lead ? getComputedStyle(lead).backdropFilter : "", leadBg: lead ? getComputedStyle(lead).backgroundColor : "", btn: main ? getComputedStyle(main).backgroundImage : "" }; })())`));
    check(s.paper === "glass", `HQ's paper is ${s.paper}, not glass`);
    check(/radial-gradient/.test(s.bg), "HQ has no glow behind it");
    check(/blur/.test(s.blur), "the lead block is not frosted");
    check(/rgba\(.*0\.\d+\)/.test(s.leadBg), `the lead block is solid (${s.leadBg})`);
    check(/gradient/.test(s.btn), "the main button is not a gradient");
    check(await ev(`VGShared.PAPERS.some(p => p[0] === "glass-light") && !VGShared.DARK_PAPERS.includes("glass-light")`), "Glass light is missing or marked dark");
    // one click: picking Glass turns on "Use for all of Obsidian"
    const on = await ev(`(async () => { let on = false; window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", paper: "night", appTheme: { on: () => on, setOn: v => { on = v; }, themes: () => [], current: () => "", choose: () => {} } });
      await new Promise(r => setTimeout(r, 200)); document.querySelector(".vg-hq-nav .vg-hq-fold summary, .vg-hq-fold summary").click(); await new Promise(r => setTimeout(r, 100));
      const s = document.querySelector("[data-palette]"); s.value = "glass-light"; s.onchange(); return on && document.querySelector(".vg-hq").dataset.paper === "glass-light"; })()`);
    check(on, "picking Glass light didn't apply it to HQ and all of Obsidian in one go");
  } catch (e) { check(false, e.message); }
  await tab.close();
  finish(fails, "Glass: frosted panels over a glow, in HQ and across Obsidian", "glass");
})();
