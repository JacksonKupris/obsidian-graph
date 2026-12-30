#!/usr/bin/env node
// Builds the plugin and the standalone graph page from src/.
//   node build.js [--rules <file>] [--out <dir>]                 plugin: <out>/main.js, styles.css, manifest.json, rules.js (default out: dist)
// Also <out>/theme/: Vault Modern, the Obsidian theme made from the design tokens (buildTheme).
//   node build.js manifest                                       the repo's manifest.json, from package.json's version
//   node build.js page --data <graph.json> [--rules <file>] [--out <file>]   the graph page (default out: .out/Vault Graph.html)
// --rules is a vault's rules file (folder names, thresholds); default config/rules.json, the sample vault's.
// The renderer is one closure (mountVaultGraph) written in parts, src/graph/view/*.js in name order: the build joins them,
// so each part can be read and reviewed on its own while they share one scope. Each scene (src/graph/scenes/*.js) gets its
// own scope inside the renderer, so it sees the renderer's helpers but its own names can't clash with them or each other.
const fs = require("fs"), path = require("path");
const ROOT = __dirname, SRC = path.join(ROOT, "src");
const read = f => fs.readFileSync(path.join(SRC, f), "utf8");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));

const MIN_APP_VERSION = "1.4.0";   // the plugin's and the theme's
const loadRules = file => JSON.parse(fs.readFileSync(file || path.join(ROOT, "config", "rules.json"), "utf8"));

// The shared rulebook with its rule data filled in: the one place that's done (the build and every test use it).
// A function replacer, so a "$&" or "$'" in a rule pattern goes in as written.
const rulesSource = rules => { const src = read("core/shared.js") + "\n" + read("core/rules.js");
  if (src.split("__RULES_JSON__").length !== 2) throw new Error("src/core/rules.js needs __RULES_JSON__ exactly once (where the rule data goes)");
  return src.replace("__RULES_JSON__", () => JSON.stringify(rules)); };
// the engine or the science on their own, for tests: they need the shared helpers and nothing else from the bundle
const engineSource = () => read("core/shared.js") + "\n" + read("core/engine.js");
const scienceSource = () => read("core/shared.js") + "\n" + read("core/science.js");
// the release rules on their own: the plugin's updater bundles them, and scripts/install_release.js and the tests load them from here
const releaseSource = () => read("core/release.js");
const actionsSource = () => read("core/shared.js") + "\n" + read("core/actions.js");
// the rulebook, then the shared note actions (they use the rules)
// Vault HQ in parts (src/hq/*.js), one closure joined in name order, like the renderer. idiomorph (src/vendor/idiomorph.js)
// goes first, in a scope of its own, as VGMorph: HQ morphs each redraw into the screen already showing (70-frame.js render)
const morphJs = () => "const VGMorph = (() => {\n" + read("vendor/idiomorph.js") + "\nreturn Idiomorph;\n})();\n";
const hqJs = () => morphJs() + fs.readdirSync(path.join(SRC, "hq")).filter(f => f.endsWith(".js")).sort().map(f => fs.readFileSync(path.join(SRC, "hq", f), "utf8")).join("");
const rulesJs = rules => rulesSource(rules) + "\n" + read("core/parts.js") + "\n" + read("core/actions.js") + "\n" + read("core/tour.js") + "\n" + read("core/science.js");

// [[name, text]] for each part of the renderer, in the order they join (tests check them one by one)
const viewParts = () => fs.readdirSync(path.join(SRC, "graph", "view")).filter(f => f.endsWith(".js")).sort()
  .map(f => [`graph/view/${f}`, fs.readFileSync(path.join(SRC, "graph", "view", f), "utf8")]);
const pluginSource = () => fs.readdirSync(path.join(SRC, "plugin")).filter(f => f.endsWith(".js")).sort().map(f => fs.readFileSync(path.join(SRC, "plugin", f), "utf8")).join("");   // one file's worth of plugin, joined
const viewSource = () => viewParts().map(([, t]) => t).join("");   // the renderer as one file, scenes not spliced in
// The graphs (views/, README there), built into the renderer: one bundle that defines VaultGraphViews. The bundle is committed.
const LIB_FILE = path.join(ROOT, "views", "dist", "vault-graph-views.js");
function libraryJs() {
  if (!fs.existsSync(LIB_FILE)) throw new Error("views/dist/vault-graph-views.js is missing. Next: npm install, then npm run build:views");
  return fs.readFileSync(LIB_FILE, "utf8");
}
function viewJs() {
  const scenes = fs.readdirSync(path.join(SRC, "graph", "scenes")).filter(f => f.endsWith(".js")).sort()
    .map(f => `\n  // ---- scene: ${f}\n  (() => {\n` + fs.readFileSync(path.join(SRC, "graph", "scenes", f), "utf8") + "\n  })();\n").join("");
  const view = viewSource();
  if (view.split("/*@scenes*/").length !== 2) throw new Error("src/graph/view/ needs one /*@scenes*/ marker");
  return libraryJs() + "\n" + view.replace("/*@scenes*/", () => scenes);
}

