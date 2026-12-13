#!/usr/bin/env node
// Vault Modern, the Obsidian theme built from the design tokens (Phase E1). Its colours and sizes come from src/core/tokens.css,
// never typed in twice; it sets Obsidian's own variables for light and dark; the plugin carries it and installs it only when
// the person picks "Vault Modern" in HQ's Obsidian theme menu, and never changes their theme otherwise.
//   node tests/test_obsidian_theme.js        exit 0 = pass
const fs = require("fs"), path = require("path");
const { checks, finish } = require("./kit"), stub = require("./plugin_stub"), env = require("./env"), build = require("../build");
const { fails, ok: check } = checks();
const read = f => fs.readFileSync(path.join(build.ROOT, f), "utf8");
const run = async () => {
  check(typeof build.buildTheme === "function", "build.js has buildTheme");
  if (typeof build.buildTheme !== "function") return;
  const tokens = read("src/core/tokens.css"), out = build.buildTheme();
  const css = out["theme.css"], man = JSON.parse(out["manifest.json"] || "{}");
  const plugin = JSON.parse(build.buildPlugin(env.rules)["manifest.json"]);
  check(man.name === "Vault Modern" && man.author === "Jackson Kupris" && man.minAppVersion === plugin.minAppVersion && /^\d+\.\d+\.\d+$/.test(man.version || ""), "manifest: Vault Modern by Jackson Kupris, the plugin's minAppVersion and a version");

  // one source of truth: every colour in the theme is one tokens.css already has, and changing a token changes the theme
  const hexes = [...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(m => m[0].toLowerCase()), known = new Set([...tokens.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(m => m[0].toLowerCase()));
  check(hexes.length > 20, `the theme sets the token colours (found ${hexes.length})`);
  const stray = hexes.filter(h => !known.has(h)); check(!stray.length, `colours typed into the theme rather than taken from tokens.css: ${[...new Set(stray)].join(", ")}`);
  const own = read("src/theme/obsidian.css").replace(/\/\*[\s\S]*?\*\//g, "");
  check(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(own), "src/theme/obsidian.css has no colour of its own: every colour comes from the tokens");
  const block = (text, sel) => { const i = text.indexOf("\n" + sel + " {"); return i < 0 ? "" : text.slice(i, text.indexOf("}", i)); };
  const light = block(css, ".theme-light"), dark = block(css, ".theme-dark");
  check(/--background-primary:\s*#fffcf0/i.test(light) && /--background-primary:\s*#100f0f/i.test(dark), "light and dark page colours are the tokens' (#fffcf0, #100f0f)");
  const moved = build.buildTheme(tokens.replace("var(--background-primary, #fffcf0)", "var(--background-primary, #fffcf1)"))["theme.css"];
  check(/--background-primary:\s*#fffcf1/i.test(block(moved, ".theme-light")), "changing the page colour in tokens.css changes the theme");
  const bigger = build.buildTheme(tokens.replace("--ds-fs-hero: 32px", "--ds-fs-hero: 34px"))["theme.css"];
  check(/--ds-fs-hero:\s*34px/.test(bigger), "changing a size in tokens.css changes the theme");
  for (const k of ["warm", "night"]) check(css.includes(`body[data-vg-paper="${k}"]`), `HQ's ${k} paper colours the theme too`);
  for (const k of ["midnight", "forest"]) check(css.includes(`body[data-vg-palette="${k}"]`), `the ${k} colour theme colours the theme too`);

  // Obsidian's own variables, so other plugins follow; light and dark
  for (const v of ["--background-primary", "--background-secondary", "--text-normal", "--text-muted", "--interactive-accent", "--font-interface-theme", "--font-text-theme",
    "--font-monospace-theme", "--file-line-width", "--line-height-normal", "--h1-size", "--h2-size", "--h3-size", "--tab-radius", "--tab-text-color", "--nav-item-size",
    "--nav-item-background-active", "--nav-item-background-hover", "--modal-radius", "--modal-border-color", "--prompt-border-color", "--input-radius", "--input-shadow",
    "--button-radius", "--scrollbar-thumb-bg", "--status-bar-background", "--status-bar-border-color", "--code-background", "--callout-radius", "--metadata-border-width",
    "--divider-color", "--color-base-00", "--color-base-100", "--color-accent"]) check(new RegExp(`${v}\\s*:`).test(css), `the theme sets ${v}`);
  check(/var\(--ds-sans\)/.test(css) && /--ds-sans:\s*system-ui/.test(css), "the interface and text font are the tokens' system font");
  check(!/!important/.test(css), "no !important: other plugins and snippets can still adjust it");
  let depth = 0; for (const c of css) { if (c === "{") depth++; if (c === "}") depth--; if (depth < 0) break; } check(depth === 0, "every rule in theme.css opens and closes");

  // the plugin carries the theme and installs it only on request
  const main = build.buildPlugin(env.rules)["main.js"];
  check(main.includes("Vault Modern") && main.includes(JSON.stringify(css).slice(1, 200)), "main.js carries the built theme");
  const { Plugin } = stub.load(env.rules), P = Plugin.prototype;
  check(typeof P.chooseAppTheme === "function" && typeof P.appThemes === "function", "the plugin has appThemes and chooseAppTheme");
  if (typeof P.chooseAppTheme !== "function") return;
  const mk = (settings, files = {}) => {
    const set = [], p = Object.create(P); p.settings = settings; p.saveSettings = async () => {};
    p.app = { vault: { configDir: ".obsidian", getConfig: k => (k === "cssTheme" ? p.current : undefined), adapter: {
      exists: async f => f in files || Object.keys(files).some(x => x.startsWith(f + "/")), mkdir: async () => {}, read: async f => files[f], write: async (f, t) => { files[f] = t; } } },
      customCss: { themes: { Minimal: {} }, readThemes: async () => { if (files[".obsidian/themes/Vault Modern/theme.css"]) p.app.customCss.themes["Vault Modern"] = {}; }, setTheme: t => { set.push(t); p.current = t; } } };
    p.current = "Minimal"; return { p, set, files };
  };
  let { p, set, files } = mk({ themeObsidian: true });
  check(p.appThemes().includes("Vault Modern") && p.appThemes().includes("Minimal"), "with the switch on, the menu offers Vault Modern beside the installed themes");
  check(!mk({ themeObsidian: false }).p.appThemes().includes("Vault Modern"), "with the switch off, the menu lists only installed themes");
  await p.chooseAppTheme("Minimal"); check(!files[".obsidian/themes/Vault Modern/theme.css"] && set.join() === "Minimal", "picking another theme installs nothing");
  await p.chooseAppTheme("Vault Modern");
  check(files[".obsidian/themes/Vault Modern/theme.css"] === css && JSON.parse(files[".obsidian/themes/Vault Modern/manifest.json"]).name === "Vault Modern", "picking Vault Modern installs theme.css and manifest.json in .obsidian/themes/Vault Modern");
  check(set[set.length - 1] === "Vault Modern", "picking Vault Modern makes it Obsidian's theme");
  // an installed copy is kept current on start; the person's choice is left alone
  ({ p, set, files } = mk({ themeObsidian: true }, { ".obsidian/themes/Vault Modern/theme.css": "old", ".obsidian/themes/Vault Modern/manifest.json": "{}" }));
  await p.refreshAppTheme(); check(files[".obsidian/themes/Vault Modern/theme.css"] === css && !set.length, "on start an installed Vault Modern is updated, and the theme in use is not changed");
  ({ p, set, files } = mk({ themeObsidian: true }));
  await p.refreshAppTheme(); check(!Object.keys(files).length && !set.length, "on start nothing is installed when Vault Modern isn't");
  // the HQ menu goes through the plugin's own methods
  const views = read("src/plugin/10-views.js");
  check(/themes:\s*\(\)\s*=>\s*this\.plugin\.appThemes\(\)/.test(views) && /choose:\s*t\s*=>\s*this\.plugin\.chooseAppTheme\(t\)/.test(views), "HQ's Obsidian theme menu lists and picks through appThemes and chooseAppTheme");
};
run().catch(e => fails.push("crashed: " + e.stack)).then(() => finish(fails, "Vault Modern is built from the tokens and installed only when picked", "obsidian theme"));
