#!/usr/bin/env node
// An opt-in setting puts the chosen colour theme on all of Obsidian, not only the plugin's own screens.
// Off by default. When on, the theme goes on <body> through the one shared applyPalette, choosing a theme moves it,
// switching off or unloading restores Obsidian's own colours, and the CSS has a body rule for every non-Obsidian theme.
const fs = require("fs"), path = require("path");
const { checks, finish } = require("./kit"), stub = require("./plugin_stub"), env = require("./env"), build = require("../build");
const { fails, ok: check } = checks();
const read = f => fs.readFileSync(path.join(build.ROOT, f), "utf8");
try {
  const { Plugin } = stub.load(env.rules);
  const S = new Function(`${read("src/core/shared.js")}; return VGShared;`)();
  const css = read("src/core/tokens.css");
  for (const [key] of S.PALETTES.slice(1).filter(p => p[0] !== "custom" && !S.PRESET_SETS[p[0]])) check(new RegExp(`body\\[data-vg-palette="${key}"\\]`).test(css), `the ${key} theme has no CSS for <body>`);
  const P = Plugin.prototype;
  check(typeof P.syncAppTheme === "function" && typeof P.setPalette === "function", "the plugin has syncAppTheme and setPalette");
  if (typeof P.syncAppTheme === "function") {
    const props = {}; const cls = new Set(["theme-light"]);
    global.document = { body: { dataset: {}, classList: { contains: c => cls.has(c), toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); } }, style: { setProperty: (k, v) => { props[k] = v; }, removeProperty: k => { delete props[k]; } } } };
    const mk = s => { const p = Object.create(P); p.settings = s; p.saveSettings = async () => { p.saved = (p.saved || 0) + 1; }; return p; };
    const now = () => global.document.body.dataset.vgPalette || "obsidian";
    const paperNow = () => global.document.body.dataset.vgPaper || "none", mode = () => (cls.has("theme-dark") ? "dark" : "") + (cls.has("theme-light") ? "light" : "");
    // 2026-12-12 (Jackson): one Colour menu, no separate switch. Nothing chosen yet leaves Obsidian as it is; any choice is the app's look.
    let p = mk({});
    p.syncAppTheme(); check(now() === "obsidian" && paperNow() === "none" && mode() === "light", "nothing chosen yet: Obsidian keeps its own colours and mode");
    check(!("setThemeObsidian" in P), "the separate all-of-Obsidian switch is still there");
    p = mk({ hqPaper: "night" });
    p.syncAppTheme(); check(paperNow() === "night" && mode() === "dark" && now() === "obsidian", "on with Night: Night's colours on <body> and Obsidian in dark mode");
    p.setPaper("warm"); check(paperNow() === "warm" && mode() === "light" && p.saved === 1, "choosing Warm moves <body> to Warm and light mode, saved once");
    for (const k of ["warm", "white", "stone", "night"]) check(css.includes(`body[data-vg-paper="${k}"]`), `the ${k} paper has no CSS for <body>`);
    p = mk({ hqPaper: "theme", hqPalette: "paper" });
    p.syncAppTheme(); check(now() === "paper", "on: the chosen theme goes on <body>");
    p.setPalette("forest"); check(now() === "forest" && p.settings.hqPalette === "forest" && p.saved === 1, "choosing a theme moves it on <body> and saves once");
    p.setPalette("forest"); check(p.saved === 1, "choosing the same theme again saves nothing");
    p.settings.hqPalette = "obsidian"; p.syncAppTheme(); check(now() === "obsidian" && paperNow() === "none", "My colour theme set to Obsidian adds nothing to <body>");
    p.setPalette("custom:#102030,#1a2c3e,#f0f4f8,#ffb454"); check(now() === "custom" && props["--background-primary"] === "#102030", "a custom theme puts its colours on <body>");
    p.setPalette("forest"); check(now() === "forest" && !props["--background-primary"], "leaving a custom theme removes its colours from <body>");
    p.settings.hqPalette = "dusk"; p.syncAppTheme(); p.onunload(); check(now() === "obsidian", "unloading the plugin restores Obsidian's colours");
    p = mk({ hqPaper: "night" }); p.syncAppTheme(); p.onunload(); check(paperNow() === "none" && mode() === "light", "unloading hands back Obsidian's own mode");
  }
} catch (e) { fails.push("crashed: " + e.message); }
finish(fails, "one look for HQ and all of Obsidian, from one menu", "theme all obsidian");
