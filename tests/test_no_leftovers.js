#!/usr/bin/env node
// When a screen is rewritten, what it used goes with it: no function nothing calls, no plugin action no screen asks for, no style for a class
// nothing writes, and no guide that points at a file that has gone.
//   node tests/test_no_leftovers.js        exit 0 = pass; each finding says the file and the name
const acorn = require("acorn"), fs = require("fs"), path = require("path"), cp = require("child_process");
const { checks, finish } = require("./kit"), ROOT = path.join(__dirname, "..");
const { fails, ok: check } = checks();

// Obsidian calls these on a view, a dialog or the plugin itself
const HOST = new Set(["constructor", "getItems", "getItemText", "onChooseItem", "onExternalSettingsChange", "getViewType", "getDisplayText", "getIcon", "onOpen", "onClose",
  "onload", "onunload", "display", "renderSuggestion", "getSuggestions", "onChooseSuggestion", "hide", "getState", "setState", "onResize", "onPaneMenu"]);
// lists the app doesn't read: the tests hold its tables to them
const FOR_TESTS = new Set(["SCALES", "TODAY_KINDS", "STATE_WRITERS"]);
// the folders that are joined into one file, and share its names
const JOINED = ["src/graph/view/", "src/hq/", "src/plugin/"];

const files = cp.execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(f => f && fs.existsSync(path.join(ROOT, f)));
const text = new Map(files.filter(f => /(\.(js|css|md)|^config\/rules\.json)$/.test(f) &&!/^views\/(dist|vendor)\//.test(f)).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8").replace(/\r\n/g, "\n")]));
const uncommented = t => t.split("\n").map(l => (/^\s*\/\//.test(l) ? "" : l.replace(/\s\/\/ .*$/, ""))).join("\n");
const each = (n, f, up = []) => { f(n, up); for (const k in n) for (const v of Array.isArray(n[k]) ? n[k] : [n[k]]) if (v && typeof v.type === "string") each(v, f, [n, ...up]); };
const parse = t => acorn.parse(t, { ecmaVersion: "latest", allowReturnOutsideFunction: true });
const jsOf = (all, dir) => [...all].filter(([f]) => dir.test(f) && f.endsWith(".js"));

// a name said once is only its own definition; one listed in an export ({ a, b }) is said once more there
function unusedNames(all) {
  const app = jsOf(all, /^(src|views\/src|scripts)\/|^build\.js$/), count = new Map(), out = [];
  for (const [, t] of app) for (const w of uncommented(t).match(/[\w$]+/g) || []) count.set(w, (count.get(w) || 0) + 1);
  const units = jsOf(all, /^src\/core\/[^/]+$/).map(([f, t]) => [f, t]);
  for (const dir of JOINED) units.push([dir, app.filter(([f]) => f.startsWith(dir) && !f.slice(dir.length).includes("/")).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, t]) => t).join("\n")]);
  for (const [f, t] of units) {
    const listed = new Map(), named = []; each(parse(t), (n, up) => {
      if (n.type === "Property" && n.shorthand && up[0].type === "ObjectExpression") listed.set(n.key.name, (listed.get(n.key.name) || 0) + 1);
      if (n.type === "FunctionDeclaration" && up.length > 1) named.push(n.id.name);
      if (n.type === "MethodDefinition" && !n.computed && f === "src/plugin/" && !HOST.has(n.key.name)) named.push(n.key.name);
      if (n.type === "VariableDeclarator" && n.id.type === "Identifier") named.push(n.id.name);
    });
    for (const name of new Set(named)) if (!FOR_TESTS.has(name) && count.get(name) - Math.min(1, listed.get(name) || 0) <= 1) out.push(`${f}: ${name}`);
  }
  return out;
}
// what the plugin hands its screens (viewActions), against every other file
function unaskedActions(all) {
  const f0 = "src/plugin/40-note-actions.js", t = all.get(f0), a = t.indexOf("  viewActions(owner) {"), b = t.indexOf("\n  }", a), keys = [...t.slice(a, b).matchAll(/^ {6}(\w+):/gm)].map(m => m[1]);
  check(a > 0 && keys.length > 30, `found ${keys.length} plugin actions in ${f0}: has viewActions moved?`);
  const screens = jsOf(all, /^(src|views\/src)\//).map(([f, s]) => uncommented(f === f0 ? s.slice(0, a) + s.slice(b) : s)).join("\n");
  // "this.x" and "x(" at the start of a method are the plugin's own; anything else asks for the action
  return keys.filter(k => ![...screens.matchAll(new RegExp(`(^|[^\\w$])(this\\.)?${k}(?![\\w$])`, "gm"))].some(m => !m[2] && !new RegExp(`(^|\\n) {2}(async )?${k}\\($`).test(screens.slice(Math.max(0, m.index - 10), m.index + m[0].length + 1))));
}
// a class is written whole, or built from a stem ("vg-lg-" + kind)
function unwornStyles(all) {
  const js = jsOf(all, /^(src|views\/src)\//).map(([, t]) => uncommented(t)).join("\n"), said = new Set(js.match(/vgl?-[\w-]*\w/g)), out = new Set();
  const stems = [...js.matchAll(/(vgl?-[\w-]*-)(?:\$\{|["'`] ?\+)/g)].map(m => m[1]);
  for (const [f, t] of all) if (/^(src|views\/src)\/.*\.css$/.test(f)) for (const m of t.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.(vgl?-[\w-]*\w)/g)) if (!said.has(m[1]) && !stems.some(s => m[1].startsWith(s))) out.add(`${f}: .${m[1]}`);
  return [...out];
}
// a path in a guide is from the repository's root, the guide's own folder, src/ or views/
function lostPaths(all) {
  const there = new Set(files), out = [];
  for (const [f, t] of all) if (f.endsWith(".md") && !/CHANGELOG/.test(f)) for (const m of t.matchAll(/[`( ](?:\.\/)?((?:[\w.-]+\/)+[\w.-]*\.(?:js|py|md|css|json|mjs|html))[`) #]/g)) {
    const p = m[1]; if (/(^|\/)(dist|\.out)\/|^_scripts\//.test(p)) continue;   // made by a build, or in the vault
    if (![p, path.posix.join(path.posix.dirname(f), p), "src/" + p, "views/" + p].some(x => there.has(x))) out.push(`${f}: ${p}`);
  }
  return out;
}

// a folder named in the rules is one some code reads: every vault's rules file must carry each, so a dead one breaks installs
function unreadFolders(all) {
  const code = jsOf(all, /^(src|views\/src|scripts|tests)\/|^build\.js$/).map(([, s]) => uncommented(s)).join("\n");
  return Object.keys(JSON.parse(all.get("config/rules.json")).folders).filter(k => !k.startsWith("_") && !new RegExp(`\\b(folders|FOLDERS|F)(\\.${k}\\b|\\[["']${k}["']\\])`).test(code));
}

const CHECKS = [
  ["no code reads this folder setting", unreadFolders, "config/rules.json", null, "leftOverFolder"],
  ["nothing calls it", unusedNames, "src/hq/00-core.js", "\nfunction leftOverForTest() {}\n", "leftOverForTest"],
  ["no screen asks for this action", unaskedActions, "src/plugin/40-note-actions.js", null, "leftOverAction"],
  ["nothing writes this class", unwornStyles, "src/hq/hq.css", "\n.vg-left-over { top: 0; }\n", "vg-left-over"],
  ["the guide names a file that isn't there", lostPaths, "README.md", "\n`src/left/over.js`\n", "src/left/over.js"],
];
for (const [says, find, file, extra, name] of CHECKS) {
  for (const x of find(text)) fails.push(`${x} (${says})`);
  // each check finds one planted on purpose
  const planted = new Map(text), t = text.get(file); planted.set(file, name === "leftOverFolder" ? t.replace('"folders": {', '"folders": { "leftOverFolder": "x",') : extra ?t + extra : t.replace(/( {2}viewActions\(owner\) \{[\s\S]*?\n)( {6}\w+:)/, `$1      ${name}: () => 1,\n$2`));
  check(find(planted).some(x => x.includes(name)), `the check "${says}" missed one planted in ${file}`);
}
finish(fails, "nothing left behind: every function, plugin action and style is used, and every file the guides name exists", "leftovers");
