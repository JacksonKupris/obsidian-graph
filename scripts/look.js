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
const fs = require("fs"), path = require("path");
const { obsidian, TAB, sleep } = require("./lib/obsidian.js");
const { flatShare, BLANK } = require("./lib/blank.js");

const args = process.argv.slice(2), want3d = args.includes("--3d");
if (want3d) args.splice(args.indexOf("--3d"), 1);
const outAt = args.indexOf("--out");
const out = path.resolve(outAt >= 0 ? args.splice(outAt, 2)[1] : "look-shots");
const views = args.length ? args : ["Before and after a note", "Load paths", "Slime mould", "Natural splits", "Genome fold", "Cas9"];
const { cli, ev, openGraph } = obsidian("look");

// what the page says about the open view: its name in the View box, whether a report has finished, and a picture's labels
const STATE = `(()=>{${TAB}const p=el&&el.querySelector('.vg-viewsel');if(!p||!d||!el.offsetWidth)return JSON.stringify({view:null});const L=[...el.querySelectorAll('.vgv-labels > *')].filter(l=>l.style.display!=='none'),o=p.selectedOptions[0],report=p.value.startsWith('lens:'),body=el.querySelector('.vg-lens-body');return JSON.stringify({view:o?o.textContent:'',report,settled:!report||!!(body&&!body.hasAttribute('aria-busy')&&body.textContent.trim()&&d.chartsSettled()),over:report&&body?body.scrollWidth-body.clientWidth:0,labels:L.length,unplaced:L.filter(l=>!l.style.transform).length,vis:document.visibilityState,w:(el.querySelector('.vg-lib canvas')||el.querySelector('canvas')||{}).width||0})})()`;
const state = () => JSON.parse(ev(STATE));
// the window's own paint, asked for now: dev:screenshot hands back the last frame a hidden window painted, one view behind
const capture = file => ev(`(async()=>{const w=window.require('electron').remote.getCurrentWindow();const i=await w.webContents.capturePage();window.require('fs').writeFileSync(${JSON.stringify(file)},i.toPNG());return 1})()`);
const byKey = name => name.startsWith("key:");
const pick = name => byKey(name)
  ? ev(`(()=>{${TAB}const k=${JSON.stringify(name.slice(4))};if(!d||!d.scenes()[k])return 'no view with that key';d.setView(k);return 'ok'})()`)
  : ev(`(()=>{${TAB}const s=el.querySelector('.vg-viewsel'),o=[...s.options].find(x=>x.textContent===${JSON.stringify(name)});if(!o)return 'no view called that';s.value=o.value;s.dispatchEvent(new Event('change'));return 'ok'})()`);

openGraph();
// Frames on a timer while this runs. The window's own are put back at the end, however it ends: left in place, Obsidian
// would go on drawing while hidden.
ev(`(()=>{if(!window.__lookRaf){window.__lookRaf=window.requestAnimationFrame;window.requestAnimationFrame=cb=>setTimeout(()=>cb(performance.now()),16)}return 1})()`);
const putBack = () => ev(`(()=>{if(window.__lookRaf){window.requestAnimationFrame=window.__lookRaf;delete window.__lookRaf}return window.requestAnimationFrame.toString().includes('[native code]')?'own frames':'still on a timer'})()`);
process.on("exit", () => { const got = putBack(); if (got !== "own frames") { console.log(`FAIL Obsidian's own frames were not put back (${got}). Reload it: Ctrl+P, "Reload app without saving".`); process.exitCode = 1; } });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(1));
fs.mkdirSync(out, { recursive: true });

// how much of a library view's picture is one colour, in the screenshot just taken; 0 where there is no such canvas
const flatness = file => ev(`(()=>{${TAB}const c=el&&el.querySelector('.vg-lib canvas');if(!c||!c.offsetWidth)return 0;const i=window.require('electron').remote.nativeImage.createFromPath(${JSON.stringify(file)}),s=i.getSize(),k=s.width/window.innerWidth,r=c.getBoundingClientRect();return (${flatShare})(i.toBitmap(),s.width,{x:r.left*k,y:r.top*k,w:r.width*k,h:r.height*k})})()`);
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
  const share = s && !s.report && fs.existsSync(shot) ? Number(flatness(shot)) : 0, blank = share > BLANK;
  if (blank) console.log(`FAIL ${name}: the picture is blank (${Math.round(share * 100)}% one colour)`);
  const good = !flat && !blank && drew(name, s) && fs.existsSync(shot);
  if (!good) bad++;
  console.log(`${good ? "ok  " : "FAIL"} ${name}: ${!s ? "no state" : s.report ? `report, ${s.settled ? "finished" : "not finished"}, ${s.over}px off the side` : `${s.labels} labels, ${s.unplaced} unplaced, canvas ${s.w}px, window ${s.vis}`} -> ${shot}`);
}
const errs = cli("dev:errors").split("\n").filter(l => /\S/.test(l) && !/No errors captured|isShown|app:\/\/obsidian|enhance\.js/.test(l));
if (errs.length) { console.log("errors:\n  " + errs.slice(0, 6).join("\n  ")); }
console.log(bad ? `${bad} of ${views.length} views did not draw or fit. Open the screenshot, then check the console (Ctrl+Shift+I).` : `All ${views.length} views drew. Open the screenshots in ${out} and read them: a view can draw and still look wrong.`);
process.exit(bad ? 1 : 0);
