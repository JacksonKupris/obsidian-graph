#!/usr/bin/env node
// Vault HQ as its own plugin (split step 2). The two never do the same job at once: HQ alone brings only HQ's screen,
// commands, status bar and date stamping; while it is enabled, Vault Graph leaves those alone. Turned on while Vault
// Graph is running, it restarts Vault Graph so the screen has one owner.
//   node tests/test_split_plugin.js
const { checks, finish } = require("./kit");
const env = require("./env"), stub = require("./plugin_stub"), build = require("../build");
const { fails, ok: check } = checks();

async function start(which, hqEnabled, data, running, own) {
  const { Plugin } = stub.load(env.rules, { Platform: { isDesktopApp: true } }, which);
  const views = [], commands = [], other = [], heard = {}, shown = [], ready = [], tab = { front: null };
  const p = Object.create(Plugin.prototype), nothing = () => ({});
  const app = { vault: { adapter: { read: async () => { throw new Error("no file"); }, exists: async () => false, list: async () => ({ files: [], folders: [] }), write: async () => {} }, on: nothing, getName: () => "t", getConfig: () => undefined, getMarkdownFiles: () => [], getAbstractFileByPath: () => null, configDir: ".obsidian" },
    metadataCache: { on: nothing }, workspace: { on: (name, fn) => { (heard[name] = heard[name] || []).push(fn); }, onLayoutReady: fn => ready.push(fn), getMostRecentLeaf: () => tab.front && { view: { getViewType: () => tab.front } }, getLeavesOfType: () => [] }, loadLocalStorage: () => null, saveLocalStorage() {},
    plugins: { enabledPlugins: new Set(hqEnabled ? ["jk-vault-hq"] : []), plugins: {}, getPlugin: () => null }, internalPlugins: { getPluginById: () => null, plugins: {} } };
  if (data) app.vault.adapter.read = async p => { if (p.endsWith("jk-vault-graph/data.json")) return JSON.stringify(data); throw new Error("no file"); };
  Object.assign(p, { app, manifest: { id: which === "hq" ? "jk-vault-hq" : "jk-vault-graph", version: "0.0.0", dir: ".obsidian/plugins/x" }, loadData: async () => own || null, saveData: async () => {} });
  const el = { addClass() {}, setText() {}, onClickEvent() {}, createSpan: nothing, createEl: nothing, setAttribute() {}, setAttr() {}, addEventListener() {}, classList: { add() {} } };
  for (const m of ["register", "registerEvent", "registerDomEvent", "registerInterval", "registerHoverLinkSource", "registerMarkdownCodeBlockProcessor", "addSettingTab", "registerObsidianProtocolHandler", "registerEditorSuggest", "registerMarkdownPostProcessor"]) p[m] = () => { other.push(m); };
  p.registerView = t => views.push(t); p.addCommand = c => commands.push(c.id); p.addRibbonIcon = () => el; p.addStatusBarItem = () => ({ ...el, toggle: on => shown.push(on) });
  const restarts = [];
  if (running) {   // Vault Graph is already running and serving HQ when this one is turned on
    app.plugins.plugins["jk-vault-graph"] = { servesHQ: true };
    app.plugins.disablePlugin = async id => restarts.push("off " + id);
    app.plugins.enablePlugin = async id => restarts.push(`on ${id}, HQ enabled: ${app.plugins.enabledPlugins.has("jk-vault-hq")}`);
  }
  await p.onload();
  return { views, commands, other, restarts, heard, shown, ready, tab, plugin: p };
}

