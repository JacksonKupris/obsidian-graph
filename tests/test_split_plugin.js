#!/usr/bin/env node
// Vault HQ as its own plugin (split step 2). The two never do the same job at once: HQ alone brings only HQ's screen,
// commands, status bar and date stamping; while it is enabled, Vault Graph leaves those alone; turned off, Vault Graph
// serves them again.
//   node tests/test_split_plugin.js
const { checks, finish } = require("./kit");
const env = require("./env"), stub = require("./plugin_stub"), build = require("../build");
const { fails, ok: check } = checks();

async function start(which, hqEnabled, data) {
  const { Plugin } = stub.load(env.rules, {}, which);
  const views = [], commands = [], other = [];
  const p = Object.create(Plugin.prototype), nothing = () => ({});
  const app = { vault: { adapter: { read: async () => { throw new Error("no file"); }, exists: async () => false, list: async () => ({ files: [], folders: [] }), write: async () => {} }, on: nothing, getName: () => "t", getConfig: () => undefined, getMarkdownFiles: () => [], getAbstractFileByPath: () => null, configDir: ".obsidian" },
    metadataCache: { on: nothing }, workspace: { on: nothing, onLayoutReady() {}, getLeavesOfType: () => [] }, loadLocalStorage: () => null, saveLocalStorage() {},
    plugins: { enabledPlugins: new Set(hqEnabled ? ["jk-vault-hq"] : []), plugins: {}, getPlugin: () => null }, internalPlugins: { getPluginById: () => null, plugins: {} } };
  if (data) app.vault.adapter.read = async p => { if (p.endsWith("jk-vault-graph/data.json")) return JSON.stringify(data); throw new Error("no file"); };
  Object.assign(p, { app, manifest: { id: which === "hq" ? "jk-vault-hq" : "jk-vault-graph", version: "0.0.0", dir: ".obsidian/plugins/x" }, loadData: async () => null, saveData: async () => {} });
  const el = { addClass() {}, setText() {}, onClickEvent() {}, createSpan: nothing, createEl: nothing, setAttribute() {}, setAttr() {}, addEventListener() {}, classList: { add() {} } };
  for (const m of ["register", "registerEvent", "registerDomEvent", "registerInterval", "registerHoverLinkSource", "registerMarkdownCodeBlockProcessor", "addSettingTab", "registerObsidianProtocolHandler", "registerEditorSuggest", "registerMarkdownPostProcessor"]) p[m] = () => { other.push(m); };
  p.registerView = t => views.push(t); p.addCommand = c => commands.push(c.id); p.addRibbonIcon = () => el; p.addStatusBarItem = () => el;
  await p.onload();
  return { views, commands, other, plugin: p };
}

(async () => {
  global.window = global.window || { setInterval: () => 0, setTimeout: () => 0, clearTimeout() {}, addEventListener() {} };
  global.document = global.document || { body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: { setProperty() {}, removeProperty() {} }, removeAttribute() {}, setAttribute() {} } };
  try {
    check(typeof build.buildHQPlugin === "function", "build.js builds Vault HQ as its own plugin");
    const out = build.buildHQPlugin(env.rules), manifest = JSON.parse(out["manifest.json"]);
    check(manifest.id === "jk-vault-hq" && manifest.name === "Vault HQ", `its own id and name: ${manifest.id}`);
    const alone = await start("graph", false), hq = await start("hq", true), both = await start("graph", true);
    const HQ = "vault-graph-hq";
    check(alone.views.includes(HQ) && alone.commands.includes("open-hq") && alone.commands.includes("open"), "Vault Graph alone still serves both");
    check(hq.views.join() === HQ, `Vault HQ registers only its screen: ${hq.views}`);
    check(hq.commands.includes("open-hq") && !hq.commands.includes("open") && !hq.commands.includes("self-test"), `Vault HQ has no graph commands: ${hq.commands}`);
    check(!both.views.includes(HQ) && !both.commands.includes("open-hq"), "with Vault HQ enabled, Vault Graph leaves HQ alone");
    check(both.commands.includes("open"), "and keeps its own commands");
    check(!hq.other.includes("registerMarkdownCodeBlockProcessor"), "Vault HQ draws no graph blocks in notes");
    check(hq.plugin.updater === undefined, "Vault HQ does not download Vault Graph's releases over itself");
    const first = await start("hq", true, { hqPalette: "midnight", hqLayout: "board" });
    check(first.plugin.settings.hqPalette === "midnight" && first.plugin.settings.hqLayout === "board", "Vault HQ's first start copies the theme and layout from Vault Graph");
  } catch (e) { fails.push("crashed: " + e.message); }
  finish(fails, "Vault HQ and Vault Graph never do the same job at once", "split plugin");
})();
