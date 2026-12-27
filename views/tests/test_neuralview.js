// Neural in the real dev page (headless Chrome): the brain and its notes are drawn, lobes are named and narrow the view to their
// topic, a real click on a note opens it, the host's selection lights the note and its neighbours, and anatomy of other data is
// refused. Where notes sit is test_science.js in the plugin.
//   node tests/test_neuralview.js [--shots dir]
import { readFileSync } from "node:fs";
import { cortex } from "../src/models/brain.js";
import { checks, openDev, skip } from "./kit.js";

const NAME = "neuralview", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`);
try {
  same("Neural mounts with the sample graph", await page.mount("neural"), null);
  const ids = await ev(`${A}.ids()`), lobes = await ev(`${A}.lobes()`), links = await ev(`${A}.links()`);
  ok(ids.length >= 20 && lobes.length >= 2 && links >= 20, `notes, lobes and links (${ids.length}, ${lobes.length}, ${links})`);
  await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 4000 && pic.colours > 4, `the brain is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(pic.burnt / (pic.w * pic.h) < 0.01, "nothing burns out to white");
  await page.shot("neural-home");
  const fit = () => ev(`(() => { const c = document.querySelector("canvas").getBoundingClientRect(), p = ${A}.skin().map(q => ${V}.pageAt(q)); const xs = p.map(q => q.x), ys = p.map(q => q.y); return [Math.min(...xs) - c.left, c.right - Math.max(...xs), Math.min(...ys) - c.top, c.bottom - Math.max(...ys)].map(Math.round); })()`);
  { const edges = await fit(); ok(edges.every(e => e >= 0), `the whole brain is on screen (room left, right, above, below: ${edges})`); }
  ok(/^(\d+ of )?\d+ notes · \d+ links · \d+ lobe topics$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  { const first = lobes[0]; await ev(`${A}.pick(${JSON.stringify(first.cluster)})`); await page.drawn();
    same("picking a lobe lights its notes only", (await ev(`${A}.lit()`)).length, first.notes);
    ok((await text(".vgv-stat")).startsWith(first.name), `and the stat line names it: ${await text(".vgv-stat")}`);
    await page.shot("neural-lobe");
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`);
    same("picking it again shows everything", await ev(`${A}.lit()`), null); }
  { let hit = null, at = null;
    for (const id of ids) { at = await page.find("note", id); if (at) { hit = id; break; } }
    ok(hit, "a note can be pointed at through the see-through brain");
    await page.click(at); await page.drawn();
    same("a click on a note opens it in the host", await ev("window.__opened"), hit);
    same("and it stays picked", await ev(`${A}.selected()`), hit); }
  // the pointer leaves first: what it rests on is lit ahead of the host's selection
  { const empty = (await page.grid()).find(p => !p.key); await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: empty.x, y: empty.y }); await page.drawn(); }
  { await ev(`${V}.update({ selected: ${JSON.stringify(ids[0])} })`); await page.drawn();
    ok((await ev(`${A}.lit()`)).includes(ids[0]), "the host's selection is lit"); await page.shot("neural-note"); }
  // what the host picks out (a path, a multi-selection, an overlay) is what is lit, ahead of its one selected note; a lobe's name still picks a lobe
  { const two = ids.slice(1, 3).sort(), now = async () => ((await ev(`${A}.lit()`)) || []).slice().sort();
    await ev(`${V}.update({ lit: ${JSON.stringify(two)} })`); await page.drawn();
    same("the notes the host picks out are lit", await now(), two);
    // the rest stand back far enough to tell apart: under half the size they are at rest, and under a quarter of the light
    { const rest = ids.find(id => !two.includes(id) && id !== ids[0]), look = () => ev(`${A}.look(${JSON.stringify(rest)})`), dim = await look();
      await ev(`${V}.update({ lit: null, selected: null })`); await page.drawn(); const bare = await look();
      ok(dim.r < bare.r * 0.7 && dim.light < bare.light * 0.3, `a note not picked stands back: ${JSON.stringify({ dim, bare })}`);
      await ev(`${V}.update({ selected: ${JSON.stringify(ids[0])}, lit: ${JSON.stringify(two)} })`); await page.drawn(); }
    await ev(`${V}.update({ lit: [] })`); await page.drawn(); same("an empty pick lights nothing", await now(), []);
    await ev(`${V}.update({ lit: null })`); await page.drawn(); ok((await now()).includes(ids[0]), "with the pick gone the selection is lit again"); }
  // pulses: the host's recorded loop, drawn where each one is on its tract at that moment
  { await page.mount("neural"); await page.drawn();
    const busy = await ev(`${A}.play(1500)`);
    ok(busy.length > 0, `pulses are under way part way through the loop (${busy.length})`);
    const later = await ev(`${A}.play(1501)`);
    ok(JSON.stringify(later) !== JSON.stringify(busy), "and they have moved a moment later");
    same("the loop comes round to the same picture", await ev(`${A}.play(1500 + ${A}.loop())`), busy);
    const first = (await ev(`${A}.lobes()`))[0];
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`);
    ok((await ev(`${A}.play(1500)`)).length < busy.length, "with a lobe picked, only its own pulses show");
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`);
    await ev(`${A}.play(0)`); await page.drawn(); const still = JSON.stringify(await page.pixels());
    await ev(`${A}.play(1500)`); await page.drawn(); ok(JSON.stringify(await page.pixels()) !== still, "the pulses are in the picture, not only in the sums");
    { let best = 0, when = 0; for (let ms = 0; ms < 3000; ms += 7) { const k = (await ev(`${A}.play(${ms})`)).length; if (k > best) { best = k; when = ms; } } await ev(`${A}.play(${when})`); await page.drawn(); await page.shot("neural-spikes"); }
    // a host that asks for motion sees them run by themselves
    await ev(`window.__rig = () => { const el = document.createElement("div"); el.style.cssText = "position:fixed;inset:0;z-index:9"; document.body.appendChild(el);
      window.__m = VaultGraphViews.mountViews(el, { view: "neural", data: window.__DATA, inputs: { brain: window.__BRAIN }, motion: true, onOpen() {}, onAction() {} }); return window.__m.view; }`);
    same("Neural mounts with motion on", await ev("window.__rig()"), "neural");
    // the loop starts wherever the clock is, so wait (up to 5 s) for pulses to show and then move, not for a fixed time
    const seen = new Set();
    for (let i = 0; i < 50 && seen.size < 3; i++) { const now = await ev("window.__m.api.live()"); if (now.length) seen.add(JSON.stringify(now)); await new Promise(r => setTimeout(r, 100)); }
    ok(seen.size >= 3, `with motion on the pulses run by themselves (${seen.size} different pictures of them)`);
    await ev("window.__m.dispose(); document.body.lastElementChild.remove()"); }   // it covered the whole page
  // the brain is glowing tissue: every point of it belongs to the note nearest to it, and lights when that note fires
  { await page.mount("neural"); await page.drawn();
    const t = await ev(`(() => { const t = ${A}.tissue(), ids = ${A}.ids(), inner = [...new Set(t.owner)], at = inner.map(id => ${A}.at(id)); let wrong = 0;
      for (let i = 0; i < t.points; i += 97) { const d = p => Math.hypot(p[0] - t.at[i * 3], p[1] - t.at[i * 3 + 1], p[2] - t.at[i * 3 + 2]); if (d(${A}.at(t.owner[i])) > Math.min(...at.map(d)) + 1e-3) wrong++; }
      return { points: t.points, patches: inner.length, wrong }; })()`);
    ok(t.points >= 60000 && t.patches > 5, `the brain is tissue: ${t.points} points in ${t.patches} notes' patches`);
    same("each point belongs to the note nearest to it", t.wrong, 0);
    await ev(`${A}.play(0)`); await page.drawn();
    const fired = await ev(`(() => { const B = window.__BRAIN, s = B.spikes.shots.find(s => ${A}.ids().includes(B.ids[s[0]])); ${A}.play(s[2]); return { id: B.ids[s[0]], now: ${A}.heat(B.ids[s[0]]) }; })()`);
    await page.drawn();
    ok(fired.now > 0.9, `a note that fires lights its patch (${fired.id}: ${fired.now})`);
    // the busiest moment of the loop, sliced: lit patches still read as tissue, not a white stain
    const busiest = await ev(`(() => { const s = window.__BRAIN.spikes; let best = 0, at = 0; for (const x of s.shots) { const n = s.shots.filter(y => y[2] <= x[2] && y[2] > x[2] - 51).length; if (n > best) { best = n; at = x[2]; } } return at; })()`);
    await page.press("Cut away the side facing you"); await ev(`${A}.play(${busiest})`); await page.drawn();
    { await page.shot("neural-busy"); const p = await page.pixels(); ok(p.burnt / (p.w * p.h) < 0.01, `sliced at the busiest moment, under 1% is pure white (${(100 * p.burnt / (p.w * p.h)).toFixed(2)}%)`); }
    await page.mount("neural"); await page.drawn();
    ok(await ev(`(() => { ${A}.play(0 + ${A}.loop() * 2 - 1); return ${A}.heat(${JSON.stringify(fired.id)}) < 1; })()`), "and it fades after"); }
  // a real vault has thousands of links: they are light added to light, so each is drawn fainter the more there are
  { await ev(`(() => { const d = window.__DATA, n = d.nodes.map(x => x.id), links = []; let a = 7;
      const pick = () => n[(a = (a * 48271) % 2147483647) % n.length];
      while (links.length < 3000) { const s = pick(), t = pick(); if (s !== t) links.push({ ...d.links[0], source: s, target: t }); }
      window.__mount("neural", undefined, { ...d, links }); })()`); same("a graph of 3,000 links mounts", await ev(`window.__error`), null); await page.drawn();
    const p = await page.pixels(); await page.shot("neural-dense");
    ok(p.burnt / (p.w * p.h) < 0.01, `3,000 links don't burn the middle out to white (${(100 * p.burnt / (p.w * p.h)).toFixed(2)}% pure white)`);
    await page.mount("neural"); await page.drawn(); }
  // the cortex is a measured one: its credit is on screen, and the licence it is shared under is inside the bundle
  { const built = readFileSync(new URL("../dist/vault-graph-views.js", import.meta.url), "utf8");
    ok(built.includes("FreeSurfer Software License") && built.includes("have been obtained under license from The General Hospital Corporation"), "the brain's licence ships with the bundle");
    ok(built.includes("fsaverage5, the average of 40 real brains"), "and the view says which brain it draws");
    ok(built.includes("RRID:SCR_002145") && built.includes("creativecommons.org/licenses/by/4.0"), "the real nerve cells are credited in the bundle, as their licence asks");
    ok(cortex({ p: new Float32Array([-1, -1, -1, 1, 1, 1]), l: new Float32Array(2) }).mesh.index.length === 40960 * 3, "the whole surface is there"); }
  // a slice: the side facing the viewer comes off, with its notes, its links and its pulses; a picked note is never cut away
  { await page.mount("neural"); await page.drawn();
    const all = ids.length, whole = await page.pixels();
    ok(await page.press("Cut away the side facing you"), "a Slice button is on screen");
    const cut = await ev(`${A}.cut()`), shown = await ev(`${A}.shown()`);
    ok(cut && shown.length < all && shown.length > 0, `some notes are cut away and some stay (${shown.length} of ${all})`);
    ok(shown.length === ids.length - (await ev(`${A}.ids().filter(id => { const p = ${A}.at(id), c = ${A}.cut(); return p[0] * c.side[0] + p[1] * c.side[1] + p[2] * c.side[2] > c.at; }).length`)), "just those beyond the cut");
    ok(/ of \d+ notes showing/.test(await text(".vgv-stat")), `the stat line says so: ${await text(".vgv-stat")}`);
    const gone = ids.filter(id => !shown.includes(id));
    ok(gone.length && (await page.grid()).every(p => !p.key || !gone.includes(p.key.id)), "a note cut away can't be picked through the cut");
    ok((await ev(`${A}.play(1500)`)).every(q => q[0] * cut.side[0] + q[1] * cut.side[1] + q[2] * cut.side[2] <= cut.at + 0.02), "no pulse runs where the brain is cut away");
    await page.drawn(); { const lit = (await page.pixels()).lit; ok(lit < whole.lit * 0.95, `the brain itself is cut, not only its notes (${lit} of ${whole.lit} lit)`); } await page.shot("neural-slice");
    ok(await page.press("Cut further in"), "it goes deeper"); ok((await ev(`${A}.cut()`)).at < cut.at, "and the cut has moved in");
    await page.shot("neural-slice-deep");
    await ev(`${V}.update({ selected: ${JSON.stringify(gone[0])} })`); await page.drawn();
    ok((await ev(`${A}.shown()`)).includes(gone[0]), "a note the host picks is shown, not left cut away");
    if (await ev(`!${A}.cut()`)) await page.press("Cut away the side facing you");
    ok((await ev(`${A}.shown()`)).includes(gone[0]), "and a slice made round a picked note stops at it");
    await page.press("Put the cut part back");
    same("Whole puts everything back", [await ev(`${A}.cut()`), (await ev(`${A}.shown()`)).length], [null, ids.length]); }
  // tracts: the more pulses one carries, the thicker it is drawn
  { const wide = await ev(`${A}.tracts()`);
    ok(wide.length > 10 && wide.every((t, i) => !i || (t.pulses <= wide[i - 1].pulses && t.width <= wide[i - 1].width)) && wide[0].width > wide[wide.length - 1].width, `busier links are thicker (${JSON.stringify([wide[0], wide[wide.length - 1]])})`);
    ok(/pulses/.test(await ev(`[...document.querySelectorAll(".vgv-frame *")].map(e => e.childElementCount ? "" : e.textContent).join(" ")`)), "the key says what thickness means"); }
  // the skin opens in front of what is picked, and closes again
  { await page.mount("neural"); await page.drawn();
    same("nothing picked, the skin is whole", await ev(`${A}.opening()`), null);
    const first = (await ev(`${A}.lobes()`))[0]; await ev(`${A}.pick(${JSON.stringify(first.cluster)})`); await page.drawn();
    ok((await ev(`${A}.opening()`)).r > 0, "a picked topic opens it"); await page.shot("neural-open");
    await ev(`${A}.pick(${JSON.stringify(first.cluster)})`); same("and it closes", await ev(`${A}.opening()`), null); }
  // close up, a note has an arm for each of its links; from far away none are built
  { same("no arms from the opening distance", await ev(`${A}.arms()`), {});
    const busiest = await ev(`(() => { const d = {}; for (const l of window.__DATA.links) if (l.kind === "link") for (const id of [l.source, l.target]) d[id] = (d[id] || 0) + 1; return ${A}.ids().sort((a, b) => (d[b] || 0) - (d[a] || 0))[3]; })()`);
    await ev(`${V}.update({ selected: ${JSON.stringify(busiest)} })`); await ev(`${V}.focus(${JSON.stringify(busiest)})`); await ev(`${V}.turn({ dist: 16 })`); await page.drawn();
    const arms = await ev(`${A}.arms()`), links = await ev(`${A}.lit().length - 1`);
    same("close up, one arm for each linked note (10 at most)", arms[busiest], Math.min(10, links));
    ok(Object.keys(arms).length <= 24, "and only the nearest notes have them"); await page.shot("neural-close");
    // each arm is a whole real dendrite: its pieces join, and the drawing holds every piece of every arm
    const parts = await ev(`${A}.armParts(${JSON.stringify(busiest)})`), at = p => p.map(v => v.toFixed(4)).join(), ends = new Set(parts.map(p => at(p.points[p.points.length - 1])));
    const roots = parts.filter(p => !ends.has(at(p.points[0])));
    same("an arm is one tree, joined from its root to its tips", new Set(roots.map(p => at(p.points[0]))).size, arms[busiest]);
    ok(parts.length >= arms[busiest] * 5, `and each forks at least twice (${parts.length} pieces)`);
    same("every piece is drawn", await ev(`${A}.armsDrawn()`), await ev(`Object.keys(${A}.arms()).reduce((n, id) => n + ${A}.armParts(id).length, 0)`)); }
  // the arms and the thick links are a few drawings, whatever their number, and a frame of the firing network is quick to work out
  { await page.mount("neural"); await page.drawn(); const calls = (await ev(`${V}.cost()`)).calls;
    ok(calls > 0 && calls <= 20, `one drawing for each kind of thing (${calls})`);
    const ms = await ev(`(() => { const t = []; for (let i = 0; i < 200; i++) { const s = performance.now(); ${A}.play(i * 15); t.push(performance.now() - s); } return t.sort((a, b) => a - b)[100]; })()`);
    ok(ms < 4, `placing the pulses takes under 4 ms (${ms})`); }
  // the sample with its notes dealt into twelve topics of different sizes, named at their own notes
  const twelve = await ev(`(() => { const D = window.__DATA, B = window.__BRAIN, of = new Map(B.ids.map((id, i) => [id, Math.floor(Math.sqrt(i / B.ids.length) * 12)]));
    const data = { ...D, nodes: D.nodes.map(n => (of.has(n.id) ? { ...n, cluster: of.get(n.id) } : n)), clusters: Array.from({ length: 12 }, (_, id) => ({ ...D.clusters[0], id, label: "Topic " + id })) };
    const captions = data.clusters.map(c => ({ cluster: c.id, lobe: c.id % 4, at: B.at[B.ids.findIndex(id => of.get(id) === c.id)] }));
    return { data, brain: { ...B, captions } }; })()`);
  const wide = () => page.mount("neural", { brain: twelve.brain }, twelve.data);
  // clean to start: the biggest topics are named, from any side; closer in, all of them; a picked one always
  { await wide(); await page.drawn(); const all = await ev(`${A}.lobes()`), most = 8;
    const named = () => ev(`[...document.querySelectorAll(".vgv-frame button")].filter(b => /^Show only /.test(b.title) && b.offsetWidth).map(b => b.title.slice(10))`);
    ok(all.length > most, `the made-up vault has more topics than are named at first (${all.length})`);
    const sizes = all.slice().sort((x, y) => y.notes - x.notes);
    for (const yaw of [0, 1.15, 2.4, 3.6, 4.9]) { await ev(`${V}.turn({ yaw: ${yaw} })`); await page.drawn();
      const got = await named(); same(`the opening view names ${most} topics, turned to ${yaw}`, got.length, most);
      ok(got.every(t => sizes.some(c => c.name === t && c.notes >= sizes[most - 1].notes)), `and they are the biggest (${got.join(", ")})`); }
    const small = sizes[sizes.length - 1]; await ev(`${A}.pick(${small.cluster})`); await page.drawn();
    ok((await named()).includes(small.name), `a picked topic is named however small (${small.name})`);
    await ev(`${A}.pick(${small.cluster})`);
    await ev(`${V}.turn({ dist: 30 })`); await page.drawn(); await page.drawn();
    // (some are then past the edge of the picture, so the ones made are counted, not the ones in sight)
    same("closer in, every topic has its name", await ev(`document.querySelectorAll('.vgv-frame button[title^="Show only "]').length`), all.length);
    await page.shot("neural-names"); }
  // names that would cover each other move down; none of the eight goes, even with every topic in one place
  { const one = twelve.brain.at[0];
    await page.mount("neural", { brain: { ...twelve.brain, captions: twelve.brain.captions.map(c => ({ ...c, at: one })) } }, twelve.data); await page.drawn();
    same("eight names at one point are all shown", await ev(`[...document.querySelectorAll('.vgv-frame button[title^="Show only "]')].filter(b => b.offsetWidth).length`), 8); }
  // during a time-lapse the names and the line at the top count what has arrived
  { await wide(); await page.drawn(); const ids = await ev(`${A}.ids()`), before = await text(".vgv-stat");
    await ev(`${V}.hide(${JSON.stringify(ids.filter((_, i) => i % 2))})`); await page.drawn();
    const after = await text(".vgv-stat"), links = t => +(/(\d+) links?/.exec(t) || [])[1];
    ok(links(after) < links(before), `fewer links are counted (${before} -> ${after})`);
    const counts = await ev(`[...document.querySelectorAll(".vgv-frame button")].filter(b => /^Show only /.test(b.title) && b.offsetWidth).map(b => +b.textContent.split(" ").pop())`);
    const total = (await ev(`${A}.lobes()`)).map(c => c.notes).sort((x, y) => y - x).slice(0, counts.length).reduce((x, y) => x + y, 0);
    ok(counts.length > 0 && counts.reduce((x, y) => x + y, 0) < total, `and the names count fewer notes (${counts.join(", ")} of ${total})`); }
  // notes a time-lapse hasn't come to take their links and their glow with them
  { await page.mount("neural"); await page.drawn(); await ev(`${A}.play(0)`); await ev(`${V}.hide(${A}.ids())`); await ev(`${V}.turn({ dist: 60 })`); await page.drawn(); const bare = await ev(`${V}.snapshot()`);
    const B = await ev("window.__BRAIN"), D = await ev("window.__DATA"), one = B.spikes.shots[0], ends = [B.ids[one[0]], B.ids[one[1]]];
    // one link and one pulse are kept, so the key has the same lines and the picture the same frame
    await page.mount("neural", { brain: { ...B, spikes: { ms: 1000, shots: [one] } } }, { ...D, links: D.links.filter(l => ends.includes(l.source) && ends.includes(l.target)) }); await ev(`${A}.play(0)`); await ev(`${V}.hide(${A}.ids())`); await ev(`${V}.turn({ dist: 60 })`); await page.drawn();
    ok(bare.length > 10000 && await ev(`${V}.snapshot()`) === bare, "with every note hidden, no link is left behind"); }
  // the host may colour notes by something other than topic: the picture follows, and the key says what the colours mean
  { const B = await ev("window.__BRAIN"), tint = Object.fromEntries(B.ids.map((id, i) => [id, i % 2 ? "#ff0000" : "#00ff00"]));
    same("a tinted brain mounts", await page.mount("neural", { brain: { ...B, tint, tintKey: [{ color: "#ff0000", text: "named more lately" }] } }), null); await page.drawn();
    const got = await ev(`(() => { const a = ${A}, t = a.tissue(), own = t.owner.find(Boolean); return { own, patch: a.patch(own), want: a.ids().indexOf(own) }; })()`);
    same("a note's patch takes the host's colour", got.patch, tint[got.own] === "#ff0000" ? [255, 0, 0] : [0, 255, 0]);
    await ev(`[...document.querySelectorAll(".vgv-frame button")].find(b => b.textContent.trim() === "What is this?").click()`);
    const shown = await ev(`document.querySelector(".vgv-frame").innerText`);
    ok(shown.includes("named more lately"), "the key says what the colours mean"); }
  same("anatomy of other data is refused", /other data/.test(await page.mount("neural", { brain: { ids: ["no/such.md"], at: [[0, 0, 0]], captions: [], surface: [] } }) || ""), true);
  // no note showing (every topic filtered off): the empty screen, with a way on
  same("Neural mounts with no notes showing", await page.mount("neural", { brain: { ids: [], at: [], captions: [], surface: [], spikes: { ms: 1000, shots: [] } } }), null);
  same("and says so", await ev(`${A}.empty`), true);
  same("no page errors", await page.errors(), []);
} finally { await page.close(); }
done();
