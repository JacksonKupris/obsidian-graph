// The same controls in every view that moves: Pause and Speed stand in its button row, on a wide pane and a phone's; Pause stops its
// time and its picture (a tilt still finishes), Speed changes how fast its time runs, and a view that was asked to hold still, or that
// has nothing to move, offers neither.
//   node tests/test_controls.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
const NAME = "controls", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, M = "window.__m", sleep = ms => new Promise(r => setTimeout(r, ms));
const INPUTS = "{ fold: window.__FOLD, web: window.__WEB, subway: window.__SUBWAY, weather: window.__WEATHER, brain: window.__BRAIN }";
const rig = (view, motion, w = 900) => ev(`(() => { if (${M}) { ${M}.dispose(); window.__el.remove(); } const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;height:640px;z-index:9;width:${w}px"; document.body.appendChild(el);
  ${M} = VaultGraphViews.mountViews(el, { view: ${JSON.stringify(view)}, data: window.__DATA, inputs: ${INPUTS}, motion: ${motion}, onOpen() {}, onAction() {} }); window.__el = el; return !!${M}.play; })()`);
const labels = () => ev(`[...window.__el.querySelectorAll(".vgv-controls button")].filter(b => b.offsetParent).map(b => b.textContent.trim())`);
const press = title => ev(`(() => { const b = [...window.__el.querySelectorAll(".vgv-controls button")].find(x => x.title === ${JSON.stringify(title)}); if (b) b.click(); return !!b; })()`);
const HOLD = "Hold the picture still", GO = "Let it move again", FAST = "Change how fast it moves";
const pic = () => ev(`${M}.snapshot()`), time = () => ev(`${M}.play.time`);
try {
  await ev("window.__views.dispose(); window.__views = null; 1");
  const all = await ev("VaultGraphViews.VIEWS.map(v => v.id)"), moving = [];
  for (const view of all) {
    if (!(await rig(view, true))) continue;   // a flat page of its own, with no scene clock
    const on = await labels();
    if (!on.includes("Pause")) continue;
    moving.push(view);
    ok(on.includes("Speed 1×"), `${view}: Speed stands with Pause (${on.join(" | ")})`);
    ok(await press(HOLD), `${view}: Pause is there to press`); await sleep(700);
    const t0 = await time(), a = await pic(); await sleep(500);
    same(`${view}: paused, its time stands still`, (await time()) === t0, true);
    ok(a === await pic(), `${view}: and so does its picture`);
    ok((await labels()).includes("Play"), `${view}: the button now says Play`);
    ok(await press(GO), `${view}: and lets it go on`); await sleep(400);
    ok((await time()) > t0, `${view}: its time runs again`);
    await rig(view, true, 360);
    const row = await ev(`(() => { const W = window.__el.getBoundingClientRect(); return [...window.__el.querySelectorAll(".vgv-controls button")].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), in: r.left >= W.left - 0.5 && r.right <= W.right + 0.5 && r.bottom <= W.bottom + 0.5, h: r.height }; }); })()`);
    ok(row.some(b => b.t === "Pause") && row.some(b => b.t === "1×") && row.every(b => b.in && b.h >= 40), `${view}: on a phone they fit, 40 px tall (${row.map(b => b.t).join(" | ")})`);
    if (page.shot && ["cosmos", "slime"].includes(view)) await page.shot("controls-phone-" + view);
    await rig(view, false);
    const off = await labels();
    ok(!off.includes("Pause") && !off.some(l => /^Speed/.test(l)), `${view}: held still by the host, it offers neither (${off.join(" | ")})`);
  }
  const must = ["atom", "blackhole", "cas9", "city", "clock", "cones", "cosmos", "foodweb", "genome", "loadpaths", "modes", "neural", "reactor", "slime", "station", "subway", "weather"];
  same("every view that moves has them", must.filter(v => !moving.includes(v)), []);

  // speed: the same stretch of real time is four times as long in the view, and the button goes round
  await rig("atom", true); await sleep(300);
  const run = async () => { const a = await ev(`[${M}.play.time, performance.now()]`); await sleep(1000); const b = await ev(`[${M}.play.time, performance.now()]`); return (b[0] - a[0]) / ((b[1] - a[1]) / 1000); };
  const one = await run(); await press(FAST); await press(FAST);
  ok((await labels()).includes("Speed 4×"), "two presses make it 4×");
  const four = await run();
  ok(four > one * 2.5, `and its time runs that much faster (${one.toFixed(2)} then ${four.toFixed(2)})`);
  await press(FAST); ok((await labels()).includes("Speed 0.25×"), "then round to the slowest");
  // a host that mounts it again hands the choice back
  await press(HOLD); const kept = await ev(`${M}.play.state()`);
  same("the choice can be kept", kept, { paused: true, speed: 0.25 });
  await rig("atom", true); await ev(`${M}.play.set(${JSON.stringify(kept)})`);
  ok((await labels()).includes("Play") && (await labels()).includes("Speed 0.25×"), "and given back to a new picture");
  // paused, a tilt still glides to its end
  await rig("clock", true); await sleep(400); await press(HOLD); await sleep(200);
  const from = (await ev(`${M}.turn()`)).pitch; await ev(`${M}.tilt(!${M}.tilt())`); await sleep(1800);
  const to = (await ev(`${M}.turn()`)).pitch; await sleep(300);
  ok(Math.abs(to - from) > 0.2 && to === (await ev(`${M}.turn()`)).pitch, `paused, a tilt still finishes (${from.toFixed(2)} to ${to.toFixed(2)})`);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
