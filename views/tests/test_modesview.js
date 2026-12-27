// Normal modes in the real dev page (headless Chrome): the sheet is drawn and rings (it moves between two moments and holds still
// when held), the arrows step through the modes, a real click on a note opens it, the host's selection is marked, the today strip
// shows the cleanest cut, a drag turns the view, and with too few joined notes it says what it needs. The maths is test_modes.js.
//   node tests/test_modesview.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";

const NAME = "modesview", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
const wait = ms => new Promise(r => setTimeout(r, ms));
try {
  same("Normal modes mounts with the sample graph", await page.mount("modes", undefined, undefined, { motion: true }), null);
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "modes").actions]`), ["modes", ["graph"]]);
  const ids = await ev(`${A}.ids()`), nModes = await ev(`${A}.modes().length`);
  ok(ids.length >= 10 && nModes === ids.length - 1, `the notes are masses and there is a mode for each way they can move (${ids.length} notes, ${nModes} modes)`);
  same("it starts on mode 1", await ev(`${A}.mode()`), 0);
  ok(/^Split 1 of \d+ · \d+ notes against \d+$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  // only the notes the count calls up or down are coloured: the still ones are all one grey
  let still = null;
  for (let k = 0; k < await ev(`${A}.modes().length`) && !still; k++) {
    await ev(`${A}.setMode(${k})`);
    still = await ev(`(() => { const h = ${A}.split(), t = ${A}.tones(); return h.rest.length ? { rest: h.rest.map(i => t[i]), moving: h.up.concat(h.down).map(i => t[i]) } : null; })()`);
  }
  ok(!!still, "some mode has notes on its nodal line");
  if (still) { same("notes on the nodal line share one colour", new Set(still.rest).size, 1); ok(!still.moving.includes(still.rest[0]), "and no note counted up or down has it"); }
  await ev(`${A}.setMode(0)`);

  // sand marks the still line: held, it has settled where the plate does not move, and it stays put
  await ev(`${A}.hold(0.25)`); await page.drawn();
  const lying = () => ev(`(() => { const s = ${A}.sand(); let n = 0; for (let i = 0; i < s.length; i += 3) if (${A}.shake(s[i], s[i + 2]) < 2 * ${A}.rest) n++; return [n / (s.length / 3), s.length / 3]; })()`);
  for (const k of [0, 2]) {
    await ev(`${A}.setMode(${k}); ${A}.hold(0.25)`); await page.drawn();
    const [share, count] = await lying();
    ok(count > 20000 && share > 0.85, `split ${k + 1}: ${Math.round(share * 100)}% of ${count} grains lie where the plate is still`);
  }
  await ev(`${A}.setMode(0); ${A}.hold(0.25)`); await page.drawn();
  const grains = await ev(`${A}.sand().slice(0, 3000)`); await wait(300); await page.drawn();
  same("held, the sand does not move", await ev(`${A}.sand().slice(0, 3000)`), grains);
  // seen on screen it lies on the plate: the middle grain's place is pale, not the dark plate painted over it
  const pale = await ev(`(async () => { const s = ${A}.sand(), img = new Image(); img.src = ${V}.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const r = document.querySelector("#host canvas").getBoundingClientRect(), out = [];
    for (let i = 0; i < s.length && out.length < 400; i += 3 * 41) { if (${A}.shake(s[i], s[i + 2]) >= ${A}.rest) continue; const p = ${V}.pageAt([s[i], s[i + 1], s[i + 2]]), q = x.getImageData(Math.round((p.x - r.left) / r.width * img.width), Math.round((p.y - r.top) / r.height * img.height), 1, 1).data; out.push(Math.min(q[0], q[1])); }
    return out.sort((a, b) => a - b)[Math.floor(out.length / 2)]; })()`);
  ok(pale > 120, `the sand shows pale on the plate (${pale} of 255 at the middle grain)`);
  same("the legend says what the sand is", /sand = collects on the border/.test(await ev("document.body.textContent")), true);

  const full = await ev(`${A}.plate()`);
  ok(Math.max(...full.map(Math.abs)) > 0.4 && Math.max(...full) > 0 && Math.min(...full) < 0, `held at the top of a swing the plate is lifted and pressed (${Math.min(...full).toFixed(1)} to ${Math.max(...full).toFixed(1)})`);
  const pic = await page.pixels();
  ok(pic.lit > 3000 && pic.colours > 6, `the plate is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  await page.shot("modes");
  await ev(`${A}.hold(0)`); await page.drawn();
  ok(Math.max(...(await ev(`${A}.plate()`)).map(Math.abs)) < 1e-6, "at the still moment of the swing the plate is flat");
  await ev(`${A}.hold(0.25)`);
  // links wait until asked: none drawn, then a picked note's own, then all of them
  same("to start, no links are drawn", await ev(`${A}.links()`), 0);
  ok(await page.press("Show the links that shape the plate"), "the Links button is there");
  same("it shows every link", await ev(`${A}.links()`), await ev(`${A}.bars()`));
  ok(await page.press("Hide the links"), "and hides them");
  same("none again", await ev(`${A}.links()`), 0);
  await ev(`${V}.update({ selected: ${JSON.stringify(ids[0])} })`); await page.drawn();
  const own = await ev(`${A}.links()`);
  ok(own > 0 && own < await ev(`${A}.bars()`), `a picked note shows its own links (${own})`);
  await ev(`${V}.update({ selected: null })`);
  const a = await ev(`${A}.heights()`); await wait(300); await page.drawn();
  same("held, it does not move", await ev(`${A}.heights()`), a);
  ok(await page.press("Let it move again"), "the Play button is there to press");
  const b = await ev(`${A}.heights()`); await wait(500); await page.drawn();
  ok(JSON.stringify(await ev(`${A}.heights()`)) !== JSON.stringify(b) && await ev(`${A}.moving()`), "pressing Play sets it moving");
  ok(await page.press("Hold the picture still") && !(await ev(`${A}.moving()`)), "and Pause stills it");

  // ringing: a note moving under a finger is hard to hit, so the plate holds while the pointer is down
  ok(await page.press("Let it move again") && await ev(`${A}.moving()`), "ringing again");
  const spot = (await page.grid(20)).find(p => !p.key), press = type => page.send("Input.dispatchMouseEvent", { type, x: spot.x, y: spot.y, button: "left", clickCount: 1 });
  await press("mousePressed");
  same("a mouse going down holds it still", await ev(`${A}.moving()`), false);
  const h1 = await ev(`${A}.heights()`); await wait(400); await page.drawn();
  same("and the sheet really stops under it", await ev(`${A}.heights()`), h1);
  await press("mouseReleased"); await wait(300);
  same("and it stays held just after the pointer lifts", await ev(`${A}.moving()`), false);
  await wait(1500);
  same("then it rings again", await ev(`${A}.moving()`), true);
  ok(await page.press("Hold the picture still") && !(await ev(`${A}.moving()`)), "Pause stills it again");

  // picking a note strikes the plate there: a ripple that says it is one, and dies into the mode
  await page.press("Let it move again");
  await ev(`${V}.update({ selected: ${JSON.stringify(ids[1])} })`); await page.drawn();
  ok(await ev(`${A}.struck() != null`), "picking a note strikes the plate");
  ok((await text(".vgv-controls")).includes("the ripple is an opening effect"), "and the ripple is labelled as an opening effect");
  // 2.6 seconds of the view's own time: a computer that draws few frames a second lives through them more slowly (play.js)
  const from = await ev(`${V}.play.time`), lived = async () => (await ev(`${V}.play.time`)) - from;
  for (let i = 0; i < 300 && (await lived()) < 2.6; i++) await wait(100);
  ok((await lived()) >= 2.6, "the view's time runs on"); await page.drawn();
  same("the ripple dies away", await ev(`${A}.struck()`), null);
  ok(!(await text(".vgv-controls")).includes("opening effect"), "and its label goes with it");
  await ev(`${V}.update({ selected: null })`); await page.press("Hold the picture still");

  // the sand is alive: ringing, grains move and new ones find the line
  ok(await page.press("Let it move again"), "ringing");
  const was = await ev(`${A}.sand()`); await wait(1200); const now = await ev(`${A}.sand()`);
  const moved = was.reduce((n, v, i) => n + (i % 3 === 0 && v !== now[i] ? 1 : 0), 0);
  ok(moved > 100, `ringing, sand moves (${moved} grains)`);
  ok(await page.press("Hold the picture still"), "held again");
  ok(await page.press("Next split (less clean)"), "the next-mode button is there to press");
  same("it steps to mode 2", await ev(`${A}.mode()`), 1);
  ok(/^Split 2 of/.test(await text(".vgv-stat")), `and the stat line follows: ${await text(".vgv-stat")}`);
  const flat = await ev(`(() => { const m = ${A}.modes(); return [m[0].freq < m[1].freq, Math.abs(m[1].vector.reduce((s, x) => s + x, 0)) < 1e-6 * m[1].vector.length]; })()`);
  same("mode 2 is faster than mode 1, and moves as much up as down", flat, [true, true]);
  ok(await page.press("Previous split (cleaner)"), "the previous-mode button is there");
  same("it steps back to mode 1", await ev(`${A}.mode()`), 0);

  await ev(`${A}.hold(0.25)`); await page.drawn();
  const note = await page.find("note");
  ok(!!note, "a note is on screen to click");
  if (note) {
    await ev("window.__opened = null");
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and selects it", await ev(`${A}.selected()`), note.id);
    ok(/ · (in one group|in the other group|on the line between the groups) \([\d.]+\) in split 1$/.test(await text(".vgv-stat")), `the stat line gives its swing: ${await text(".vgv-stat")}`);
    await page.shot("modes-selected");
  }
  await ev(`${V}.update({ selected: null })`);
  same("the host can clear the selection", await ev(`${A}.selected()`), null);
  await ev(`${V}.update({ selected: ${JSON.stringify(ids[3])} })`);
  same("and set it", await ev(`${A}.selected()`), ids[3]);

  const today = await ev(`(() => { const t = ${V}.today(); return t && { text: t.text, label: t.label }; })()`);
  ok(today && /^The vault's cleanest cut is \d+ notes against \d+$/.test(today.text) && today.label === "Show it", `the today strip: ${JSON.stringify(today)}`);
  await ev(`${A}.setMode(3); ${V}.today().run()`);
  same("its button shows mode 1", await ev(`${A}.mode()`), 0);

  await ev("window.__opened = null");
  const empty = (await page.grid(20)).find(p => !p.key), before = await ev(`${V}.turn()`);
  ok(!!empty, "there is empty space to drag");
  await page.drag(empty, { x: empty.x + 180, y: empty.y + 40 });
  ok(Math.abs((await ev(`${V}.turn()`)).yaw - before.yaw) > 0.5, "a drag turned the view");
  same("and opened nothing", await ev("window.__opened"), null);

  const all = await ev("window.__DATA");
  same("two notes mount", await page.mount("modes", undefined, { ...all, nodes: all.nodes.slice(0, 2), links: [] }), null);
  ok((await text(".vgv-controls")).includes("Natural splits needs a set of notes joined by written links."), `it says what it needs: ${await text(".vgv-controls")}`);
  ok(await page.press("Open the graph"), "its button is there to press");
  same("and asks the host for the graph", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
