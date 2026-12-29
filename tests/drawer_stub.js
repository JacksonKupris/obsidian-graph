// Draws the suggestions panel (the drawer) in Node, so a test reads what a person would. Require it before stub.load.
// just enough of Obsidian's element helpers to draw the panel and read what it says
const fakeEl = () => { const el = { kids: [], text: "", dataset: {}, scrollTop: 0 };
  const make = o => { const k = fakeEl(); k.text = (typeof o === "object" && o && o.text) || ""; k.cls = (typeof o === "object" && o && o.cls) || ""; el.kids.push(k); return k; };
  Object.assign(el, { createDiv: make, createSpan: make, createEl: (t, o) => make(o), empty: () => { el.kids = []; }, addClass() {}, setText: t => { el.text = t; },
    querySelectorAll: () => [], appendChild: k => k, setAttribute() {}, addEventListener() {}, classList: { add() {} },
    words: () => [el.text, ...el.kids.map(k => k.words())].filter(Boolean).join(" | ") });
  return el; };
global.document = { createElement: fakeEl, createElementNS: fakeEl, createTextNode: t => Object.assign(fakeEl(), { text: t }) };
// the panel asks for Obsidian while it draws (icons, the file type), after the stub has finished loading
const Module = require("module"), real = Module._load;
Module._load = function (name, ...rest) { return name === "obsidian" ? { setIcon() {}, TFile: class {} } : real.call(this, name, ...rest); };
// shared: the game file's contents (saved picks, hidden items)
async function drawPanel(View, { data, note, ctx, shared = {} }) {
  const view = Object.assign(Object.create(View.prototype), { contentEl: fakeEl(), file: note && { path: note.id, basename: note.name },
    plugin: { graphData: async () => data, readTasks: async () => [], viewActions: () => ctx.api, loadShared: async () => shared, fileAt: () => null }, app: {}, actionCtx: () => ({ ...ctx, icon() {} }), renderSoon() {} });
  drawPanel.view = view;   // a test presses its buttons and draws again
  await view.render(); return view.contentEl.words();
}
module.exports = { fakeEl, drawPanel };
