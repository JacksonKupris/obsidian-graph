#!/usr/bin/env node
// Edit colours on every theme (Jackson, 2026-12-13): the edits are saved per theme, on top of that theme, in one map
// ({ glass: { accent: "#..." } }); only the changed colours are kept. They survive a theme switch and a reload, Reset to default
// gives the theme's exact colours back, the menu says "(edited)", Glass's glow and backdrop can be changed, an edit that is hard to
// read can't be saved, and the edits reach all of Obsidian (<body>) through the plugin's one theme path, syncAppTheme.
// Property tests: random edits on random themes are either refused or save colours that read (in the rules, and as rendered).
const fs = require("fs"), path = require("path");
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env"), stub = require("./plugin_stub"), build = require("../build");
const { fails, ok: check } = checks();
const read = f => fs.readFileSync(path.join(build.ROOT, f), "utf8");
const rnd = (seed => () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; })(20261213);
const hex = () => "#" + [0, 0, 0].map(() => Math.floor(rnd() * 256).toString(16).padStart(2, "0")).join("");
(async () => {
  let tab;
  try {
    const S = new Function(`${read("src/core/shared.js")}; return VGShared;`)();
    check(typeof S.saveEdits === "function" && typeof S.editsOf === "function" && typeof S.blocking === "function", "VGShared has saveEdits, editsOf and blocking");
    // ---- the rules
    const night = { cols: ["#151412", "#1f1d1a", "#eee8da", "#e0897a", "#87c06a", "#e0b43a", "#f2776b", "#6aa8ee"] };
    const saved = S.saveEdits({ warm: { text: "#000000" } }, "night", night, night.cols.map((c, i) => (i === 3 ? "#F0A090" : c)));
    check(JSON.stringify(saved) === JSON.stringify({ warm: { text: "#000000" }, night: { accent: "#f0a090" } }), "saving keeps only the changed colour, per theme, and other themes' edits: " + JSON.stringify(saved));
    check(S.saveEdits(saved, "night", night, night.cols) && !("night" in S.saveEdits(saved, "night", night, night.cols)), "saving the theme's own colours removes its edits");
    check(S.saveEdits({}, "night", night, night.cols.map((c, i) => (i === 2 ? "#202020" : c))) === null, "dark text on the dark Night page is refused");
    check(JSON.stringify(S.editsOf({ night: { accent: "#ABCDEF", page: "red", nope: "#000000" } }, "night")) === '{"accent":"#abcdef"}', "editsOf keeps known colours, as lowercase hex");
    check(S.isEdited(saved, "night") && !S.isEdited(saved, "glass") && !S.isEdited({ custom: { page: "#000000" } }, "custom"), "isEdited says which themes have edits (Custom has none)");
    check(S.themeOf("glass", "midnight") === "glass" && S.themeOf("theme", "midnight") === "midnight" && S.themeOf("theme", "custom:#101010,#202020,#eeeeee,#ff8800") === "custom", "themeOf names the Theme menu's entry");
    const fix = S.fixFor(night.cols.map((c, i) => (i === 2 ? "#3a3a3a" : c)), undefined, "Text on the page");
    check(fix && fix.slot === 2 && fix.lighter && S.contrast(fix.colour, night.cols[0]) >= 4.5, "the fix for hard-to-read text makes the text lighter, just enough: " + JSON.stringify(fix));
    // property: random edits on random themes (every preset, the custom default, and Glass's colours with its glow) are refused or read
    const bases = [...Object.values(S.PRESET_SETS).map(c => ({ cols: c.slice() })), night, { cols: S.CUSTOM_DEFAULT.slice() },
      { cols: ["#0d0c18", "#15132a", "#eceaf6", "#8b6cff", "#87c06a", "#e0b43a", "#f2776b", "#6aa8ee", "#7040d6", "#1280aa", "#07070d"], glow: [0.55, 0.5], end: "#3fb8e6" }];
    let refused = 0, kept = 0, bad = "";
    for (let n = 0; n < 3000; n++) {
      const base = bases[Math.floor(rnd() * bases.length)], cols = base.cols.slice(), k = 1 + Math.floor(rnd() * 3);
      for (let j = 0; j < k; j++) cols[Math.floor(rnd() * cols.length)] = hex();
      const next = S.saveEdits({}, "t", base, cols);
      if (!next) { refused++; continue; }
      kept++; const e = S.editsOf(next, "t"), shown = S.withEdits(base, e), changed = Object.keys(e).map(s => S.EDIT_SLOTS.findIndex(x => x[0] === s));
      const hard = S.customChecks(shown, base.glow).filter(r => !r.ok && r.uses.some(i => changed.includes(i)));
      if (hard.length && !bad) bad = `${cols.join(",")}: ${hard[0].what}`;
      if (shown.some((c, i) => c !== cols[i].toLowerCase()) && !bad) bad = `saved ${JSON.stringify(e)} doesn't give back ${cols.join(",")}`;
    }
    check(!bad && refused > 100 && kept > 100, `3000 random edits are refused or read (${kept} kept, ${refused} refused): ${bad}`);

    // ---- all of Obsidian: the plugin's one theme path puts the edits on <body>
    const { Plugin } = stub.load(env.rules), P = Plugin.prototype, props = {}, cls = new Set(["theme-dark"]);
    global.document = { body: { dataset: {}, classList: { contains: c => cls.has(c), toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } }, style: { setProperty: (k, v) => { props[k] = v; }, removeProperty: k => { delete props[k]; } } } };
    const p = Object.create(P); p.settings = { hqPaper: "theme", hqPalette: "midnight" }; p.saveSettings = async () => { p.saved = (p.saved || 0) + 1; };
    check(typeof P.setThemeEdits === "function", "the plugin has setThemeEdits");
    if (typeof P.setThemeEdits === "function") {
      p.syncAppTheme(); const own = props["--interactive-accent"];
      p.setThemeEdits({ midnight: { accent: "#ff9900" } });
      check(props["--interactive-accent"] === "#ff9900" && p.saved === 1 && p.settings.hqThemeEdits.midnight.accent === "#ff9900", "an edit to Midnight is on <body> and saved: " + props["--interactive-accent"]);
      p.setPalette("forest"); check(props["--interactive-accent"] !== "#ff9900","another theme doesn't carry Midnight's edit");
      p.setPalette("midnight"); check(props["--interactive-accent"] === "#ff9900", "back on Midnight, its edit is back");
      p.setPaper("night"); p.setThemeEdits({ midnight: { accent: "#ff9900" }, night: { page: "#000000" } });
      check(props["--background-primary"] === "#000000" && document.body.dataset.vgPaper === "night", "an edit to a page colour (Night) is on <body> too");
      p.setPaper("theme"); p.setThemeEdits({}); check(props["--interactive-accent"] === own, "with the edits reset, <body> has Midnight's own accent again");
    }

    // ---- HQ: the dialog, the menu, switching, reloading, resetting, Glass
    tab = await openPage({ html: env.hqPage("") });
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
    const ev = js => tab.ev(js);
    const VARS = JSON.stringify(Object.keys(S.customVars(S.CUSTOM_DEFAULT)).concat(["--vg-glow-a", "--vg-glow-b", "--vg-base", "--vg-glass-accent"]));
    const mount = (o, edits) => ev(`(() => { window.__edits = []; window.__map = ${JSON.stringify(edits || {})}; window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", ${o}, edits: window.__map, onEdits: m => { window.__edits.push(m); window.__map = m; }, onPaper: p => { window.__paper = p; } }); })()`).then(() => sleep(250));
    const vars = () => ev(`(() => { const s = getComputedStyle(document.querySelector(".vg-hq")); return Object.fromEntries(${VARS}.map(k => [k, s.getPropertyValue(k).trim()])); })()`);
    const accent = () => ev(`getComputedStyle(document.querySelector(".vg-hq")).getPropertyValue("--interactive-accent").trim()`);
    const openMenu = () => ev(`(() => { const s = document.querySelector(".vg-hq-custom summary"); if (s && !s.parentElement.open) s.click(); })()`).then(() => sleep(100));
    const label = k => ev(`(() => { const o = document.querySelector('select[data-palette] option[value="${k}"]'); return o ? o.textContent : ""; })()`);
    const openEditor = () => openMenu().then(() => ev(`(() => { const b = document.querySelector("[data-editcolors]"); if (!b) return false; b.click(); return true; })()`)).then(r => sleep(200).then(() => r));
    const setColour = (i, v) => ev(`(() => { const x = document.querySelector('[data-colour="${i}"]'); x.value = ${JSON.stringify(v)}; x.dispatchEvent(new Event("input", { bubbles: true })); })()`).then(() => sleep(100));
    const press = sel => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b || b.disabled) return false; b.click(); return true; })()`).then(r => sleep(200).then(() => r));
    const choose = k => openMenu().then(() => ev(`(() => { const s = document.querySelector("select[data-palette]"); s.value = "${k}"; s.dispatchEvent(new Event("change", { bubbles: true })); if (s.onchange) s.onchange(); })()`)).then(() => sleep(250));

    await mount(`paper: "warm"`); const warm = await vars();
    await openMenu(); check(await label("warm") === "Warm", "Warm is plainly Warm before any edit");
    check(await openEditor(), "Edit colours is there on Warm (not only Custom)");
    check(await ev(`document.querySelector('[data-colour="0"]') && document.querySelector('[data-colour="0"]').value`) === warm["--background-primary"], "the editor starts from Warm's own page colour");
    check(await ev(`document.querySelectorAll(".vg-hq-swatch").length`) === 8 && await ev(`!!document.querySelector(".vg-hq-colourpreview")`), "eight named swatches and a preview card");
    await setColour(3, "#1d4fa0");
    check(await accent() === "#1d4fa0", "the edit previews on HQ");
    check(await press("[data-colour-save]"), "Save is on for a readable edit");
    check(JSON.stringify(await ev("window.__edits")) === JSON.stringify([{ warm: { accent: "#1d4fa0" } }]), "Save sends Warm's one changed colour: " + JSON.stringify(await ev("window.__edits")));
    await openMenu(); check(await label("warm") === "Warm (edited)", "the menu says Warm (edited): " + await label("warm"));
    await choose("night"); check(await accent() !== "#1d4fa0", "Night doesn't carry Warm's edit");
    await choose("warm"); check(await accent() === "#1d4fa0", "back on Warm, its edit is back");
    await mount(`paper: "warm"`, await ev("window.__map")); check(await accent() === "#1d4fa0", "the edit is there after a reload");
    // an unreadable edit can't be saved; its fix makes it readable
    await openEditor(); await setColour(2, "#d0c9b8");
    check(await ev(`document.querySelector("[data-colour-save]").disabled`), "text the colour of the page turns Save off");
    check(!await press("[data-colour-save]") && (await ev("window.__edits")).length === 0, "and nothing is saved");
    check(/Make text darker/.test(await ev(`[...document.querySelectorAll("[data-colour-fix]")].map(b => b.textContent).join("|")`)), "the failing line offers Make text darker");
    await press("[data-colour-fix]");
    check(!await ev(`document.querySelector("[data-colour-save]").disabled`), "after the fix Save is on");
    await press("[data-colour-cancel]"); check(await accent() === "#1d4fa0" && (await ev("window.__edits")).length === 0, "Cancel keeps the saved edit and saves nothing");
    // Reset to default gives Warm's exact colours back
    await openEditor(); await press("[data-colour-reset]"); await press("[data-colour-save]");
    check(JSON.stringify(await ev("window.__edits")) === "[{}]", "Reset and Save leaves no edits: " + JSON.stringify(await ev("window.__edits")));
    check(JSON.stringify(await vars()) === JSON.stringify(warm), "Warm's colours are exactly its own again");
    await openMenu(); check(await label("warm") === "Warm", "the menu drops (edited)");
    // a colour theme: the same dialog; and Glass, whose glow and backdrop can be changed
    await mount(`paper: "theme", palette: "midnight"`); await openEditor(); await setColour(3, "#ffaa33"); await press("[data-colour-save]");
    check(JSON.stringify(await ev("window.__map")) === '{"midnight":{"accent":"#ffaa33"}}' && await accent() === "#ffaa33", "a colour theme (Midnight) takes edits the same way");
    await mount(`paper: "glass"`); const glass = await vars(); await openEditor();
    check(await ev(`document.querySelectorAll("[data-colour]").length`) === 11, "Glass has eleven colours: the eight, two glows and the backdrop");
    await setColour(8, "#ff0000"); await setColour(3, "#20c0a0");
    const g = await vars();
    check(/rgba\(255, 0, 0, 0?\.55\)/.test(g["--vg-glow-a"]) && /#20c0a0/.test(g["--vg-glass-accent"]), "the glow and the accent's gradient follow the edits: " + g["--vg-glow-a"] + " " + g["--vg-glass-accent"]);
    await press("[data-colour-save]"); check(JSON.stringify(await ev("window.__map")) === '{"glass":{"accent":"#20c0a0","glowA":"#ff0000"}}', "Glass's edits are saved: " + JSON.stringify(await ev("window.__map")));
    await openEditor(); await press("[data-colour-reset]"); await press("[data-colour-save]");
    check(JSON.stringify(await vars()) === JSON.stringify(glass), "Glass is exactly its own after a reset");
    // property, as rendered: random edits on random themes, saved through the dialog's rule, then remounted; what HQ shows reads
    const themes = await ev(`[...document.querySelectorAll("select[data-palette] option")].map(o => o.value).filter(k => k !== "custom")`);
    let rBad = "", rKept = 0;
    for (let n = 0; n < 24; n++) {
      const t = themes[Math.floor(rnd() * themes.length)], paper = (await ev(`VGShared.PAPERS.some(p => p[0] === "${t}")`)) ? t : "theme", palette = paper === "theme" ? t : "obsidian";
      await mount(`paper: "${paper}", palette: "${palette}"`);
      const r = await ev(`(() => { const el = document.querySelector(".vg-hq"), base = VGShared.themeBase(el, "${palette}"), cols = base.cols.slice(), picks = ${JSON.stringify([0, 1, 2].map(() => [rnd(), hex()]))};
        for (const [at, c] of picks.slice(0, 1 + Math.floor(picks[2][0] * 3))) cols[Math.floor(at * cols.length)] = c;
        const next = VGShared.saveEdits({}, "${t}", base, cols); return next ? { next, cols, glow: base.glow, base: base.cols } : null; })()`);
      if (!r) continue; rKept++;
      await mount(`paper: "${paper}", palette: "${palette}"`, r.next);
      const shown = await ev(`(() => { const s = getComputedStyle(document.querySelector(".vg-hq")), c = document.createElement("canvas").getContext("2d");
        return ["--background-primary", "--background-secondary", "--text-normal", "--interactive-accent", "--color-green", "--color-yellow", "--color-red", "--color-blue", "--vg-glow-a", "--vg-glow-b", "--vg-base"].slice(0, ${r.cols.length})
          .map(v => { c.fillStyle = "#000000"; c.fillStyle = s.getPropertyValue(v).trim(); const m = /rgba?\\((\\d+), (\\d+), (\\d+)/.exec(c.fillStyle); return m ? "#" + m.slice(1, 4).map(x => (+x).toString(16).padStart(2, "0")).join("") : c.fillStyle; }); })()`);
      const changed = Object.keys(r.next[t] || {}).map(s => S.EDIT_SLOTS.findIndex(x => x[0] === s));
      if (changed.some(i => shown[i] !== r.cols[i].toLowerCase()) && !rBad) rBad = `${t}: shows ${shown.join(",")} for ${r.cols.join(",")}`;
      const hard = S.customChecks(shown, r.glow).filter(x => !x.ok && x.uses.some(i => changed.includes(i)));
      if (hard.length && !rBad) rBad = `${t} ${JSON.stringify(r.next)}: ${hard[0].what} ${hard[0].ratio.toFixed(2)}`;
    }
    check(!rBad && rKept > 3, `random saved edits show as saved and read on HQ (${rKept} kept): ${rBad}`);
  } catch (e) { fails.push("crashed: " + e.stack); }
  if (tab) await tab.close();
  finish(fails, "colour edits on every theme: saved per theme, reset, labelled, on Glass, readable, on all of Obsidian", "theme edits");
})();
