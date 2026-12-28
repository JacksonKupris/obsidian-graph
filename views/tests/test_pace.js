// What a moving view costs while nobody is using it (pace.js), counted in real pictures drawn: at most 30 a second in use, 10 after
// a minute with no input, none hidden, off screen or with another program in front, and it carries on when it is looked at again.
// A drag asks for a picture far more often than that: it gets at most 60 a second, whatever the screen's refresh rate.
// Slime mould moves as other scenes do; Modes asks for its own next frame.
//   node tests/test_pace.js
import { checks, openDev, skip } from "./kit.js";
import { makePace } from "../src/pace.js";

const NAME = "pace", { ok, done } = checks(NAME);
// The rule alone, on a stand-in screen that refreshes 250 times a second with a pointer moving all the while.
{
  let queued = null, drawn = 0;
  const quiet = { addEventListener() {}, removeEventListener() {} }, Watch = class { observe() {} disconnect() {} };
  const win = { ...quiet, requestAnimationFrame: f => { queued = f; return 1; }, cancelAnimationFrame() {}, IntersectionObserver: Watch, ResizeObserver: Watch };
  const doc = { ...quiet, defaultView: win, visibilityState: "visible", hasFocus: () => true };
  const pace = makePace({ ...quiet, ownerDocument: doc, isConnected: true, clientWidth: 100 }, { frame: () => drawn++ });
  const refresh = t => { const f = queued; queued = null; if (f) f(t); };
  for (let t = 0; t < 1000; t += 4) { pace.invalidate(); refresh(t); }
  ok(drawn <= 63, `a drag is drawn at most 60 times a second (${drawn})`);
  ok(drawn >= 45, `and is drawn as it moves (${drawn})`);
  refresh(1004); drawn = 0;
  pace.invalidate(); refresh(5000);
  ok(drawn === 1, `one change after a pause is drawn on the next refresh (${drawn})`);
}

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page;
const wait = ms => new Promise(r => setTimeout(r, ms));
try {
  // one picture is many draw calls: count the animation frames in which anything was drawn
  await ev(`(() => {
    let drew = false; window.__pictures = 0; window.__views.dispose(); document.getElementById("host").textContent = "";
    const count = (proto, names) => { for (const n of names) { const was = proto[n]; proto[n] = function (...a) { if (!drew) { drew = true; window.__pictures++; requestAnimationFrame(() => { drew = false; }); } return was.apply(this, a); }; } };
    count(WebGL2RenderingContext.prototype, ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]);
    count(CanvasRenderingContext2D.prototype, ["drawImage", "fillRect"]);
    window.__focus = true; document.hasFocus = () => window.__focus;
    window.__rig = view => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:240px;height:180px;z-index:9"; document.body.appendChild(el);
      window.__m = VaultGraphViews.mountViews(el, { view, data: window.__DATA, inputs: { fold: window.__FOLD }, motion: true, onOpen() {}, onAction() {} }); window.__el = el; return window.__m.view; };
  })()`);
  const perSecond = async (ms = 1500) => { const a = await ev("window.__pictures"); await wait(ms); return (await ev("window.__pictures") - a) / (ms / 1000); };
  const rest = () => wait(400);
  for (const view of ["slime", "modes"]) {
    await ev(`window.__rig(${JSON.stringify(view)})`); await wait(1200);
    const used = await perSecond();
    ok(used > 8 && used <= 33, `${view}: in use it moves, at most 30 pictures a second (${used.toFixed(1)})`);

    await ev(`window.__focus = false`); await rest();
    const away = await perSecond();
    ok(away === 0, `${view}: nothing is drawn while another program is in front (${away.toFixed(1)} a second)`);
    // the host flattens it while another program is in front: there is no second frame to glide over, so it arrives in the first
    const flat = view === "slime" ? await ev(`(async () => { window.__m.tilt(false); await new Promise(r => setTimeout(r, 400)); return window.__m.turn().pitch; })()`) : null;
    if (flat !== null) ok(flat >= 1.49, `${view}: laid flat while another program is in front, it is flat (pitch ${flat.toFixed(2)})`);
    await ev(`window.__focus = true; dispatchEvent(new Event("focus"))`); await rest();
    ok(await perSecond() > 8, `${view}: and it carries on when it is back in front`);

    for (const [what, hide, show] of [
      ["hidden", `window.__el.hidden = true`, `window.__el.hidden = false`],
      ["off screen", `window.__el.style.left = "-4000px"`, `window.__el.style.left = "0px"`],
    ]) {
      await ev(hide); await rest();
      const gone = await perSecond();
      ok(gone === 0, `${view}: nothing is drawn while it is ${what} (${gone.toFixed(1)} a second)`);
      await ev(show); await rest();
      ok(await perSecond() > 8, `${view}: and it carries on when it is shown again`);
    }

    await ev(`window.__m.pace.idleFor(120000)`); await rest();
    const quiet = await perSecond(2000);
    ok(quiet > 3 && quiet <= 12, `${view}: after a minute with no input, about 10 a second (${quiet.toFixed(1)})`);
    await ev(`window.__m.dispose(); window.__el.remove()`); await rest();
    ok(await perSecond(700) <= 1.5, `${view}: nothing is left drawing once it is closed`);
  }
} finally { await page.close(); }
done();