// The plugin's id is the folder its content log lives in (files.content_log in the rules): "jk-vault-graph", not
// "vault-graph", which a published plugin uses (Obsidian replaced this one with it on synced devices).
const pluginId = rules => rules.files.content_log.split("/").slice(-2, -1)[0];

// the theme in the plugin, which installs it when the person picks it (src/plugin/40-note-actions.js chooseAppTheme)
const themeConst = () => { const t = buildTheme(); return `const VG_THEME = ${JSON.stringify({ name: THEME_NAME, css: t["theme.css"], manifest: t["manifest.json"] })};\n`; };

// part "hq" leaves the graph's drawing code (the views library, the renderer and its scenes) out of main.js
function buildPlugin(rules, part) {
  const header = "/* Vault Graph - GENERATED by build.js; do not edit.\n"
    + "   Sources: src/core/shared.js, src/core/rules.js (+ the vault's rules file), src/core/parts.js, src/core/actions.js, src/core/tour.js, src/vendor/idiomorph.js, src/hq/*.js, src/core/engine.js, src/graph/view/*.js (+ src/graph/scenes/*.js), src/core/release.js, the theme (src/theme/obsidian.css + tokens), src/plugin/*.js. */\n";
  return {
    "main.js": header + rulesJs(rules) + "\n" + hqJs() + "\n" + read("core/engine.js") + "\n" + (part === "hq" ? "" : viewJs() + "\n") + releaseSource() + "\n" + themeConst() + pluginSource(),
    "styles.css": read("core/tokens.css") + "\n" + read("core/parts.css") + "\n" + read("graph/view.css") + "\n" + read("hq/hq.css") + "\n" + read("core/phone.css") + "\n.vg-host { padding: 0 !important; overflow: hidden; }\n.vg-host > div { height: 100%; }\n"
      + "/* Obsidian desktop's floating status bar covers the bottom of the pane: lift the bottom chrome */\n"
      + "body:not(.is-mobile) .vg-host .vg-root { --vg-bottom: calc(var(--status-bar-height, 22px) + 8px); }\n",
    "manifest.json": JSON.stringify({
      id: pluginId(rules), name: "Vault Graph", version: pkg.version, minAppVersion: MIN_APP_VERSION,
      description: "Vault HQ, your vault's home screen (tasks, projects and what got done), and a graph of how your notes link, with views and suggestions.",
      author: "Jackson", isDesktopOnly: false,
    }, null, 2) + "\n",
    // the rulebook on its own, for the vault's own tests
    "rules.js": "/* Vault Graph rules - GENERATED by build.js; do not edit. */\n" + rulesSource(rules)
      + "\nif (typeof module !== \"undefined\") module.exports = VGRules;\n",
  };
}

// Vault HQ as its own plugin: the same sources told they are HQ (VG_PART), so it starts only HQ's side. It shares the
// code rather than copying it; trimming the graph's code out of this bundle is the next step.
function buildHQPlugin(rules) {
  const graph = buildPlugin(rules, "hq");
  return {
    "main.js": 'var VG_PART = "hq";\n' + graph["main.js"],
    "styles.css": graph["styles.css"],
    "manifest.json": JSON.stringify({ ...JSON.parse(graph["manifest.json"]), id: "jk-vault-hq", name: "Vault HQ", description: "Your vault's home screen: what to do today, where each project stands, and what got done." }, null, 2) + "\n",
  };
}

