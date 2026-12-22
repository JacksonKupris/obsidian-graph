#!/usr/bin/env node
// Look at the views in the running Obsidian: opens each one through the real view picker, waits until it has drawn, saves a
// screenshot and says what it found. For checking a change (npm run deploy -- --plugin puts the local build in first).
//   npm run look                              every library view
//   npm run look -- "Load paths" "Cas9"       only these (the names in the picker)
//   npm run look -- --3d "City"           switch the 2D/3D toggle to 3D first (a 3D view opens flat by default)
//   npm run look -- "key:cosmos3d"      a view by its internal key, for one the picker does not list (a library view not yet in the menu)
//   npm run look -- --out some/folder         where the screenshots go (default: ./look-shots)
// Needs Obsidian running with this vault open and its command line on (Settings > General > Advanced). The CLI is
// `obsidian` on the PATH, or set OBSIDIAN_CLI to its file (Windows: the Obsidian.com next to Obsidian.exe).
// An Obsidian window that is minimised or behind another is not painted, so the page never gets an animation frame and a
// view stays half drawn (labels in the corner, an empty canvas). This script runs the frames on a timer instead, so what it
// photographs is what the window would show. The screenshot and the check use the same drawn page.
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");

const args = process.argv.slice(2), want3d = args.includes("--3d");
if (want3d) args.splice(args.indexOf("--3d"), 1);
const outAt = args.indexOf("--out");
const out = path.resolve(outAt >= 0 ? args.splice(outAt, 2)[1] : "look-shots");
const views = args.length ? args : ["Before and after a note", "Load paths", "Slime mould", "Natural splits", "Genome fold", "Cas9"];
const WIN_DEFAULT = "D:\\Obsidian\\Obsidian.com";
const bin = process.env.OBSIDIAN_CLI || (process.platform === "win32" && fs.existsSync(WIN_DEFAULT) ? WIN_DEFAULT : "obsidian");

function cli(...a) {
  const r = spawnSync(bin, a, { encoding: "utf8", timeout: 60e3 });
  if (r.error) fail(`Could not run the Obsidian command line (${bin}): ${r.error.message}\nTurn it on in Obsidian (Settings > General > Advanced), or set OBSIDIAN_CLI to its file.`);
  return (r.stdout || "").trim() + (r.status ? "\n" + (r.stderr || "") : "");
}
const fail = m => { console.error("look: " + m); process.exit(2); };
const ev = code => { const o = cli("eval", `code=${code}`); if (/^Error/m.test(o) && !o.startsWith("=>")) throw new Error(o.split("\n")[0]); return o.replace(/^=> ?/, ""); };
const sleep = ms => spawnSync(process.execPath, ["-e", `setTimeout(()=>{},${ms})`]);

// the graph tab, wherever it is: an open tab can sit behind another one, and the plugin keeps a page of its own off screen
const TAB = `const leaf=app.workspace.getLeavesOfType('vault-graph')[0],el=leaf&&leaf.view.containerEl,d=leaf&&leaf.view.handle&&leaf.view.handle._debug;`;
// what the page says about the open view: its name in the View box, whether a report has finished, and a picture's labels
const STATE = `(()=>{${TAB}const p=el&&el.querySelector('.vg-viewsel');if(!p||!d||!el.offsetWidth)return JSON.stringify({view:null});const L=[...el.querySelectorAll('.vgv-labels > *')].filter(l=>l.style.display!=='none'),o=p.selectedOptions[0],report=p.value.startsWith('lens:'),body=el.querySelector('.vg-lens-body');return JSON.stringify({view:o?o.textContent:'',report,settled:!report||!!(body&&!body.hasAttribute('aria-busy')&&body.textContent.trim()&&d.chartsSettled()),over:report&&body?body.scrollWidth-body.clientWidth:0,labels:L.length,unplaced:L.filter(l=>!l.style.transform).length,vis:document.visibilityState,w:(el.querySelector('.vg-lib canvas')||el.querySelector('canvas')||{}).width||0})})()`;
const state = () => JSON.parse(ev(STATE));
// the window's own paint, asked for now: dev:screenshot hands back the last frame a hidden window painted, one view behind
const capture = file => ev(`(async()=>{const w=window.require('electron').remote.getCurrentWindow();const i=await w.webContents.capturePage();window.require('fs').writeFileSync(${JSON.stringify(file)},i.toPNG());return 1})()`);
const byKey = name => name.startsWith("key:");
const pick = name => byKey(name)
  ? ev(`(()=>{${TAB}const k=${JSON.stringify(name.slice(4))};if(!d||!d.scenes()[k])return 'no view with that key';d.setView(k);return 'ok'})()`)
  : ev(`(()=>{${TAB}const s=el.querySelector('.vg-viewsel'),o=[...s.options].find(x=>x.textContent===${JSON.stringify(name)});if(!o)return 'no view called that';s.value=o.value;s.dispatchEvent(new Event('change'));return 'ok'})()`);
