// Slime mould in the real dev page (headless Chrome): the tubes are drawn, they grow when played (the widths move) and hold when
// held, the buttons jump to the start and the end, a real click on a note opens it, the host's selection is marked, the today strip
// says how many links carry on, a drag turns the view, and with too few joined notes it says what it needs. The maths is test_physarum.js.
//   node tests/test_slimeview.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";

const NAME = "slimeview", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
const wait = ms => new Promise(r => setTimeout(r, ms));
try {
  same("Slime mould mounts with the sample graph", await page.mount("slime", undefined, undefined, { motion: true }), null);
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "slime").actions]`), ["slime", ["graph", "add-link", "decline-link"]]);
  const ids = await ev(`${A}.ids()`), hubs = await ev(`${A}.hubs()`), links = await ev(`${A}.links()`);
  ok(ids.length >= 10 && hubs.length >= 2 && links >= ids.length - 1, `notes, hubs and links (${ids.length} notes, ${hubs.length} hubs, ${links} links)`);
  ok(hubs.length === 4 && hubs.every(h => / MOC\.md$/.test(h)), `the hubs are the sample vault's hub notes in the joined set (${hubs.map(h => h.split("/").pop())})`);
  same("one slow frame does not use up the growth", await ev(`(async () => { const was = ${A}.step(), until = performance.now() + 1500; while (performance.now() < until); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return ${A}.step() - was < 5; })()`), true);
  same("it starts growing", [await ev(`${A}.step()`) < await ev(`${A}.steps()`), await ev(`${A}.playing()`)], [true, true]);

  { const flash = []; for (let i = 0; i < 3; i++) { const p = await page.pixels(); flash.push(p.burnt / (p.w * p.h)); await wait(60); }
    ok(Math.max(...flash) < 0.003, `no white flash as it opens (at most ${(Math.max(...flash) * 100).toFixed(2)}% pure white)`); }
  await ev(`${A}.hold()`); await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 1500 && pic.colours > 4, `the tubes are drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  { const [low, hint] = await ev(`(() => { const c = document.querySelector("canvas").getBoundingClientRect(), line = [...document.querySelectorAll("div")].find(d => !d.children.length && /^(Lines thicken|The links your)/.test(d.textContent)); return [Math.max(...${A}.rim().map(p => window.__views.pageAt(p).y)) - c.top, line.getBoundingClientRect().top - c.top]; })()`);
    ok(low <= hint, `the whole dish stands above the hint (dish ends at ${Math.round(low)}, hint starts at ${Math.round(hint)})`); }
  await ev(`${A}.setStep(0)`); await page.drawn();
  const start = await ev(`${A}.widths()`);
  ok(start.every(w => Math.abs(w - 1) < 1e-6), "at the start every tube has the same width");
  ok(/^\d+ of \d+ links used · step 0 of \d+$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  // the mould grows out from the main notes: at the start no vein has left them, later they have
  ok((await ev(`${A}.extents()`)).every(u => u === 0), "at the start the mould is only on its main notes");
  same("and carries no grains", (await ev(`${A}.grains()`)).reduce((s, x) => s + x, 0), 0);
  const feelers = () => ev(`${A}.feelers()`);
  ok(await feelers() >= hubs.length * 3, `while it searches the mould puts out feelers (${await feelers()})`);
  await page.shot("slime-start");
  // a vein is as thick as the solver says at every step, not only at the end
  for (const step of [0, 3, 9, await ev(`${A}.steps()`)]) {
    await ev(`${A}.setStep(${step})`); await page.drawn();
    const w = await ev(`${A}.widths()`), g = await ev(`${A}.girths()`), top = Math.max(...await ev(`${A}.final()`)), off = w.map((x, i) => Math.abs(g[i] - Math.max(0.045, 0.375 * Math.cbrt(Math.min(1, x / top)))));
    ok(Math.max(...off) < 1e-3, `step ${step}: every vein is as thick as its flow says (furthest off ${Math.max(...off).toFixed(4)})`);
  }

  await ev(`${A}.setStep(${A}.steps())`); await page.drawn();
  const end = await ev(`${A}.widths()`), fin = await ev(`${A}.final()`);
  same("at the end the widths are the finished ones", end.map(x => +x.toFixed(5)), fin.map(x => +x.toFixed(5)));
  { const wide = await ev(`${A}.fans()`);
    ok(wide.length === hubs.length && wide.every(r => r >= 1.6 && r <= 3.001) && Math.max(...wide) > 2.9 && Math.min(...wide) < 2.9, `the mould spreads round every main note, wider where more flows (${wide.map(r => r.toFixed(2)).join(", ")})`); }
  const peak = Math.max(...end), carried = end.filter(w => w / peak >= 0.1).length;
  ok(carried >= 1 && carried < end.length, `some links carry on and some fade (${carried} of ${end.length})`);
  same("and the stat line counts them", await ev(`${A}.carrying()`), carried);
  { const g = await ev(`${A}.grains()`), u = await ev(`${A}.extents()`), total = g.reduce((s, x) => s + x, 0), busiest = end.indexOf(peak);
    ok(u.every(x => x === 1), "at the end every vein has grown the whole way");
    ok(total >= 5000 && g.every((x, i) => Math.abs(x - total * end[i] / end.reduce((s, w) => s + w, 0)) <= 1), `thousands of grains, each vein holding its share of the flow (${total}, ${g[busiest]} on the busiest)`);
    await ev(`${A}.hold(false)`); await wait(100);
    const at = await ev(`${A}.grainAt(0)`); await wait(300);
    ok(JSON.stringify(at) !== JSON.stringify(await ev(`${A}.grainAt(0)`)), "the grains stream along the veins");
    await ev(`${A}.hold()`); }
  same("the feelers are gone once it has settled, so none is taken for a link", await feelers(), 0);
  { const p = await page.pixels(); ok(p.burnt / (p.w * p.h) < 0.003, `the finished mould has no burnt-out white (${(p.burnt / (p.w * p.h) * 100).toFixed(2)}%)`); }
  await page.shot("slime-end");
  await ev("window.__opened = null");
  const vein = await page.find("link");
  ok(!!vein, "a link is on screen to click");
  if (vein) {
    await page.click(vein); await page.drawn();
    same("a click on a link picks it and opens no note", [await ev(`${A}.link()`), await ev("window.__opened")], [+vein.id, null]);
    ok(/^.+ to .+ · (carries \d+% as much as the busiest link|fading: .+)$/.test(await text(".vgv-stat")), `the stat line says what it carries: ${await text(".vgv-stat")}`);
    await ev(`${V}.update({ selected: ${JSON.stringify(ids[0])} })`); same("picking a note lets the link go", await ev(`${A}.link()`), null); await ev(`${V}.update({ selected: null })`);
  }

  ok(await page.press("Grow it again from tubes of equal width"), "Start over is there to press");
  same("which sets it growing from the start", [await ev(`${A}.step()`) < await ev(`${A}.steps()`) / 2, await ev(`${A}.playing()`)], [true, true]);
  for (let i = 0; i < 60 && !(await ev(`${A}.step()`) > 1); i++) await wait(250);
  ok(await ev(`${A}.step()`) > 1, `and the mould grows (step ${await ev(`${A}.step()`)})`);
  ok(await page.press("Hold the picture still") && !(await ev(`${A}.playing()`)), "Pause stops it");
  const held = await ev(`${A}.widths()`); await wait(300); await page.drawn();
  same("paused, it does not change", await ev(`${A}.widths()`), held);
  await ev(`${A}.setStep(2)`); await page.drawn();   // a slow computer can have grown to the end already, where End is off
  ok(await page.press("Jump to the finished picture"), "End is there to press");
  same("it jumps to the last step", await ev(`${A}.step()`), await ev(`${A}.steps()`));
  ok(await page.press("Grow it again from tubes of equal width"), "Start over works from the end too");
  same("and lets a paused view go on", await ev(`${A}.playing()`), true);
  await ev(`${A}.hold()`);

  await ev(`${A}.setStep(${A}.steps())`); await page.drawn();
  const note = await page.find("note");
  ok(!!note, "a note is on screen to click");
  if (note) {
    await ev("window.__opened = null");
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and selects it", await ev(`${A}.selected()`), note.id);
    ok(/ · (hub · )?\d+ of \d+ links? used$/.test(await text(".vgv-stat")), `the stat line gives its links: ${await text(".vgv-stat")}`);
  }
  await ev(`${V}.update({ selected: null })`);
  same("the host can clear the selection", await ev(`${A}.selected()`), null);
  await ev(`${V}.update({ selected: ${JSON.stringify(ids[3])} })`);
  same("and set it", await ev(`${A}.selected()`), ids[3]);

  const today = await ev(`(() => { const t = ${V}.today(); return t && { text: t.text, label: t.label }; })()`);
  ok(today && /^(1 link is|\d+ links are) a short way between your \d+ main notes$/.test(today.text) && today.label === "Show it", `the today strip: ${JSON.stringify(today)}`);
  await ev(`${A}.setStep(0); ${V}.today().run()`);
  same("its button shows the finished backbone", await ev(`${A}.step()`), await ev(`${A}.steps()`));

  // Simulate: rows of links that beat random links; Add and Decline call the host and the row moves on; nothing is written by the view
  ok(await page.press("Find links that would shorten the routes between your main notes, and test each against random links"), "Simulate is there to press");
  await page.drawn();
  const rows = async () => ev(`[...document.querySelectorAll(".vgv-insights > div")].map(r => ({ text: r.firstChild.textContent, buttons: [...r.querySelectorAll("button")].map(b => b.textContent) })).filter(r => r.buttons[0] === "Add link" || /^No (link|more)/.test(r.text))`);
  const found = await rows();
  ok(found.length >= 1, `Simulate lists a result (${found.length} rows)`);
  same("each row's link is laid over the mould", (await ev(`${A}.offers()`)).length, found.filter(r => r.buttons[0] === "Add link").length);
  await ev(`window.__opened = null; [...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === "Show").click()`); await wait(1200); await page.drawn();
  same("Show points at the link in the dish and opens no note", [await ev(`${A}.shown()`), await ev("window.__opened")], [0, null]);
  await page.shot("slime-shown");
  ok(!(await ev(`(() => { const c = document.querySelector(".vgv-insights"); return c && c.offsetParent !== null && c.offsetHeight > 0; })()`)), "the card is out of the way of the link");
  ok(await ev(`[...document.querySelectorAll("button")].some(b => /^Add a link between /.test(b.title) && b.textContent === "Add this link")`), "and the link itself offers to be added");
  // trying a link regrows the mould with it, so what would change is seen before anything is added
  const differs = (a, b) => a.filter((w, i) => Math.abs(w - b[i]) > 0.001).length;
  { const tried = await ev(`${A}.widths()`), said = await text(".vgv-stat"), pct = /get (\d+)% shorter/.exec(found[0].text);
    ok(differs(tried, fin) > 0, `with the link tried the mould has grown differently (${differs(tried, fin)} links changed)`);
    ok(/^With 1 new link: routes between your main notes get \d+% shorter · \d+ links used, \d+ now$/.test(said) && pct && said.includes(`get ${pct[1]}% shorter`), `the stat line compares it, with the row's own figure: ${said}`); }
  ok(await page.press("Put the mould back as your links are now"), "Back to now is there to press");
  same("and the mould is as it was", [differs(await ev(`${A}.widths()`), fin), await ev(`${A}.shown()`)], [0, null]);
  // with motion on, the change is played: part way there, then there
  { await page.press("Find links that would shorten the routes between your main notes, and test each against random links"); await ev(`${A}.hold(false)`);
    await ev(`[...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === "Show").click()`); await wait(500);
    const mid = await ev(`${A}.widths()`); await wait(3000); const done = await ev(`${A}.widths()`);
    ok(differs(mid, fin) > 0 && differs(mid, done) > 0, `the mould grows into the change over time (${differs(mid, fin)} links under way, ${differs(mid, done)} not there yet)`);
    await ev(`${A}.hold()`); await page.press("Put the mould back as your links are now"); }
  // with motion on, Simulate itself plays the suggestions: the links grow in one at a time, then the list opens
  { const SIM = "Find links that would shorten the routes between your main notes, and test each against random links";
    const open = () => ev(`(() => { const c = document.querySelector(".vgv-insights"); return !!c && c.offsetHeight > 0; })()`);
    await page.mount("slime", undefined, undefined, { motion: true }); await ev(`${A}.setStep(${A}.steps())`);
    await page.press(SIM); await wait(300);
    const n = (await ev(`${A}.offers()`)).length, early = await ev(`${A}.touring()`), said = await text(".vgv-stat"), w1 = await ev(`${A}.widths()`);
    ok(n >= 2 && early === 1 && new RegExp(`^Trying link 1 of ${n}: .+ to .+`).test(said), `Simulate starts with the best link alone: ${said}`);
    ok(!(await open()), "the list waits while the links grow in");
    await page.shot("slime-tour");
    for (let i = 0; i < 100 && (await ev(`${A}.touring()`)) === 1; i++) await wait(200);
    const later = await ev(`${A}.touring()`), w2 = await ev(`${A}.widths()`);
    ok(later >= 2 && differs(w1, w2) > 0, `then the next one joins and the mould reshapes (link ${later}, ${differs(w1, w2)} links changed)`);
    for (let i = 0; i < 100 && (await ev(`${A}.touring()`)) != null; i++) await wait(200);
    same("when all are in, the list opens and they stay shown", [await ev(`${A}.touring()`), await ev(`${A}.shown()`), await open()], [null, "all", true]);
    ok(/^With \d+ new links: /.test(await text(".vgv-stat")), "and the stat line says what they change together");
    // anything you do stops it
    await page.press(SIM); await wait(300);
    await page.press("Put the mould back as your links are now"); await wait(1600);
    same("Back to now stops it part way", [await ev(`${A}.touring()`), await ev(`${A}.shown()`), differs(await ev(`${A}.widths()`), fin)], [null, null, 0]);
    await page.mount("slime"); await ev(`${A}.setStep(${A}.steps()); ${A}.hold()`); }
  await page.press("Find links that would shorten the routes between your main notes, and test each against random links");
  { const all = (await ev(`[...document.querySelectorAll(".vgv-insights > div")].map(r => ({ text: r.firstChild.textContent }))`)).find(r => /^All \d+ links together: /.test(r.text));
    ok(!!all, "the links can be tried all together");
    await ev(`[...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === "Try all").click()`); await page.drawn();
    const said = await text(".vgv-stat"), pct = t => +(/get (\d+)% shorter/.exec(t) || [0, 0])[1];
    ok(await ev(`${A}.shown()`) === "all" && /^With \d+ new links: /.test(said) && pct(said) >= Math.max(...found.map(r => pct(r.text))), `all together is at least as good as the best one: ${said}`);
    await page.press("Put the mould back as your links are now"); }
  await page.press("Find links that would shorten the routes between your main notes, and test each against random links");
  const first = found[0];
  ok(first.buttons[0] === "Add link" && found.length >= 2, `the sample vault has links worth adding, so Add and Decline are really pressed (${found.length} rows)`);
  ok(first.buttons[0] === "Add link" ? /^Link .+ to .+: routes between your main notes get [0-9]+% shorter[.] A random link would do this about 1 in [0-9]+ times[.]$/.test(first.text) && first.buttons.join() === "Add link,Decline,Show"
     : /^No link does better/.test(first.text), `the row says what it does and offers Add, Decline and Show: ${first.text}`);
  if (first.buttons[0] === "Add link") {
    await ev("window.__actions.length = 0; window.__actionDetail = null");
    await ev(`[...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === "Decline").click()`);
    same("Decline tells the host which link", await ev("[window.__actions.slice(), Object.keys(window.__actionDetail || {})]"), [["decline-link"], ["from", "to"]]);
    const left = await rows();
    ok(!left.some(r => r.text === first.text) && left[0].text === found[1].text && left.length >= found.length - 1, `the declined row is gone and the next best is first (${left.length} rows)`);
    // the host keeps what was declined and hands it back (inputs.declined): after a reload the row stays gone
    const dec = await ev("window.__actionDetail");
    same("the host is told which link", Object.keys(dec).sort(), ["from", "to"]);
    await page.mount("slime", { declined: [dec] });
    await page.press("Find links that would shorten the routes between your main notes, and test each against random links");
    const again = await rows();
    ok(again.length === left.length && again.every((r, i) => r.text === left[i].text), `a declined link stays gone when the view is mounted again (${again.length} rows)`);
    await ev(`window.__views.update({ declined: [] })`);
    same("and comes back when the host forgets it", (await rows()).map(r => r.text), found.map(r => r.text));
    await page.mount("slime");
    await page.press("Find links that would shorten the routes between your main notes, and test each against random links");
    const left2 = await rows();
    if (left2.length && left2[0].buttons[0] === "Add link") {
      await ev("window.__actions.length = 0");
      await ev(`[...document.querySelectorAll(".vgv-insights button")].find(b => b.textContent === "Add link").click()`);
      same("Add link tells the host", await ev("[window.__actions.slice(), Object.keys(window.__actionDetail || {})]"), [["add-link"], ["from", "to"]]);
    }
  }
  await page.shot("slime-simulate");

  await ev("window.__opened = null");
  const empty = (await page.grid(20)).find(p => !p.key), before = await ev(`${V}.turn()`);
  ok(!!empty, "there is empty space to drag");
  await page.drag(empty, { x: empty.x + 180, y: empty.y + 40 });
  ok(Math.abs((await ev(`${V}.turn()`)).yaw - before.yaw) > 0.5, "a drag turned the view");
  same("and opened nothing", await ev("window.__opened"), null);

  const all = await ev("window.__DATA");
  same("two notes mount", await page.mount("slime", undefined, { ...all, nodes: all.nodes.slice(0, 2), links: [] }), null);
  ok((await text(".vgv-controls")).includes("Slime mould needs a set of notes joined by written links."), `it says what it needs: ${await text(".vgv-controls")}`);
  ok(await page.press("Open the graph"), "its button is there to press");
  same("and asks the host for the graph", await ev("window.__actions"), ["graph"]);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
