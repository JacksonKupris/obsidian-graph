#!/usr/bin/env node
// How hard each view works, measured in the running Obsidian. For every view: the frames it draws a second and how long
// one takes (its drawing included, graphics card too) as it arrives, once it has come to rest, with Obsidian in the
// background, and after you have left it for the graph. A view at rest that keeps drawing makes a computer run hot.
// The window is held in front while it measures (Windows slows a covered one, which would make every number wrong).
//   npm run perf                       every view in the running Obsidian
//   npm run perf -- 2d neural city     only these (view keys)
//   npm run perf -- --out perf.md      also write the table to a file
//   npm run perf -- --gate             fail when a view goes over the budget below
//   npm run perf -- --away             stop, with what it has, as soon as someone uses the computer
// On the graph (2d, 3d) a note is also held and moved, as the mouse would; in Cosmos (flat and 3D) a body is, and the sky is
// put back as it was afterwards.
// Needs what look.js needs (scripts/lib/obsidian.js). It switches your open graph between views and puts it back.
const fs = require("fs");
const { obsidian, TAB, sleep } = require("./lib/obsidian.js");
const { verdict, best, busy } = require("./lib/perf-verdict.js");

// share of one processor core a view may use: at rest, with Obsidian in the background, and once left
const BUDGET = { idle: 35, background: 5, left: 5 };
const SAMPLE = 3000, REST_WAIT = 60000, TIMES = 3;   // a budgeted reading is the calmest of this many

const { ev, openGraph, fail } = obsidian("perf");
const args = process.argv.slice(2), gate = args.includes("--gate");
if (gate) args.splice(args.indexOf("--gate"), 1);
const away = args.includes("--away");
if (away) args.splice(args.indexOf("--away"), 1);
const outAt = args.indexOf("--out"), out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;

// Each frame is timed until one pixel of what it drew is read back: the script has to wait for the graphics card, so the
// card's share is counted. A frame here is a turn the view asked for; a paced view skips most of them (views/src/pace.js).
// focus: what document.hasFocus() answers.
const WIN = `window.require('electron').remote.getCurrentWindow()`;
const PATCH = `(()=>{if(window.__perf)return 1;const P=window.__perf={n:0,ms:0,draws:0,pics:0,picms:0,used:new Set(),px:new Uint8Array(4),raf:window.requestAnimationFrame,focus:true,gl:[]};
  const w=${WIN};w.show();w.setAlwaysOnTop(true);
  window.requestAnimationFrame=cb=>P.raf.call(window,at=>{const t=performance.now();P.used.clear();cb(at);for(const g of P.used)g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,P.px);P.n++;const d=performance.now()-t;if(P.used.size){P.pics++;P.picms+=d}P.ms+=d});
  document.hasFocus=()=>P.focus;
  for(const C of [window.WebGL2RenderingContext,window.WebGLRenderingContext]){if(!C)continue;for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const f=C.prototype[k];if(!f)continue;P.gl.push([C.prototype,k,f]);C.prototype[k]=function(...a){P.used.add(this);P.draws++;return f.apply(this,a)}}}return 1})()`;
const UNPATCH = `(()=>{const P=window.__perf;if(!P)return 1;window.requestAnimationFrame=P.raf;${WIN}.setAlwaysOnTop(false);delete document.hasFocus;for(const [o,k,f] of P.gl)o[k]=f;delete window.__perf;return 1})()`;

function sample(focus) {
  ev(`(()=>{const P=window.__perf;P.focus=${focus};P.n=0;P.ms=0;P.draws=0;P.pics=0;P.picms=0;P.t=performance.now();return 1})()`);
  sleep(SAMPLE);
  const r = JSON.parse(ev(`(()=>{const P=window.__perf,s=(performance.now()-P.t)/1000;return JSON.stringify({fps:P.n/s,frame:P.n?P.ms/P.n:0,busy:P.ms/s/10,draws:P.draws/s,pics:P.pics/s,share:P.picms/s/10})})()`));
  return { fps: Math.round(r.fps), frame: +r.frame.toFixed(1), busy: Math.round(r.busy), draws: Math.round(r.draws), pics: Math.round(r.pics), share: Math.round(r.share) };
}

const steady = focus => best(Array.from({ length: TIMES }, () => sample(focus)));

// until the layout and camera have stopped: the seconds it took
function rest() {
  const from = Date.now();
  while (Date.now() - from < REST_WAIT && ev(`(()=>{${TAB}return d.moving()?1:0})()`) === "1") sleep(1000);
  return Math.round((Date.now() - from) / 1000);
}