(async () => {
  stub.fakeDom();
  try {
    check(typeof build.buildHQPlugin === "function", "build.js builds Vault HQ as its own plugin");
    const out = build.buildHQPlugin(env.rules), manifest = JSON.parse(out["manifest.json"]);
    check(manifest.id === "jk-vault-hq" && manifest.name === "Vault HQ", `its own id and name: ${manifest.id}`);
    const alone = await start("graph", false), hq = await start("hq", true), both = await start("graph", true);
    const HQ = "vault-graph-hq";
    check(alone.views.includes(HQ) && alone.commands.includes("open-hq") && alone.commands.includes("open"), "Vault Graph alone still serves both");
    check(hq.views.join() === HQ, `Vault HQ registers only its screen: ${hq.views}`);
    check(hq.commands.includes("open-hq") && hq.commands.includes("open-journal") && !hq.commands.includes("open") && !hq.commands.includes("self-test") && !hq.commands.includes("refresh"), `Vault HQ has no graph commands: ${hq.commands}`);
    check(!both.views.includes(HQ) && !both.commands.includes("open-hq"), "with Vault HQ enabled, Vault Graph leaves HQ alone");
    check(both.commands.includes("open"), "and keeps its own commands");
    check(!hq.other.includes("registerMarkdownCodeBlockProcessor"), "Vault HQ draws no graph blocks in notes");
    const repoOf = which => new Function((which === "hq" ? 'var VG_PART = "hq";\n' : "") + build.releaseSource() + "\nreturn VGRelease;")().REPO;
    check(!!hq.plugin.updater && repoOf("hq") !== repoOf("graph") && /vault-hq$/.test(repoOf("hq")), `Vault HQ updates from its own repository: ${repoOf("hq")}`);
    check(build.buildHQPlugin(env.rules)["main.js"].startsWith('var VG_PART = "hq";'), "the HQ build says it is HQ before any code reads it");
    const late = await start("hq", false, null, true);
    check(late.restarts.join(" | ") === "off jk-vault-graph | on jk-vault-graph, HQ enabled: true", `turned on while Vault Graph runs, it restarts it: ${late.restarts.join(" | ")}`);
    // HQ ships without the graph's drawing code (step 2c), and nothing it keeps asks for a name only that code declares.
    // mountVaultGraph is the one allowed: it is only called from graph views, blocks and the self-test, which HQ never registers.
    const hqMain = out["main.js"], graphMain = build.buildPlugin(env.rules)["main.js"];
    check(hqMain.length < graphMain.length / 2 && !/function mountVaultGraph\b/.test(hqMain) && /function mountVaultGraph\b/.test(graphMain), `Vault HQ leaves the graph code out: ${hqMain.length} of ${graphMain.length} characters`);
    const acorn = require("acorn"), fs = require("fs"), path = require("path");
    const topNames = src => acorn.parse(src, { ecmaVersion: "latest" }).body.flatMap(n => (n.type === "VariableDeclaration" ? n.declarations.map(d => d.id.name) : n.id ? [n.id.name] : [])).filter(Boolean);
    const graphOnly = [...topNames(fs.readFileSync(path.join(__dirname, "..", "views", "dist", "vault-graph-views.js"), "utf8")), ...topNames(build.viewSource())];
    check(graphOnly.includes("mountVaultGraph"), `the renderer's names were read: ${graphOnly.slice(0, 8)}`);
    const asked = new Set(), known = new Set(topNames(hqMain));
    (function walk(n) {
      if (!n || typeof n.type !== "string") return;
      if (n.type === "Identifier") asked.add(n.name);
      for (const [k, v] of Object.entries(n)) {
        if ((k === "property" && n.type === "MemberExpression" && !n.computed) || (k === "key" && !n.computed && !n.shorthand)) continue;
        if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") walk(v);
      }
    })(acorn.parse(hqMain, { ecmaVersion: "latest" }));
    const missing = graphOnly.filter(name => name !== "mountVaultGraph" && name.length > 2 && asked.has(name) && !known.has(name));
    check(!missing.length, `Vault HQ uses names it no longer has: ${missing}`);
    check(hq.commands.includes("cancel-task") && !both.commands.includes("cancel-task"), "Cancel task comes with whichever plugin serves HQ");
    // The next step is named once: the graph's toolbar has the button, so the status bar's goes while the graph is the tab in front
    const front = (type, event = "active-leaf-change") => { hq.tab.front = type; hq.shown.length = 0; for (const fn of hq.heard[event] || []) fn(); return hq.shown.join(); };
    check(front("vault-graph") === "false", `on the graph, the status bar's next step is hidden: ${front("vault-graph")}`);
    check(front("markdown") === "true" && front(null) === "true", "on a note, or with no tab, it is back");
    check(front("vault-graph", "layout-change") === "false", "a graph revealed without taking focus hides it too");
    // Obsidian opening, or the plugin reloading, with the graph already in front: nothing is switched to
    hq.tab.front = "vault-graph"; hq.shown.length = 0; hq.plugin.nextStepSoon = () => {};
    for (const fn of hq.ready) { try { fn(); } catch (e) { /* other start-up jobs need a real app */ } }
    check(hq.shown.join() === "false", `it starts hidden when the graph is already in front: ${hq.shown.join()}`);
    const Rules = stub.load(env.rules, {}, "hq").VGRules;
    check(Rules.cancelLine("- [ ] call the bank") === "- [-] call the bank" && Rules.cancelLine("\t- [/] half done") === "\t- [-] half done", "an open task line becomes cancelled");
    check(Rules.cancelLine("- [x] done ✅ 2026-01-01") === null && Rules.cancelLine("- [-] already") === null && Rules.cancelLine("just words") === null, "anything else is left alone");
    let themed = 0;
    const apply = both.plugin.settings;
    document.body.style.setProperty = () => { themed++; };
    both.plugin.syncAppTheme(); both.plugin.onunload();
    check(themed === 0, "with Vault HQ enabled, Vault Graph leaves Obsidian's colours to it");
    const first = await start("hq", true, { hqPalette: "midnight", hqLayout: "board" });
    check(first.plugin.settings.hqPalette === "midnight" && first.plugin.settings.hqLayout === "board", "Vault HQ's first start copies the theme and layout from Vault Graph");
    check((await start("hq", true)).plugin.settings.hqLayout === "todo", "a new Vault HQ opens on To do");
    const upgraded = await start("hq", true, null, null, { hqLayout: "day" });
    check(upgraded.plugin.settings.hqLayout === "todo" && upgraded.plugin.settings.hqTodoShown === true, "upgrading shows To do once");
    const chose = await start("hq", true, null, null, { hqLayout: "front", hqTodoShown: true });
    check(chose.plugin.settings.hqLayout === "front", "a layout picked after that is kept");
  } catch (e) { fails.push("crashed: " + String(e.stack).slice(0, 700)); }
  finish(fails, "Vault HQ and Vault Graph never do the same job at once", "split plugin");
})();
