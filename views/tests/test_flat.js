// Every view has a flat picture: tilt(false) looks straight down with no depth to speak of, a drag slides it and never turns
// it, motion doesn't turn it, and tilt(true) brings the 3D view back as it opened. Real dev page, every view the library lists.
//   node tests/test_flat.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "flat", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const turn = () => ev(`${V}.turn()`);
const at = p => ev(`${V}.pageAt(${JSON.stringify(p)})`);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// how far a step upwards moves on screen, as a share of how far the same step across the ground moves
const depth = async () => { const o = await at([0, 0, 0]), up = await at([0, 4, 0]), side = await at([4, 0, 0]), back = await at([0, 0, 4]); return apart(o, up) / Math.max(apart(o, side), apart(o, back)); };
// how much bigger the same ground step looks when it is nearer the viewer above (1: no perspective at all)
const grows = async h => apart(await at([0, h, 0]), await at([4, h, 0])) / apart(await at([0, 0, 0]), await at([4, 0, 0]));
// a place to start a drag: bare picture, still bare once the pointer rests there (a name shown on hover takes the press)
const bare = async b => {
  for (const [fx, fy] of [[0.55, 0.6], [0.62, 0.66], [0.7, 0.55], [0.5, 0.72], [0.66, 0.45], [0.8, 0.62]]) {
    const p = { x: b.x + b.w * fx, y: b.y + b.h * fy };
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...p });
    await page.drawn();
    if (await ev(`document.elementFromPoint(${p.x}, ${p.y}).tagName === "CANVAS"`)) return p;
  }
  throw new Error("no bare spot to drag from");
};
const size = () => ev(`(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
try {
  const all = await ev("VaultGraphViews.VIEWS.map(v => v.id)");
  ok(all.length > 12, `views to check (${all.join(" ")})`);
  for (const view of all) {
    if (await page.mount(view) !== null) { ok(false, `${view} mounts`); continue; }
    await page.drawn();
    const flatFirst = !(await ev(`${V}.tilt()`));   // the Heat clock opens flat
    if (flatFirst) await ev(`${V}.tilt(true)`);
    const home = await turn(), deep = await depth();
    same(`${view}: the host can lay it flat`, await ev(`${V}.tilt(false)`), false);
    await page.drawn(); await page.shot(`flat-${view}`);
    const flat = await turn(), shallow = await depth();
    ok(flat.pitch >= 1.49, `${view}: flat looks straight down (pitch ${flat.pitch.toFixed(2)})`);
    ok(shallow < 0.2 && shallow < deep / 2, `${view}: flat shows next to no depth (a step up is ${shallow.toFixed(2)} of a step across; ${deep.toFixed(2)} in 3D)`);
    const near = await grows(flat.dist * 0.2);
    if (view !== "clock") ok(Math.abs(near - 1) < 0.1, `${view}: flat has next to no perspective (a step looks ${near.toFixed(2)} times as long when higher up)`);
    const b = await size(), from = await bare(b), was = await at([0, 0, 0]);
    await page.drag(from, { x: from.x - 120, y: from.y - 40 });
    const slid = await turn(), now = await at([0, 0, 0]);
    same(`${view}: a drag doesn't turn a flat picture`, [slid.yaw, slid.pitch], [flat.yaw, flat.pitch]);
    ok(was.x - now.x > 60, `${view}: a drag slides it with the pointer (${(was.x - now.x).toFixed(0)} px)`);
    await ev(`${V}.turn({ yaw: 1.2, pitch: 0.4 })`);
    same(`${view}: asking it to turn leaves it looking down`, (await turn()).pitch, flat.pitch);
    ok((await page.grid(16)).some(p => p.key), `${view}: things in the flat picture can still be picked`);
    same(`${view}: and back into 3D`, await ev(`${V}.tilt(true)`), true);
    const back = await turn();
    if (!flatFirst) same(`${view}: 3D comes back as it opened`, [back.yaw.toFixed(2), back.pitch.toFixed(2)], [home.yaw.toFixed(2), home.pitch.toFixed(2)]);
    await page.drawn();
    await page.drag(from, { x: from.x - 120, y: from.y });
    ok(Math.abs((await turn()).yaw - back.yaw) > 0.15, `${view}: a drag turns it again`);
  }
  // a view that turns by itself holds still while flat
  await ev(`window.__rig = view => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:500px;height:400px"; document.body.appendChild(el);
    window.__m = VaultGraphViews.mountViews(el, { view, data: window.__DATA, motion: true, onOpen() {}, onAction() {} }); window.__el = el; return window.__m.view; }`);
  for (const view of ["atom", "station"]) {
    await ev(`window.__rig(${JSON.stringify(view)}); window.__m.tilt(false)`);
    // the move takes about half a second, longer on a slow machine: wait until two looks agree. A view that kept turning never would
    let a = NaN; for (let k = 0; k < 20; k++) { await sleep(500); const y = await ev("window.__m.turn().yaw"); if (y === a) break; a = y; }
    await sleep(600);
    same(`${view}: flat, it doesn't turn by itself`, await ev("window.__m.turn().yaw"), a);
    await ev("window.__m.tilt(true)"); await sleep(1200);
    ok(await ev("window.__m.turn().yaw") !== a, `${view}: back in 3D it turns by itself again`);
    await ev("window.__m.dispose(); window.__el.remove()");
  }
} catch (e) { ok(false, "threw: " + (e && e.stack || e)); }
await page.close(); done();