const front = () => ev(`(async()=>{${TAB}if(!leaf)return 0;await app.workspace.revealLeaf(leaf);return 1})()`);

if (!/^=>|^\{|\w/.test(cli("version"))) fail("Obsidian did not answer. Open the vault in Obsidian first.");
if (front() !== "1") { cli("command", "id=jk-vault-graph:open"); sleep(3000); front(); }
for (let i = 0; i < 20 && state().view === null; i++) sleep(500);
if (state().view === null) fail("The Vault Graph view is not open. Open it from Obsidian (command: Vault Graph: open) and run this again.");
// frames on a timer, once per page load (a reload of the plugin starts a fresh page state)
ev(`(()=>{if(!window.__lookRaf){window.__lookRaf=1;window.requestAnimationFrame=cb=>setTimeout(()=>cb(performance.now()),16)}return 1})()`);
fs.mkdirSync(out, { recursive: true });

// a report has finished and fits its panel; a picture has a canvas and every label has a place
const drew = (name, s) => !!s && (byKey(name) || s.view === name) && s.settled && s.over <= 1 && s.unplaced === 0 && s.w > 0;
let bad = 0;
for (const name of views) {
  const got = pick(name);
  if (got !== "ok") { console.log(`FAIL ${name}: ${got}`); bad++; continue; }
  if (want3d) { ev(`(()=>{${TAB}d.setDim("3d");return 1})()`); sleep(4000); }
  let s = null;
  for (let i = 0; i < 25; i++) { sleep(400); s = state(); if (drew(name, s)) break; }
  const shot = path.join(out, name.replace(/^key:/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png");
  sleep(700); capture(shot);   // a hidden window hands back the paint before the latest, so the first capture is thrown away
  sleep(300); capture(shot);
  const flat = want3d && ev(`(()=>{const b=document.querySelector("[data-dim='3d']");return b&&b.getAttribute("aria-pressed")==="true"?"3d":"flat"})()`) !== "3d";
  if (flat) console.log(`FAIL ${name}: 3D was asked for and the view stayed flat`);
  const good = !flat && drew(name, s) && fs.existsSync(shot);
  if (!good) bad++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${!s ? "no state" : s.report ? `report, ${s.settled ? "finished" : "not finished"}, ${s.over}px off the side` : `${s.labels} labels, ${s.unplaced} unplaced, canvas ${s.w}px, window ${s.vis}`} -> ${shot}`);
}
const errs = cli("dev:errors").split("\n").filter(l => /\S/.test(l) && !/No errors captured|isShown|app:\/\/obsidian|enhance\.js/.test(l));
if (errs.length) { console.log("errors:\n  " + errs.slice(0, 6).join("\n  ")); }
console.log(bad ? `${bad} of ${views.length} views did not draw or fit. Open the screenshot, then check the console (Ctrl+Shift+I).` : `All ${views.length} views drew. Open the screenshots in ${out} and read them: a view can draw and still look wrong.`);
process.exit(bad ? 1 : 0);
