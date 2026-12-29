// Atom: the layout on a hand-built vault (a known answer), then the real dev page in headless Chrome: the model is drawn, a real
// click on an electron opens the note and makes it the nucleus, Back returns, the host's selection recentres, and with no links
// it says what it needs.
//   node tests/test_atom.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { atomLayout, cloudOf, packed, SHELLS, RADII, NUCLEONS } from "../src/scenes/atom.js";

const NAME = "atom", { ok, same, done } = checks(NAME);

// a and b link to c; c links to d; d to e; e to f. x and y link only to each other. z is isolated, p is a person.
const N = (id, extra) => ({ id, name: id, cluster: 0, folder: "", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 0, words: 100, age: 1, tasks: 0, isolated: false, ...extra });
const link = (source, target, kind = "link") => ({ source, target, w: 1, kind });
const nodes = [N("a"), N("b"), N("c", { inlinks: 2 }), N("d", { inlinks: 1 }), N("e", { inlinks: 1 }), N("f", { inlinks: 1 }), N("x"), N("y", { inlinks: 1 }), N("z", { isolated: true }), N("p", { person: true })];
const data = { nodes, links: [link("a", "c"), link("b", "c"), link("c", "d"), link("d", "e"), link("e", "f"), link("x", "y"), link("p", "c", "person"), link("z", "c", "similar")], clusters: [{ id: 0, name: "Zero", label: "Zero", size: 9 }], wanted: [], quality: { stale_days: 180 } };

const L = atomLayout(data, "c");
same("the wanted note is the nucleus", L.centre, "c");
same("a red ball for each note linking in, a blue one for each it links to", [L.protons, L.neutrons, L.nucleus.filter(b => b.proton).length, L.nucleus.filter(b => !b.proton).length], [2, 1, 2, 1]);
same("a shell holds the notes that many links away", L.shells.map(s => s.ids.slice().sort()), [["a", "b", "d"], ["e"], ["f"]]);
same("only written links count: not a person's, not a similar note's", [L.dist("p"), L.dist("z")], [null, null]);
same("notes no chain of links reaches are named", L.unreached.slice().sort(), ["x", "y"]);
same("the farthest note and how far", [L.far.id, L.far.d, L.within, L.linked], ["f", 3, 5, 8]);
ok(L.electrons.every(e => Math.abs(Math.hypot(...e.at) - RADII[e.shell]) < 1e-6), "an electron stands at its shell's distance");
{ const F = atomLayout(data, "c", true);
  ok(F.electrons.length === L.electrons.length && F.electrons.every(e => Math.abs(e.at[1]) < 1e-9 && Math.abs(Math.hypot(...e.at) - RADII[e.shell]) < 1e-9), "laid flat, every note lies on the floor at its shell's distance");
  ok(L.electrons.some(e => Math.abs(e.at[1]) > 1), "stood up, they don't"); }
same("with no note wanted, the most relied-on linked note is the nucleus", atomLayout(data).centre, "c");
same("a note with no links can't be the nucleus", atomLayout(data, "z").centre, "c");
same("nothing linked: no nucleus", atomLayout({ ...data, links: [] }).centre, null);
// a hub with 100 notes linking in: the shell is capped and says how many there are, the nucleus keeps the share
const many = Array.from({ length: 100 }, (_, i) => N("m" + i)), big = atomLayout({ ...data, nodes: [N("hub", { inlinks: 100 }), N("out"), ...many], links: [...many.map(m => link(m.id, "hub")), link("hub", "out")] }, "hub");
same("a full shell shows what an atom's holds and counts the rest", [big.shells[0].ids.length, big.shells[0].all], [SHELLS[0], 101]);
same("the nucleus draws at most its limit, with one ball kept for the smaller side", [big.nucleus.length, big.nucleus.filter(b => !b.proton).length], [NUCLEONS, 1]);

