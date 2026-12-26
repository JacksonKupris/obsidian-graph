// speed.js - how hard every view works, in the headless test browser: no Obsidian, nothing on screen, no settings touched.
//   npm run speed                      every view (from the repository's root)
//   npm run speed -- blackhole cosmos  only these
// Counted, so the same on any computer (these fail the run): frames drawn a second in use and behind another program, and
// draw calls in one frame. Milliseconds a frame depend on the graphics card and are shown only.
import { fileURLToPath } from "node:url";
import { openDev, skip } from "./kit.js";
import { FPS } from "../src/pace.js";

export const BUDGET = { busy: FPS + 3, away: 0, calls: 150 };
export const SAID = { busy: "frames a second in use", away: "frames a second behind another program", calls: "draw calls a frame" };
export const over = row => Object.keys(BUDGET).filter(k => row[k] > BUDGET[k]).map(k => `${row.view}: ${row[k]} ${SAID[k]} (budget ${BUDGET[k]})`);

const SAMPLE = 2000;
// a frame is a turn of requestAnimationFrame that drew something; it is timed until a pixel is read back, so the card's share counts
const COUNT = `(() => {
  const P = window.__speed = { frames: 0, calls: 0, ms: 0, used: new Set(), px: new Uint8Array(4) }, raf = window.requestAnimationFrame.bind(window);
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) for (const k of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    const f = C && C.prototype[k]; if (f) C.prototype[k] = function (...a) { P.calls++; P.used.add(this); return f.apply(this, a); }; }
  window.requestAnimationFrame = cb => raf(at => { const t = performance.now(); P.used.clear(); cb(at); if (!P.used.size) return;
    for (const g of P.used) g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, P.px); P.frames++; P.ms += performance.now() - t; });
})()`;

async function sample(page, focus) {
  await page.ev(`document.hasFocus = () => ${focus}; dispatchEvent(new Event(${JSON.stringify(focus ? "focus" : "blur")}))`);
  await new Promise(r => setTimeout(r, 300));
  await page.ev(`Object.assign(window.__speed, { frames: 0, calls: 0, ms: 0, from: performance.now() })`);
  await new Promise(r => setTimeout(r, SAMPLE));
  return page.ev(`(() => { const P = window.__speed, s = (performance.now() - P.from) / 1000; return { fps: P.frames / s, calls: P.frames ? P.calls / P.frames : 0, ms: P.frames ? P.ms / P.frames : 0 }; })()`);
}

export async function measureSpeed(page, view) {
  const err = await page.mount(view, undefined, undefined, { motion: true });
  if (err) throw new Error(`${view}: ${err}`);
  const busy = await sample(page, true), away = await sample(page, false);
  return { view, busy: Math.round(busy.fps), away: Math.round(away.fps), calls: Math.round(busy.calls), ms: +busy.ms.toFixed(1) };
}

export async function openSpeed() {
  const page = await openDev();
  if (page) await page.ev(COUNT);
  return page;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = await openSpeed();
  if (!page) skip("speed");
  const failed = [];
  try {
    const all = await page.ev("VaultGraphViews.VIEWS.map(v => v.id)"), asked = process.argv.slice(2);
    const unknown = asked.filter(v => !all.includes(v));
    if (unknown.length) throw new Error(`no view called ${unknown.join(", ")}. The views: ${all.join(", ")}`);
    console.log("| View | fps in use | fps behind | draw calls | ms a frame |\n|---|---|---|---|---|");
    for (const view of asked.length ? asked : all) {
      const r = await measureSpeed(page, view);
      failed.push(...over(r));
      console.log(`| ${r.view} | ${r.busy} | ${r.away} | ${r.calls} | ${r.ms} |`);
    }
  } finally {
    await page.close();
  }
  console.log(failed.length ? `\nOver budget:\n  ${failed.join("\n  ")}` : "\nEvery view measured is within budget.");
  process.exit(failed.length ? 1 : 0);
}
