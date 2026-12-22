#!/usr/bin/env node
// Every function either plugin calls by a bare name exists somewhere in it (or is the platform's). A clean-up once removed
// the text box that "Capture a note" opens and left the calls: nothing failed until someone ran the command.
//   node tests/test_no_missing_functions.js
const { checks, finish } = require("./kit");
const env = require("./env"), build = require("../build"), acorn = require("acorn");
const { fails, ok: check } = checks();

// what Obsidian, Electron and a browser provide
const GIVEN = new Set([...Object.getOwnPropertyNames(globalThis), "require", "module", "exports", "window", "document", "navigator", "location", "localStorage", "sessionStorage",
  "requestAnimationFrame", "cancelAnimationFrame", "requestIdleCallback", "cancelIdleCallback", "getComputedStyle", "matchMedia", "alert", "confirm", "prompt", "open", "close", "scrollTo",
  "addEventListener", "removeEventListener", "dispatchEvent", "devicePixelRatio", "createDiv", "createEl", "createSpan", "createFragment", "createSvg", "activeDocument", "activeWindow",
  "ResizeObserver", "IntersectionObserver", "MutationObserver", "Image", "Audio", "Worker", "OffscreenCanvas", "Path2D", "DOMParser", "XMLSerializer", "FileReader", "Option", "Node", "Element",
  "HTMLElement", "HTMLInputElement", "KeyboardEvent", "MouseEvent", "WheelEvent", "PointerEvent", "CustomEvent", "CSS", "DOMMatrix", "createImageBitmap", "getSelection", "innerWidth", "innerHeight",
  "ImageData", "XRWebGLBinding", "XRWebGLLayer", "importScripts", "postMessage", "self", "Notice", "sleep", "moment"]);

function missing(src) {
  const declared = new Set(), called = new Map();
  const pattern = p => {
    if (!p) return;
    if (p.type === "Identifier") declared.add(p.name);
    else if (p.type === "ObjectPattern") p.properties.forEach(x => pattern(x.value || x.argument));
    else if (p.type === "ArrayPattern") p.elements.forEach(pattern);
    else if (p.type === "AssignmentPattern") pattern(p.left);
    else if (p.type === "RestElement") pattern(p.argument);
  };
  (function walk(n) {
    if (!n || typeof n.type !== "string") return;
    if (n.type === "VariableDeclarator") pattern(n.id);
    if (/Function|Class/.test(n.type)) { if (n.id) declared.add(n.id.name); (n.params || []).forEach(pattern); }
    if (n.type === "CatchClause") pattern(n.param);
    if (n.type === "AssignmentExpression" && n.left.type === "Identifier") declared.add(n.left.name);
    if ((n.type === "CallExpression" || n.type === "NewExpression") && n.callee.type === "Identifier") called.set(n.callee.name, n.start);
    for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") walk(v);
  })(acorn.parse(src, { ecmaVersion: "latest" }));
  return [...called].filter(([name]) => !declared.has(name) && !GIVEN.has(name)).map(([name, at]) => `${name} (…${src.slice(Math.max(0, at - 50), at + 30).replace(/\s+/g, " ")}…)`);
}

check(missing("function a() { b(); } a(); const { c } = x; c();").length === 1, "the check itself finds a missing function");
for (const [name, out] of [["Vault Graph", build.buildPlugin(env.rules)], ["Vault HQ", build.buildHQPlugin(env.rules)]]) {
  // the HQ build leaves the graph's renderer out; its one name is only reached from graph-only paths (test_split_plugin)
  const gone = missing(out["main.js"]).filter(x => !(name === "Vault HQ" && x.startsWith("mountVaultGraph ")));
  check(!gone.length, `${name} calls functions it does not have: ${gone.slice(0, 8).join(" | ")}`);
}
// and the two boxes answer what was pressed: closing runs onClose at once, so each must answer before it closes
(async () => {
  const main = build.buildPlugin(env.rules)["main.js"], ast = acorn.parse(main, { ecmaVersion: "latest" });
  const src = ast.body.filter(n => n.type === "FunctionDeclaration" && ["confirmModal", "inputModal"].includes(n.id.name)).map(n => main.slice(n.start, n.end)).join("\n");
  const buttons = [], inputs = [];
  const el = () => ({ createEl: (tag, o = {}) => { const e = { ...el(), text: o.text, style: {}, value: "", focus() {}, setText(t) { this.text = t; }, addEventListener(k, f) { this["on" + k] = f; } }; (tag === "button" ? buttons : tag === "input" ? inputs : []).push(e); return e; }, createDiv: () => el(), setText() {} });
  class Modal { constructor() { this.titleEl = el(); this.contentEl = el(); } open() {} close() { this.closed = true; if (this.onClose) this.onClose(); } }
  if (src) {
    const { confirmModal, inputModal } = new Function("require", src + "; return { confirmModal, inputModal };")(() => ({ Modal }));
    const press = text => buttons.filter(b => b.text === text).pop().onclick();
    const yes = confirmModal({}, "t", "x", "Do it"); press("Do it");
    const no = confirmModal({}, "t", "x"); press("Cancel");
    check((await yes) === true && (await no) === false, "the confirm box answers yes and no");
    const said = inputModal({}, "t", "x", "ph", "OK", v => (v === "banana" ? "not a day" : ""));
    inputs.at(-1).value = "banana"; press("OK");
    let early = false; said.then(() => { early = true; }); await null; await null;
    check(!early, "a refused answer keeps the text box open");
    inputs.at(-1).value = "friday"; press("OK");
    check((await said) === "friday", "then takes the next one");
  } else check(false, "the two boxes are in the plugin");
  finish(fails, "every function either plugin calls exists, and both boxes answer", "missing functions");
})();