// every shell full: 8 one link away, 18 two links away, 32 three links away
{ const ids = (p, n) => Array.from({ length: n }, (_, i) => p + i), one = ids("u", 8), two = ids("v", 18), three = ids("w", 32);
  const full = { ...data, nodes: ["core", ...one, ...two, ...three].map(id => N(id)), links: [...one.map(id => link("core", id)), ...two.map((id, i) => link(one[i % 8], id)), ...three.map((id, i) => link(two[i % 18], id))] };
  for (const flat of [false, true]) {
    const F = atomLayout(full, "core", flat), e = F.electrons, how = flat ? "flat" : "stood up";
    same(how + ": every shell is full", F.shells.map(s => s.ids.length), SHELLS);
    let close = 0;
    for (let i = 0; i < e.length; i++) for (let j = i + 1; j < e.length; j++) if (Math.hypot(e[i].at[0] - e[j].at[0], e[i].at[1] - e[j].at[1], e[i].at[2] - e[j].at[2]) < e[i].r + e[j].r) close++;
    same(how + ": no two electrons overlap", close, 0);
    // and they are spread out, not merely apart: the closest two of one shell, as a share of its radius
    const nearest = F.shells.map((s, k) => { const of = e.filter(x => x.shell === k); let d = Infinity; for (let i = 0; i < of.length; i++) for (let j = i + 1; j < of.length; j++) d = Math.min(d, Math.hypot(...of[i].at.map((v, c) => v - of[j].at[c]))); return d / RADII[k]; });
    ok(flat || (nearest[1] > 0.4 && nearest[2] > 0.25), how + ": a shell's notes are spread round it, not bunched (" + nearest.map(v => v.toFixed(2)).join(", ") + ")");
  }
  // the clouds: every note has as many specks as any other, so a fuller shell is a thicker one
  const F = atomLayout(full, "core"), C = cloudOf(F, 300);
  same("a shell's cloud is as thick as it is full", [0, 1, 2].map(k => C.shell.filter(v => v === k).length), SHELLS.map(n => n * 300));
  // each shell's specks lie, on average, at its radius: between the closest orbital's and the farthest's
  for (const k of [0, 1, 2]) {
    let sum = 0, n = 0;
    C.shell.forEach((v, i) => { if (v === k) { sum += Math.hypot(C.at[i * 3], C.at[i * 3 + 1], C.at[i * 3 + 2]); n++; } });
    ok(Math.abs(sum / n / RADII[k] - 0.92) < 0.15, `shell ${k + 1}'s cloud lies at its radius (${(sum / n / RADII[k]).toFixed(2)} of it)`);
  }
  // a note stands in its own cloud: the specks near its direction are its orbital's lobes, many more than an even spread gives
  let inLobe = 0;
  F.electrons.forEach((e, i) => {
    if (e.l === 0) return;
    let near = 0;
    for (let p = i * 300; p < (i + 1) * 300; p++) { const v = [C.at[p * 3], C.at[p * 3 + 1], C.at[p * 3 + 2]], d = Math.hypot(...v); if ((v[0] * e.at[0] + v[1] * e.at[1] + v[2] * e.at[2]) / d / RADII[e.shell] > 0.87) near++; }
    inLobe += near / 300 / 0.065;   // 0.065: the share of a sphere within that angle
  });
  const shaped = F.electrons.filter(e => e.l > 0).length;
  ok(inLobe / shaped > 1.5, `a note stands where its cloud is thick (${(inLobe / shaped).toFixed(2)} times an even spread)`);
  same("the same atom gives the same cloud", Array.from(cloudOf(F, 300).at.slice(0, 30)), Array.from(C.at.slice(0, 30)));
  ok(cloudOf(F, 300, true).at.every((v, i) => i % 3 !== 1 || v === 0), "laid flat, every speck is on the floor");
}
// the balls of the nucleus touch their neighbours and don't sink into one another
for (const n of [2, 9, 40]) {
  const p = packed(n), near = p.map((a, i) => Math.min(...p.map((b, j) => (i === j ? Infinity : Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))));
  ok(Math.max(...near) <= 1.9, n + " balls: each touches another (furthest " + Math.max(...near).toFixed(2) + ", two radii 1.9)");
  ok(Math.min(...near) >= 1.5, n + " balls: none sinks into another (closest " + Math.min(...near).toFixed(2) + ")");
}