// Holds a note of the graph, or a body of Cosmos, and moves it in a small circle from inside the page: 1 when there was one.
const FIND = {
  note: `const cv=el.querySelector('.vg-cv');if(!cv||!d.noteAt)return 0;const r=cv.getBoundingClientRect();
  let at=null;for(let y=r.height*0.25;y<r.height*0.75&&!at;y+=5)for(let x=r.width*0.2;x<r.width*0.7;x+=5)if(d.noteAt(x,y)){at=[r.left+x,r.top+y];break}`,
  cosmos: `const cv=el.querySelector('.vg-cv');if(!cv||!d.bodySpots)return 0;const r=cv.getBoundingClientRect();
  let at=null;for(const s of d.bodySpots()){const [x,y,w,h]=s.box,p=[r.left+x+w/2,r.top+y+h/2];if(document.elementFromPoint(p[0],p[1])===cv){at=p;break}}`,
  cosmos3d: `const cv=el.querySelector('.vg-lib canvas'),api=d.scenes().cosmos3d.api;if(!cv||!api.handle())return 0;const h=api.handle(),r=cv.getBoundingClientRect();
  const holes=new Set(h.api.layout().bodies.filter(b=>b.type==='blackhole').map(b=>b.id));
  let at=null;for(const s of h.api.spots().spots){if(s.id!=='cloud'&&!holes.has(s.id)&&h.keyAt(r.left+s.x,r.top+s.y)?.id===s.id){at=[r.left+s.x,r.top+s.y];break}}`,
};
const grab = find => `(()=>{${TAB}${find}
  if(!at)return 0;const send=(type,x,y,buttons)=>cv.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'mouse',clientX:x,clientY:y,button:0,buttons,bubbles:true}));
  cv.setPointerCapture=()=>{};send('pointerdown',at[0],at[1],1);let i=0;
  const timer=setInterval(()=>{i++;send('pointermove',at[0]+90*Math.sin(i/15),at[1]+60*Math.cos(i/15),1)},8);
  window.__perfDrag=()=>{clearInterval(timer);send('pointerup',at[0],at[1],0);delete cv.setPointerCapture;delete window.__perfDrag};return 1})()`;
const DRAGGED = { "2d": FIND.note, "3d": FIND.note, cosmos: FIND.cosmos, cosmos3d: FIND.cosmos3d };

openGraph();
const all = JSON.parse(ev(`(()=>{${TAB}return JSON.stringify(d.views())})()`));
const keys = args.length ? args : all;
const unknown = keys.filter(k => !all.includes(k));
if (unknown.length) fail(`no view called ${unknown.join(", ")}. The views: ${all.join(", ")}`);
const gpu = ev(`(()=>{const g=document.createElement('canvas').getContext('webgl2');if(!g)return 'none';const i=g.getExtension('WEBGL_debug_renderer_info');return String(g.getParameter(i?i.UNMASKED_RENDERER_WEBGL:g.RENDERER))})()`);
// the view as it is now, and Cosmos's sky (only a view saved in Cosmos holds it): both are put back at the end
ev(`(()=>{${TAB}window.__perfWas=d.saved.snapshot('perf');d.setView('cosmos');window.__perfSky=d.saved.snapshot('perf sky');d.saved.apply(window.__perfWas);return 1})()`);
const rows = [];
ev(PATCH);
try {
  if (ev("document.visibilityState") !== "visible") fail("The Obsidian window is not on screen (minimised, or the PC is locked). Bring it up and run this again.");
  for (const key of keys) {
    if (away && +ev(`window.require('electron').remote.powerMonitor.getSystemIdleTime()`) < 30) { console.log(`Someone is using the computer: stopped before ${key}.`); break; }
    ev(`(()=>{${TAB}d.setView(${JSON.stringify(key)});return 1})()`);
    const arriving = sample(true), settle = rest() + SAMPLE / 1000;
    sleep(SAMPLE);
    const idle = steady(true), background = steady(false);
    let drag = null;
    if (DRAGGED[key] && ev(grab(DRAGGED[key])) === "1") { drag = sample(true); ev("window.__perfDrag()"); rest(); }
    ev(`(()=>{${TAB}d.setView('2d');return 1})()`);
    rest(); sleep(SAMPLE);
    const left = steady(false);
    rows.push({ key, arriving, settle, idle, background, left, drag });
    console.log(`${key.padEnd(14)} arriving ${arriving.busy}% (${arriving.fps} fps, ${arriving.frame} ms)  at rest ${busy(idle)} (${idle.fps} fps, ${idle.frame} ms)  background ${busy(background)} (${background.fps} fps)  left ${busy(left)} (${left.fps} fps)` + (drag ? `  dragging ${drag.busy}% (${drag.fps} fps, ${drag.pics} WebGL pictures/s taking ${drag.share}%, ${drag.frame} ms)` : ""));
  }
} finally {
  ev("window.__perfDrag && window.__perfDrag()");
  ev(UNPATCH);
  ev(`(()=>{${TAB}for(const was of [window.__perfSky,window.__perfWas])if(was)d.saved.apply(was);delete window.__perfSky;delete window.__perfWas;return 1})()`);
}
const table = [`Graphics: ${gpu}`, "", "Busy = share of one processor core, the calmest of three readings (the busiest in brackets when far apart). Sorted by the heaviest at rest.", "",
  "| View | Arriving | fps | ms a frame | Seconds to rest | At rest | fps | Background | Left |", "|---|---|---|---|---|---|---|---|---|",
  ...[...rows].sort((a, b) => b.idle.busy - a.idle.busy).map(r => `| ${r.key} | ${r.arriving.busy}% | ${r.arriving.fps} | ${r.arriving.frame} | ${r.settle} | ${busy(r.idle)} | ${r.idle.fps} | ${busy(r.background)} | ${busy(r.left)} |`)].join("\n");
const said = verdict(rows, keys, BUDGET);
if (rows.length) console.log("\n" + table);
if (out && rows.length) fs.writeFileSync(out, table + "\n");
console.log("\n" + said.text);
process.exit(said.failed || (gate && said.over) ? 1 : 0);
