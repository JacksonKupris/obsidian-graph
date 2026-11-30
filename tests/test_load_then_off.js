#!/usr/bin/env node
// The plugin turned off while it is still starting (it reads its files first): nothing may be registered afterwards.
// Obsidian never takes back what an unloaded plugin registers, so the next "turn on" fails on "existing view type".
//   node tests/test_load_then_off.js        exit 0 = pass
const { checks, finish } = require("./kit");
const env = require("./env"), stub = require("./plugin_stub");
const { fails, check } = checks();
const { Plugin } = stub.load(env.rules);

// start the plugin and turn it off during its read number `offAt` (0 = never): what it registers after that
async function start(offAt) {
  let reads = 0, off = false; const late = [], all = [];
  const p = Object.create(Plugin.prototype);
  const read = value => async () => { if (++reads === offAt) { await new Promise(r => setImmediate(r)); p.onunload(); off = true; }   // between two ticks, as a click is
    return value; };
  const nothing = () => ({});
  const app = { vault: { adapter: { read: async x => { await read()(x); throw new Error("no file"); }, exists: async () => false, list: async () => ({ files: [], folders: [] }), write: async () => {} },
      on: nothing, getName: () => "test", getConfig: () => undefined, getMarkdownFiles: () => [], getAbstractFileByPath: () => null },
    metadataCache: { on: nothing }, workspace: { on: nothing, onLayoutReady() {}, getLeavesOfType: () => [] }, loadLocalStorage: () => null, saveLocalStorage() {} };
  Object.assign(p, { app, manifest: { id: "jk-vault-graph", version: "0.0.0", dir: ".obsidian/plugins/jk-vault-graph" }, loadData: read({}), saveData: async () => {} });
  for (const m of ["register", "registerEvent", "registerDomEvent", "registerInterval", "registerView", "registerHoverLinkSource", "registerMarkdownCodeBlockProcessor",
    "addCommand", "addRibbonIcon", "addSettingTab", "addStatusBarItem", "registerObsidianProtocolHandler", "registerEditorSuggest", "registerMarkdownPostProcessor"]) {
    p[m] = () => { all.push(m); if (off) late.push(m); return { addClass() {}, setText() {}, onClickEvent() {}, createSpan: nothing, createEl: nothing, setAttribute() {}, addEventListener() {}, classList: { add() {} }, style: {} }; };
  }
  let error = null;
  try { await p.onload(); } catch (e) { error = e.message; }
  return { reads, late, all, error };
}

(async () => {
  global.window = global.window || { setInterval: () => 0, setTimeout: () => 0, clearTimeout() {}, addEventListener() {} };
  global.document = global.document || { body: { classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: { setProperty() {}, removeProperty() {} }, removeAttribute() {}, setAttribute() {}, dataset: {} }, addEventListener() {} };
  const normal = await start(0);
  check("a normal start registers the graph's views", [normal.error, normal.all.includes("registerView"), normal.reads > 1], [null, true, true]);
  for (let i = 1; i <= normal.reads; i++) {
    const r = await start(i);
    check(`turned off during read ${i} of ${normal.reads}: nothing is registered afterwards`, [r.error, r.late], [null, []]);
  }
  finish(fails, "turned off while starting registers nothing", "the plugin registered after it was turned off");
})();