// Vault Modern: an Obsidian theme made from the design tokens, so Obsidian and HQ share one look. Nothing in it is typed
// twice: each token reads an Obsidian variable with a default (--ds-bg: var(--background-primary, #fffcf0)), so the theme
// sets that variable to that default, for light from the tokens' first block and for dark from their dark block. The
// --ds-* tokens themselves go on <body> for src/theme/obsidian.css to use, and the HQ papers and colour themes come along.
const THEME_NAME = "Vault Modern";
function buildTheme(tokens = read("core/tokens.css")) {
  const text = tokens.replace(/\/\*[\s\S]*?\*\//g, "");
  const blockAfter = head => { const i = text.indexOf(head); if (i < 0) throw new Error(`tokens.css has no "${head}" block`); return text.slice(text.indexOf("{", i) + 1, text.indexOf("}", i)); };
  const decls = body => body.split(";").map(d => d.trim()).filter(d => d.startsWith("--") || d.startsWith("color-scheme")).map(d => d.replace(/\s+/g, " "));
  const defaults = body => [...new Map([...body.matchAll(/var\((--[\w-]+),\s*(#[0-9a-f]{3,8})\)/gi)].map(m => [m[1], m[2]])).entries()].map(([k, v]) => `${k}: ${v}`);
  const light = blockAfter(".vg-root, .vg-hq {"), dark = blockAfter(".theme-dark .vg-root");
  const rule = (sel, list) => `${sel} {\n  ${list.join(";\n  ")};\n}\n`;
  // the paper and colour-theme rules, on <body> only
  const colours = [...text.matchAll(/^([^{}\n]*body\[data-vg-[^{}\n]*)\{([^}]*)\}/gm)]
    .map(m => [m[1].split(",").map(s => s.trim()).filter(s => /^body\[[^\]]+\]$/.test(s)).join(", "), decls(m[2])]).filter(([sel, list]) => sel && list.length).map(([sel, list]) => rule(sel, list)).join("");
  // Glass is the theme's look when HQ sets no paper or colour theme (Jackson's pick, 2026-12-12): dark mode Glass, light mode Glass light,
  // made from the papers' own rules. A colour block moves onto its mode; a structure rule onto any page HQ hasn't coloured.
  const FREE = ":not([data-vg-paper]):not([data-vg-palette])";
  const onTheme = s => s.replace('body.theme-light[data-vg-paper="glass"]', ".theme-light" + FREE).replace('body[data-vg-paper="glass"]', ".theme-dark" + FREE).replace('body[data-vg-paper^="glass"]', "body" + FREE);
  const glass = [...text.matchAll(/^([^{}\n]*body(?:\.theme-light)?\[data-vg-paper[\^]?="glass[^{}\n]*)\{([^}]*)\}/gm)]
    .map(m => `${m[1].split(",").map(s => s.trim()).filter(s => /^body(\.theme-light)?\[data-vg-paper/.test(s)).map(onTheme).join(", ")} {${m[2]}}\n`).join("");
  const css = `/* ${THEME_NAME} - GENERATED by build.js from src/core/tokens.css and src/theme/obsidian.css; do not edit. */\n`
    + rule(".theme-light, .theme-dark", decls(light)) + rule(".theme-light", defaults(light)) + rule(".theme-dark", defaults(dark).concat(decls(dark)))
    + colours + read("theme/obsidian.css") + glass;
  const manifest = { name: THEME_NAME, version: pkg.version, minAppVersion: MIN_APP_VERSION, author: "Jackson Kupris" };
  return { "theme.css": css, "manifest.json": JSON.stringify(manifest, null, 2) + "\n" };
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vault Graph</title>
<style>
/* Obsidian's theme variables, so the shared stylesheet works outside Obsidian too */
:root { color-scheme: light dark;
        --background-primary:#ffffff; --background-secondary:#f7f7f8; --text-normal:#1d1d20; --text-muted:#6b6b76; --text-faint:#9a9aa3;
        --background-modifier-border:#e4e4e8; --background-modifier-hover:rgba(30,30,40,.06); --text-accent:#6d4aff;
        --interactive-accent:#6d4aff; --text-on-accent:#ffffff; }
@media (prefers-color-scheme: dark) { :root {
        --background-primary:#16161a; --background-secondary:#1d1d22; --text-normal:#ececf1; --text-muted:#9d9daa; --text-faint:#6e6e7a;
        --background-modifier-border:#2c2c33; --background-modifier-hover:rgba(255,255,255,.06); --text-accent:#9b87ff;
        --interactive-accent:#7c66ff; --text-on-accent:#ffffff; } }
html, body { margin:0; height:100%; background:var(--background-primary); }
__CSS__
</style></head><body>
<div id="vg" style="height:100%"></div>
<script>
__VIEW__
const DATA = __DATA__;
window.vaultGraph = mountVaultGraph(document.getElementById("vg"), DATA, {
  openNote: path => { location.href = \`obsidian://open?vault=\${encodeURIComponent(DATA.vault)}&file=\${encodeURIComponent(path.replace(/\\.md$/, ""))}\`; },
  store: {
    load: () => { try { return JSON.parse(localStorage.getItem("vault-graph:" + DATA.vault)); } catch (e) { return null; } },
    save: v => { try { localStorage.setItem("vault-graph:" + DATA.vault, JSON.stringify(v)); } catch (e) { /* private window */ } },
  },
});
</script></body></html>
`;

// The standalone page: the renderer with a vault's graph data built in, for the browser tests and for viewing outside Obsidian.
function buildPage(data, rules) {
  const js = rulesJs(rules) + "\n" + viewJs();
  // an inline <script> ends at the first "</script"; no source may contain one
  if (js.toLowerCase().includes("</script")) throw new Error("inline script contains </script");
  return PAGE.replace("__CSS__", () => read("core/tokens.css") + read("core/parts.css") + read("graph/view.css")).replace("__VIEW__", () => js)
    .replace("__DATA__", () => JSON.stringify(data).replace(/<\//g, "<\\/"));
}

// The HQ page: Vault HQ (src/hq.js) with a vault's graph data and its HQ notes built in, for the browser tests. A test
// puts its own mount options (stand-ins for the plugin's actions, a fixed clock) at HQ_OPTS; they win over the page's.
const HQ_OPTS = "/*@hq-opts*/";
function buildHQPage(data, rules) {
  const js = rulesJs(rules) + "\n" + hqJs();
  if (js.toLowerCase().includes("</script")) throw new Error("inline script contains </script");
  // Obsidian's own rules for every button (mobile's included): HQ is tested against them, since they win over a
  // single class (a project card showed one clipped line on the phone)
  const obsidianButtons = "button { display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; overflow: hidden; height: 30px; padding: 4px 12px; background-color: #3a3a3a; box-shadow: 0 1px 2px rgba(0,0,0,.4); text-align: center; }\n";
  return PAGE.split("<script>")[0].replace("<title>Vault Graph</title>", "<title>Vault HQ</title>").replace("__CSS__", () => obsidianButtons + read("core/tokens.css") + read("core/parts.css") + read("hq/hq.css"))
    .replace('<div id="vg" style="height:100%"></div>', '<div id="hq" style="height:100%"></div>')
    + `<script>\n${js}\nconst DATA = ${JSON.stringify(data).replace(/<\//g, "<\\/")};\n`
    + `window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, {\n  api: { openNote: p => { (window.__opened = window.__opened || []).push(p); } },\n  ${HQ_OPTS}\n});\n</script></body></html>\n`;
}

// Write unless the file already holds it: an unchanged file in a synced vault isn't uploaded again.
function writeIfChanged(file, text) {
  try { if (fs.readFileSync(file, "utf8") === text) return false; } catch (e) { /* new file */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return true;
}

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };

if (require.main === module) {
  const rules = loadRules(arg("--rules"));
  if (process.argv[2] === "manifest") {   // the repo's own manifest.json, which BRAT and Obsidian read for the version
    writeIfChanged(path.join(ROOT, "manifest.json"), buildPlugin(rules)["manifest.json"]);
    console.log(`Wrote manifest.json (${pluginId(rules)} ${pkg.version})`);
  } else if (process.argv[2] === "page") {
    const data = arg("--data"); if (!data) { console.error("page needs --data <graph.json>"); process.exit(2); }
    const out = arg("--out", path.join(ROOT, ".out", "Vault Graph.html"));
    writeIfChanged(out, buildPage(JSON.parse(fs.readFileSync(data, "utf8")), rules));
    console.log(`Wrote ${path.relative(process.cwd(), out)}`);
  } else {
    const out = arg("--out", path.join(ROOT, "dist"));
    for (const [f, text] of Object.entries(buildPlugin(rules))) writeIfChanged(path.join(out, f), text);
    for (const [f, text] of Object.entries(buildHQPlugin(rules))) writeIfChanged(path.join(out, "vault-hq", f), text);
    for (const [f, text] of Object.entries(buildTheme())) writeIfChanged(path.join(out, "theme", f), text);
    console.log(`Built ${path.relative(process.cwd(), out) || "."}/ (${pluginId(rules)} ${pkg.version})`);
  }
}

module.exports = { ROOT, loadRules, pluginSource, rulesSource, engineSource, scienceSource, releaseSource, actionsSource, viewParts, viewSource, buildPlugin, buildHQPlugin, buildTheme, buildPage, buildHQPage, HQ_OPTS, pluginId, writeIfChanged };
