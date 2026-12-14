#!/usr/bin/env node
// Every theme in the Theme menu, at its own colours, passes every readable check (VGShared.customChecks), in Obsidian's light
// and dark mode, as the colour editor reads them (VGShared.themeBase). 2026-12-14: the light papers set no status colours, so the
// editor showed the dark-theme defaults on Warm's light page (1.3:1). Each paper now carries its own, and a colour a page doesn't
// set starts from a default made readable on that page.
const fs = require("fs"), path = require("path");
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env"), build = require("../build");
const { fails, ok: check } = checks();
(async () => {
  let tab;
  try {
    const S = new Function(`${fs.readFileSync(path.join(build.ROOT, "src/core/shared.js"), "utf8")}; return VGShared;`)();
    for (const [k, cols] of Object.entries(S.PRESET_SETS)) { const bad = S.customChecks(cols).filter(r => !r.ok); check(!bad.length, `${k}'s own colours: ${bad.map(r => `${r.what} ${r.ratio.toFixed(2)}`).join("; ")}`); }
    // a page that sets no colours at all: whatever the editor starts from still reads
    const css = build.buildPlugin(build.loadRules())["styles.css"];
    for (const paper of S.PAPERS.map(p => p[0]).filter(p => p !== "theme"))
      check(new RegExp(`data-paper="${paper}"[^{]*\\{[^}]*--color-green:[^}]*--color-yellow:[^}]*--color-red:[^}]*--color-blue:`).test(css), `the ${paper} paper sets no status and link colours of its own`);
    tab = await openPage({ html: env.hqPage("") });
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    for (const mode of ["theme-light", "theme-dark"]) {
      const out = await tab.ev(`(() => { document.body.classList.remove("theme-dark", "theme-light"); document.body.classList.add("${mode}");
        const keys = [...VGShared.PAPERS.filter(p => p[0] !== "theme").map(p => [p[0], "obsidian"]), ...VGShared.PALETTES.map(p => ["theme", p[0]])], out = [];
        for (const [paper, palette] of keys) { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, paper, palette });
          const base = VGShared.themeBase(document.querySelector(".vg-hq"), palette), bad = VGShared.customChecks(base.cols, base.glow).filter(r => !r.ok);
          out.push([VGShared.themeOf(paper, palette), bad.map(r => r.what + " " + r.ratio.toFixed(2)).join("; ")]); }
        return out; })()`);
      check(out.length >= 18, `${mode}: only ${out.length} themes checked`);
      for (const [k, bad] of out) check(!bad, `${k} in ${mode}: ${bad}`);
    }
    await sleep(10);
  } catch (e) { fails.push("crashed: " + e.stack); }
  if (tab) await tab.close();
  finish(fails, "every theme starts readable at its own colours, light and dark", "theme defaults");
})();