const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("the Atom mounts", await page.mount("atom"), null);
  await page.drawn();
  same("the view says which it is, and what it asks of the host", await ev(`[${V}.view, VaultGraphViews.VIEWS.find(v => v.id === "atom").actions]`), ["atom", ["graph"]]);
  const pic = await page.pixels();
  ok(pic.lit > 2000 && pic.colours > 3, `the atom is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/ · \d+ links? in · \d+ out · \d+, \d+, \d+ notes one, two and three links away · lit: .+, a [234][spdf] cloud$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  ok((await text(".vgv-legend")).includes("links to it"), "the legend explains the red balls");
  await page.shot("atom");
  // what each name covers: its own ball for a note's name, any ball for a shell's caption
  const covers = () => ev(`(() => {
    const L = ${A}.layout(), balls = L.electrons.map(e => { const p = ${V}.pageAt(e.at); return { id: e.id, x: p.x, y: p.y, px: e.r * p.px }; });
    const shown = [...document.querySelectorAll(".vgv-labels > *")].filter(n => n.style.display !== "none").map(n => ({ text: n.textContent, note: n.dataset.note, b: n.getBoundingClientRect() }));
    const gap = (b, e) => Math.hypot(Math.max(b.left - e.x, 0, e.x - b.right), Math.max(b.top - e.y, 0, e.y - b.bottom)) - e.px;
    const on = (b, e) => e.x > b.left && e.x < b.right && e.y > b.top && e.y < b.bottom;
    const names = shown.filter(s => s.note), captions = shown.filter(s => / links? away/.test(s.text));
    return { names: names.length, captions: captions.length, near: captions.filter(s => balls.some(e => gap(s.b, e) < 10)).map(s => s.text), filled: L.shells.filter(s => s.ids.length).length, others: names.filter(s => balls.some(e => on(s.b, e))).map(s => s.text), over: [...names.filter(s => balls.some(e => e.id === s.note && gap(s.b, e) < 0)), ...captions.filter(s => balls.some(e => gap(s.b, e) < 0))].map(s => s.text) };
  })()`);
  for (const tilted of [true, false]) {
    await ev(`${V}.tilt(${tilted})`); await page.drawn();
    const c = await covers(), how = tilted ? "stood up" : "flat";
    ok(c.names > 0 && c.filled > 1 && c.captions === c.filled, `${how}: names and a caption for each filled shell are shown (${c.names} names, ${c.captions} of ${c.filled} captions)`);
    same(`${how}: none of them covers its ball`, c.over, []);
    if (!tilted) { same("flat: no name covers another note's ball", c.others, []); same("flat: no caption stands so near a ball that it reads as its name", c.near, []); ok(c.names === 8, `flat: every note one link away is named (${c.names} of 8)`); }
    await page.shot("atom-" + (tilted ? "3d" : "2d"));
  }
  await ev(`${V}.tilt(true)`); await page.drawn();
  const first = await ev(`${A}.centre()`), shell = await ev(`${A}.layout().shells[0].ids`);
  ok(shell.length > 0, `the nucleus has a first shell (${shell.length})`);
  let note = null;
  for (const id of await ev(`${A}.layout().electrons.map(e => e.id)`)) { note = await page.find("note", id); if (note) break; }
  ok(!!note, "an electron is on screen to click");
  if (note) {
    await page.click(note);
    same("a click opens the note", await ev("window.__opened"), note.id);
    same("and makes it the nucleus", await ev(`${A}.centre()`), note.id);
    ok((await text(".vgv-stat")).startsWith(await ev(`window.__DATA.nodes.find(n => n.id === ${JSON.stringify(note.id)}).name`)), "the stat line is the new nucleus's");
    await page.shot("atom-picked");
    ok(await page.press("Back to the note before"), "Back is offered");
    same("and returns to the note before", await ev(`${A}.centre()`), first);
  }
  await ev(`${V}.update({ selected: ${JSON.stringify(shell[0])} })`);
  same("the host's selection becomes the nucleus", await ev(`${A}.centre()`), shell[0]);
  // recentring leaves no tooltip from the atom before
  { let at = null; for (const id of await ev(`${A}.layout().electrons.map(e => e.id).filter(id => id !== ${A}.cloud().lit)`)) { at = await page.find("note", id); if (at) break; }
    ok(!!at, "an electron is there to hover");
    if (at) {
      await page.hover(at);
      const shown = () => ev(`(() => { const t = document.querySelector(".vgv-tip"); return !!t && t.style.display !== "none"; })()`);
      same("hovering an electron shows what it is", await shown(), true);
      same("and lights its own cloud", await ev(`${A}.cloud().lit`), at.id);
      ok((await text(".vgv-stat")).includes(" · lit: "), "and says whose cloud is lit");
      await ev(`${V}.update({ selected: ${JSON.stringify(at.id)} })`);
      same("and recentring takes the old words away", await shown(), false);
      // Back can be pressed from the keyboard, with the pointer still resting on an electron
      let again = null; for (const id of await ev(`${A}.layout().electrons.map(e => e.id)`)) { again = await page.find("note", id); if (again) break; }
      await page.hover(again);
      same("hovering one in the new atom", await shown(), true);
      await ev(`[...document.querySelectorAll("button")].find(b => b.textContent.includes("Back")).click()`); await page.drawn();
      same("and Back takes those words away too", await shown(), false);
    } }
  // 2D: the clouds lie on the floor; 3D: they fill the room round the nucleus
  await ev(`${V}.tilt(false)`); await page.drawn();
  ok((await ev(`${A}.cloud().height`)) === 0, "flat, every speck lies in one plane");
  await ev(`${V}.tilt(true)`); await page.drawn();
  const c3 = await ev(`${A}.cloud()`);
  ok(c3.height > RADII[0] && c3.specks > 1000, `stood up, the clouds have height (${c3.height.toFixed(1)}, ${c3.specks} specks)`);
  same("every shell's cloud is bright to begin with", c3.shown, [1, 1, 1]);
  ok(await page.press("Show the clouds of one shell at a time"), "one shell at a time is offered");
  same("and only the first stays bright", (await ev(`${A}.cloud().shown`)).map(v => v === 1), [true, false, false]);
  same("no today strip", await ev(`${V}.today()`), null);
  const d = await ev("window.__DATA");
  same("a vault with no links mounts", await page.mount("atom", undefined, { ...d, links: [] }), null);
  ok((await text(".vgv-controls")).includes("The Atom needs notes that link to one another."), "with no links it says what it needs");
  ok(await page.press("Open the graph"), "and offers the graph");
  same("which asks the host", await ev("window.__actions"), ["graph"]);
  // with motion on, the picked electron comes to the middle instead of jumping there
  await ev(`window.__rig = () => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:700px;height:600px"; document.body.appendChild(el);
    window.__m = VaultGraphViews.mountViews(el, { view: "atom", data: window.__DATA, inputs: {}, motion: true, onOpen() {}, onAction() {} }); return window.__m.view; }`);
  same("the Atom mounts with motion on", await ev("window.__rig()"), "atom");
  const next = await ev("window.__m.api.layout().shells[0].ids[0]");
  same("with motion on, the clouds take turns being lit", await ev(`(async () => { const a = window.__m.api, seen = new Set(), end = performance.now() + 9000; while (performance.now() < end && seen.size < 2) { await new Promise(r => setTimeout(r, 200)); seen.add(a.cloud().lit); } return seen.size; })()`), 2);
  same("it starts where it was, and ends in the middle", await ev(`(async () => { const a = window.__m.api; window.__m.update({ selected: ${JSON.stringify(next)} }); const seen = []; for (let i = 0; i < 90; i++) { await new Promise(r => requestAnimationFrame(r)); seen.push(a.gliding()); if (i > 3 && !a.gliding()) break; } return [Math.max(...seen) > 2, seen[seen.length - 1]]; })()`), [true, 0]);
  same("picked while nobody is looking, it is already in the middle", await ev(`(async () => { document.hasFocus = () => false; const a = window.__m.api; window.__m.update({ selected: a.layout().shells[0].ids[0] }); await new Promise(r => setTimeout(r, 800)); delete document.hasFocus; return a.gliding(); })()`), 0);
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
