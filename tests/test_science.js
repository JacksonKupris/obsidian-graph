#!/usr/bin/env node
// The maths behind the science views and lenses, against answers known from outside this code: published worked examples,
// closed forms and small graphs you can check by hand. If a view claims to be a method, this is where it's held to it.
//   node tests/test_science.js        exit 0 = pass
const fs = require("fs"), path = require("path"), assert = require("assert");
const S = new Function(`${require("../build").scienceSource()}; return VGScience;`)();
const near = (a, b, tol, what) => assert(Math.abs(a - b) <= tol, `${what}: got ${a}, want ${b} +/- ${tol}`);

// ---- Kaplan-Meier: Freireich's 6-MP leukaemia trial (1963), the textbook's worked example (Kleinbaum & Klein, Survival Analysis)
const sixMP = [[6, 1], [6, 1], [6, 1], [6, 0], [7, 1], [9, 0], [10, 1], [10, 0], [11, 0], [13, 1], [16, 1], [17, 0], [19, 0], [20, 0], [22, 1], [23, 1], [25, 0], [32, 0], [32, 0], [34, 0], [35, 0]].map(([t, e]) => ({ t, event: !!e }));
const placebo = [1, 1, 2, 2, 3, 4, 4, 5, 5, 8, 8, 8, 8, 11, 11, 12, 12, 15, 17, 22, 23].map(t => ({ t, event: true }));
const km = S.kaplanMeier(sixMP);
for (const [t, want] of [[6, 0.857], [7, 0.807], [10, 0.753], [13, 0.690], [16, 0.627], [22, 0.538], [23, 0.448]]) near(S.survivalAt(km, t), want, 0.001, `6-MP S(${t})`);
// Greenwood at t=6: S=.857, se=.076 (the published figure); the log-log 95% interval is .620 to .952
const at6 = km.steps.find(x => x.t === 6); near(at6.lo, 0.620, 0.002, "6-MP interval low at 6"); near(at6.hi, 0.952, 0.002, "6-MP interval high at 6");
assert(km.steps.every(x => x.lo <= x.s + 1e-9 && x.hi >= x.s - 1e-9 && x.lo >= 0 && x.hi <= 1), "an interval leaves the curve or the 0-1 range");
for (let i = 1; i < km.steps.length; i++) assert(km.steps[i].s <= km.steps[i - 1].s, "a survival curve went up");
assert.strictEqual(S.survivalAt(S.kaplanMeier([{ t: 5, event: false }, { t: 9, event: false }]), 100), 1, "censoring alone must not lower the curve");
near(S.conditional(km, 6, 17), 1 - 0.448 / 0.857, 0.001, "conditional survival is S(t+w)/S(t)");
// ---- tasks' lives
{ const j = [{ date: "2026-10-01", path: "a", tasks: [{ mark: " ", text: "Ship it" }, { mark: " ", text: "Still open" }, { mark: "x", text: "No date" }, { mark: "-", text: "Dropped" }] }, { date: "2026-10-05", path: "b", tasks: [{ mark: "x", text: "Ship it ✅ 2026-10-06" }, { mark: " ", text: "still OPEN!" }] }];
  const { rows, skipped } = S.taskLives(j, "2026-10-11"), by = Object.fromEntries(rows.map(r => [r.text.slice(0, 5), r]));
  assert.strictEqual(rows.length, 2, "the same words in a later journal are the same task"); assert.deepStrictEqual([by["Ship "].t, by["Ship "].event], [5, true], "from the first journal to its date"); assert.deepStrictEqual([by["Still"].t, by["Still"].event], [10, false], "still open is censored at today");
  assert.deepStrictEqual(skipped, { undated: 1, cancelled: 1 }, "no known end: counted, not guessed"); }

// ---- the brain the Neural view draws (the plugin's canvas and the library's sample both place notes with it)
{ const size = 100, hash = x => [...x].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7), special = n => n.person || n.ghost || n.moc;
  const notes = [...Array.from({ length: 40 }, (_, i) => ({ id: "a" + i, cluster: 0 })), ...Array.from({ length: 20 }, (_, i) => ({ id: "b" + i, cluster: 1 })),
    { id: "bridge", cluster: 0, bridge: true }, { id: "loose", cluster: -1 }, { id: "map", cluster: 0, moc: true }, { id: "someone", cluster: -1, person: true }];
  // the core takes the 18 most relied-on notes; here that is the bridge and seventeen of the a-notes
  const o = { nodes: notes, active: notes, ranked: notes.filter(n => n.cluster === 0 && !n.moc).map(n => n.id), topics: [{ id: 0 }, { id: 1 }], size, special, hash, byInfluence: () => 0, shuffle: null };
  const L = S.brainPlaces(o), r = p => Math.hypot(...p), skin = p => S.cortexAt(...p).r * size;
  assert(L.at.get("bridge")[1] > -size * 0.1 && r(L.at.get("bridge")) < size * 0.35, "a bridge note sits deep, in the thalamus");
  for (let i = 0; i < 20; i++) { const p = L.at.get("b" + i); near(r(p) / skin(p), 0.99, 0.03, "a topic's note is in the cortical sheet"); assert.strictEqual(Math.sign(p[0]), Math.sign(L.centre[1][0]), "a lobe stays on its side of the fissure"); }
  const C = S.CEREBELLUM, q = L.at.get("loose"); near(Math.hypot((q[0] / size - C.cx) / C.rx, (q[1] / size - C.cy) / C.ry, (q[2] / size - C.cz) / C.rz), 1, 0.01, "a note with no topic is in the cerebellum");
  assert(r(L.at.get("map")) / skin(L.at.get("map")) > 1.2, "a map hovers outside the lobe it maps");
  assert(!L.at.has("someone"), "a person has no place inside the brain"); const h = L.halo(notes.at(-1)); near(r(h) / skin(h), 1.42, 0.01, "and stands in the halo outside it");
  assert([0, 1, 2, 3].includes(L.lobes[0]) && L.lobes[0] !== L.lobes[1], "two topics, two lobes");
  assert.deepStrictEqual([...S.brainPlaces(o).at], [...L.at], "the same vault gives the same brain");
  assert.notDeepStrictEqual(S.brainPlaces({ ...o, shuffle: spot => (String(spot) === String(L.centre[1]) ? 0 : 1) }).lobes, L.lobes, "randomized, the topics swap lobes");
  const solids = S.brainSurface(12, size); assert.strictEqual(solids.length, 3, "cerebrum, cerebellum and stem");
  for (const s of solids) { assert.strictEqual(s.p.length, (s.lat + 1) * (s.lon + 1) * 3); assert(s.p.every(Number.isFinite), "a surface point that isn't a number"); }
  assert.deepStrictEqual([...new Set(solids[0].l)].sort(), [0, 1, 2, 3], "the cerebrum has all four lobes"); }

// ---- graphs you can check by hand
const line = S.graphOf(["a", "b", "c", "d", "e"], [["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]);
const cycle = S.graphOf(["a", "b", "c", "d"], [["a", "b"], ["b", "c"], ["c", "d"], ["d", "a"]]);
const K5ids = ["1", "2", "3", "4", "5"], K5 = S.graphOf(K5ids, K5ids.flatMap((a, i) => K5ids.slice(i + 1).map(b => [a, b])));
const star = S.graphOf(["h", "a", "b", "c", "d"], [["h", "a"], ["h", "b"], ["h", "c"], ["h", "d"]]);
assert.strictEqual(S.graphOf(["a", "b"], [["a", "b"], ["b", "a"], ["a", "a"], ["a", "x"]]).edges.length, 1, "repeats, self-links and strangers are dropped");
{ const c = S.concentration([1, 1, 1, 1]); near(c.effective, 4, 1e-9, "four equal shares: four effective"); near(S.concentration([9, 1]).hhi, 0.82, 1e-9, "HHI"); assert.strictEqual(S.concentration([]).effective, 0); }
// ---- the neuron, against its closed form
{ const P = S.LIF, one = S.graphOf(["a"], []);
  // no input: stays at rest and never fires
  { const net = S.lifNetwork(one, { inhibitory: 0 }); net.setDrive(0, 0); for (let i = 0; i < 40000; i++) assert(!net.step(0.5).length, "a resting neuron fired"); near(net.V[0], P.rest, 1e-6, "relaxes to rest"); }
  // below threshold never fires, however long; above it fires at the textbook rate
  { const net = S.lifNetwork(one, { inhibitory: 0 }); net.setDrive(0, 14.9); let n = 0; for (let i = 0; i < 20000; i++) n += net.step(0.5).length; assert.ok(n <= 1, "subthreshold input kept firing"); }
  // 1 / (t_ref + tau ln((V_inf - reset) / (V_inf - threshold))), in hertz
  const rate = mv => { const inf = P.rest + mv; return 1000 / (P.refractory + P.tau * Math.log((inf - P.reset) / (inf - P.threshold))); };
  for (const mv of [18, 25, 40]) { const net = S.lifNetwork(one, { inhibitory: 0 }); net.setDrive(0, mv); const dt = 0.02, ms = 10000; let n = 0; for (let t = 0; t < ms; t += dt) n += net.step(dt).length; near(n / (ms / 1000), rate(mv), rate(mv) * 0.03 + 0.5, `rate at ${mv} mV`); }
  // refractory: two spikes are never closer than the period, even driven very hard
  { const net = S.lifNetwork(one, { inhibitory: 0 }); net.setDrive(0, 500); const times = []; for (let t = 0; t < 200; t += 0.05) net.step(0.05).forEach(f => times.push(f.t)); for (let i = 1; i < times.length; i++) assert(times[i] - times[i - 1] >= P.refractory - 1e-9, "a spike inside the refractory period"); assert(times.length > 20); }
  // a spike arrives after the axon's delay, not before; excitation raises the target and inhibition lowers it
  const pair = S.graphOf(["a", "b"], [["a", "b"]]);
  for (const [inhib, sign] of [[0, 1], [1, -1]]) { const net = S.lifNetwork(pair, { inhibitory: inhib, delay: () => 8 }); net.V[0] = P.threshold + 1; net.V[1] = P.rest; let first; for (let t = 0; t < 4; t += 0.5) { const s = net.step(0.5); if (s.length && !first) first = s.find(f => f.i === 0); } assert(first, "the first cell should fire"); near(net.V[1], P.rest, 1e-9, "arrived before the axon's delay");
    for (let t = 4; t < 9; t += 0.5) net.step(0.5); assert(sign > 0 ? net.V[1] > P.rest + 0.5 : net.V[1] < P.rest - 2, `the post-synaptic change should have sign ${sign}, V is ${net.V[1]}`); }
  // a balanced network stays alive and irregular instead of seizing: the same drive with no inhibition fires far more
  const run = inh => { const n = 400, rand = S.rng(4), ids = Array.from({ length: n }, (_, i) => String(i)), ps = []; for (let i = 0; i < n * 6; i++) ps.push([String(Math.floor(rand() * n)), String(Math.floor(rand() * n))]); const net = S.lifNetwork(S.graphOf(ids, ps), { inhibitory: inh }); let c = 0; for (let t = 0; t < 1000; t++) c += net.step(1, () => 0.55).length; return c / n; };
  const balanced = run(0.2), runaway = run(0); assert(balanced > 0.5 && balanced < 40, `a balanced network's rate is ${balanced} Hz`); assert(runaway > balanced * 1.5, `inhibition should hold it down: ${runaway} against ${balanced}`); }
// ---- anatomy
{ const B = S.BRAIN; assert(B.z > B.x && B.x > B.y, "a brain is longest front to back, then wide, then high");
  // the surface itself, measured: an adult cerebrum is about 167 mm long, 140 wide and 93 high, and the folds and temporal poles mustn't spoil that
  { let ex = 0, ez = 0, y0 = 0, y1 = 0; for (let i = 0; i < 40000; i++) { const y = 1 - (i + 0.5) / 40000 * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963, x = Math.cos(th) * rr, z = Math.sin(th) * rr, r = S.cortexAt(x, y, z).r; ex = Math.max(ex, Math.abs(x * r)); ez = Math.max(ez, Math.abs(z * r)); y0 = Math.min(y0, y * r); y1 = Math.max(y1, y * r); } near(ex / ez * 167, 140, 8, "width in mm at a 167 mm length"); near((y1 - y0) / (2 * ez) * 167, 93, 10, "height in mm at a 167 mm length"); }
  const top = S.cortexAt(0.25, -1, 0).r, mid = S.cortexAt(0.005, -1, 0).r; assert(mid < top * 0.8, `the longitudinal fissure should cut in on top: ${mid} against ${top}`);
  assert.strictEqual(S.lobeOf(0.3, -0.3, 0.9), "frontal"); assert.strictEqual(S.lobeOf(0.3, -0.7, -0.45), "parietal"); assert.strictEqual(S.lobeOf(0.3, 0, -0.95), "occipital"); assert.strictEqual(S.lobeOf(0.8, 0.5, 0.1), "temporal");
  // over the sphere's directions, the lobes hold roughly their real shares of the surface
  const area = {}; let total = 0; for (let i = 0; i < 20000; i++) { const y = 1 - (i + 0.5) / 20000 * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963, x = Math.cos(th) * rr, z = Math.sin(th) * rr, c = S.cortexAt(x, y, z), w = c.r * c.r; if (y > 0.75) continue; area[c.lobe] = (area[c.lobe] || 0) + w; total += w; }
  for (const [k, want] of Object.entries(S.LOBE_SHARE)) near(area[k] / total, want, 0.1, `${k}'s share of the surface`);
  const sizes = Array.from({ length: 19 }, (_, i) => ({ id: i, size: 60 - i * 3 })), got = S.assignLobes(sizes), sum = {}; sizes.forEach(c => sum[got[c.id]] = (sum[got[c.id]] || 0) + c.size); const all = sizes.reduce((s, c) => s + c.size, 0); for (const [k, want] of Object.entries(S.LOBE_SHARE)) near(sum[k] / all, want, 0.05, `${k}'s share of the notes`);
  const spots = S.lobeSpots("frontal", 6); assert.strictEqual(spots.length, 6); assert(spots.every(p => S.lobeOf(...p) === "frontal"), "a spot left its lobe"); }
// ---- ecology, against webs you can check by hand. i feeds on what it links to.
{ const T = out => S.trophic(out), lv = (t, i) => t.level[i]; const chain = T([[1], [2], []]); near(lv(chain, 0), 3, 1e-6, "fox"); near(lv(chain, 1), 2, 1e-6, "rabbit"); near(lv(chain, 2), 1, 1e-6, "grass"); near(chain.incoherence, 0, 1e-9, "a clean chain has no incoherence");
  // the omnivore triangle, by hand (MacKay's own small example): minimise (a-1)^2 + (b-1)^2 + (a+b-1)^2, so a = b = 2/3, F0 = 1/9
  const omni = T([[1, 2], [2], []]); near(lv(omni, 2), 1, 1e-6, "grass"); near(lv(omni, 1), 1 + 2 / 3, 1e-6, "rabbit"); near(lv(omni, 0), 1 + 4 / 3, 1e-6, "omnivore"); near(omni.incoherence, 1 / 9, 1e-6, "F0");
  // a pure cycle has no direction: all one height, incoherence 1, where Levine's sum never settles
  const cycle3 = T([[1], [2], [0]]); near(lv(cycle3, 0), 1, 1e-6, "a cycle"); near(lv(cycle3, 1), 1, 1e-6, "a cycle"); near(cycle3.incoherence, 1, 1e-6, "a cycle shows no direction");
  // two notes that link both ways: level, whatever else they link to
  const pair = T([[1], [0]]); near(lv(pair, 0), 1, 1e-6, "mutual links"); near(pair.incoherence, 1, 1e-6, "mutual links");
  // parts are separate: each starts at level 1
  const two = T([[1], [], [3], []]); near(lv(two, 2), 2, 1e-6, "second part"); near(lv(two, 3), 1, 1e-6, "second part");
  // the failure that prompted this: many loops must not run away. Heights stay bounded by the chain's own length.
  { const n = 400, rand = S.rng(12), out = Array.from({ length: n }, () => []); for (let i = 0; i < n * 4; i++) { const a = Math.floor(rand() * n), b = Math.floor(rand() * n); if (a !== b && !out[a].includes(b)) out[a].push(b); } const r = T(out); assert(r.maxLevel < 20, `a loopy random web should stay low: top ${r.maxLevel}`); assert(r.incoherence > 0.6 && r.incoherence <= 1.01, `and mostly incoherent: ${r.incoherence}`); assert(r.level.every(x => x >= 1 - 1e-9 && isFinite(x)), "a level left the range"); }
  // a real one-way hierarchy with a little noise stays coherent, and comes out in the right order
  { const layers = 6, per = 30, out = Array.from({ length: layers * per }, () => []), rand = S.rng(3); for (let L = 1; L < layers; L++) for (let i = 0; i < per; i++) for (let k = 0; k < 3; k++) out[L * per + i].push((L - 1) * per + Math.floor(rand() * per)); const r = T(out), avg = L => { let s = 0; for (let i = 0; i < per; i++) s += r.level[L * per + i]; return s / per; }; for (let L = 1; L < layers; L++) near(avg(L) - avg(L - 1), 1, 0.15, `layer ${L} climbs by one`); assert(r.incoherence < 0.1, `a layered web is coherent: ${r.incoherence}`); }
  near(chain.connectance, 2 / 9, 1e-9, "connectance is links over species squared"); assert.strictEqual(chain.basal, 1); assert.strictEqual(chain.top, 1); near(chain.maxLevel, 3, 1e-6, "top"); near(chain.meanLevel, 2.5, 1e-6, "mean level of the consumers"); assert.deepStrictEqual(T([]).level, []); near(T([[1, 2], [], []]).omnivory[0], 0, 1e-9, "feeding on one level is no omnivory"); assert(omni.omnivory[0] > 0.1, "feeding on two levels is"); }
// ---- Little's law, in cases by hand, and the law itself on messy data
{ const f = S.flow([{ born: "2026-01-01", done: "2026-01-11" }, { born: "2026-01-06", done: "2026-01-11" }], "2026-01-11", 10); near(f.L, 1.5, 1e-9, "10 + 5 task-days over 10 days: 1.5 in progress on average"); near(f.W, 7.5, 1e-9, "mean time in the window"); near(f.lambda, 0.2, 1e-9, "2 tasks over 10 days"); near(f.L, f.lambda * f.W, 1e-9, "L = lambda W"); near(f.throughput, 0.2, 1e-9, "both finished in the window"); assert.strictEqual(f.cumOut[10], 2); assert.strictEqual(f.cumIn[5], 2, "the second arrives on day 5");
  const open = S.flow([{ born: "2026-01-01", done: null }], "2026-01-11", 10); assert.strictEqual(open.openNow, 1, "still open today"); near(open.L, 1, 1e-9, "open the whole window"); assert.strictEqual(open.cumOut[10], 0);
  const before = S.flow([{ born: "2025-12-01", done: "2026-01-06" }], "2026-01-11", 10); near(before.L, 0.5, 1e-9, "only time inside the window counts"); assert.strictEqual(before.cumIn[10], 0, "it arrived before the window"); assert.strictEqual(before.cumOut[10], 1, "and left inside it");
  assert.strictEqual(S.flow([{ born: "2025-01-01", done: "2025-02-01" }], "2026-01-11", 10).L, 0, "gone before the window started");
  const rand = S.rng(5), rows = Array.from({ length: 800 }, () => { const b = Math.floor(rand() * 300), d = rand() < 0.2 ? null : b + Math.floor(rand() * 60), iso = n => new Date(Date.UTC(2026, 0, 1) + n * 864e5).toISOString().slice(0, 10); return { born: iso(b), done: d == null ? null : iso(d) }; }), m = S.flow(rows, "2026-10-01", 120); near(m.L, m.lambda * m.W, 1e-9, "Little's law holds on any data"); assert(m.L > 0 && m.wip.every(x => x >= 0), "sane"); }
{ const line2 = S.directedGraph(["a", "b", "c", "d"], [["a", "b"], ["b", "c"], ["c", "d"]]), r = S.reliance(line2); near(r[0].score, 1 + 0.5 + 0.25, 1e-9, "1, then a half, then a quarter"); assert.strictEqual(r[0].direct, 1); assert.strictEqual(r[0].reach, 3); near(r[3].score, 0, 1e-9, "the end of the line");
  const hub = S.directedGraph(["h", "a", "b", "c", "x", "y", "z"], [["h", "a"], ["h", "b"], ["h", "c"], ["x", "y"], ["y", "z"]]), s = S.reliance(hub); assert(s[0].score > s[4].score, "three direct dependents should outweigh a long thin chain of two"); }
// ---- wind, against Buys Ballot: round a low it turns counter-clockwise on a map with north up, and it leans in
{ const low = (x, y) => { const d = Math.hypot(x, y) || 1, [u, v] = S.surfaceWind(x / d, y / d); return { u, v, cross: x * v - y * u, inward: -(x * u + y * v) / d }; };   // pressure rises away from a low; y runs down the screen
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1], [0.6, -0.8]]) { const w = low(x, y); assert(w.cross < 0, 'round a low: counter-clockwise as seen, which is a negative cross product when y runs down'); near(w.inward, Math.sin(S.WIND_INFLOW), 1e-9, 'it leans in by the inflow angle'); near(Math.hypot(w.u, w.v), 1, 1e-9, 'speed follows the gradient'); }
  const [ue, ve] = S.surfaceWind(1, 0, 0); near(ue, 0, 1e-9, 'east of a low, no friction: no east-west part'); near(ve, -1, 1e-9, 'east of a low, it blows north, up the screen'); const [us] = S.surfaceWind(0, 1, 0); near(us, 1, 1e-9, 'south of a low it blows east');
  const hi = S.surfaceWind(-1, 0); assert(hi[0] > 0, 'east of a high, it spills outward'); }
// ---- topic weather: pressure over the map, its contour lines and its fronts, by hand
{ const calm = S.topicWeather([2, 2, 2, 2, 2, 2], 6); near(calm.a, 0, 1e-9, "a topic at its usual has no pressure"); assert(!calm.storm, "and no storm");
  const burst = S.topicWeather([1, 1, 1, 1, 1, 9], 6); assert(burst.storm && burst.a > 0, "a sudden burst is a storm"); assert(!S.topicWeather([0, 0, 0, 0, 0, 3], 6).storm, "three mentions are not a storm"); assert(S.topicWeather([9, 9, 9, 0, 0, 0], 6).a === -2, "gone quiet, held to two doublings");
  assert(S.topicWeather([], 0).a === 0, "no journals, no weather");
  const tops = [{ c: 1, x: 0, y: 0, n: 9, a: 1.5 }, { c: 2, x: 700, y: 0, n: 9, a: -1.5 }, { c: 3, x: 0, y: 700, n: 9, a: 0 }], m = S.pressureMap(tops, [-300, -300, 1000, 1000]);
  const at = (x, y) => m.E[Math.round((y - m.y0) / m.CELL) * m.gw + Math.round((x - m.x0) / m.CELL)]; assert(at(0, 0) < -1.3 && at(700, 0) > 1.3 && Math.abs(at(0, 700)) < 0.1, "low over the busy topic, high over the quiet one, level over the steady one");
  assert.strictEqual(m.E.length, m.gw * m.gh); assert(m.iso.length > 15 && m.iso.every(c => Math.abs(c.lv) > 1e-6), "contour lines, none at zero");
  for (const c of m.iso) for (let k = 0; k < c.seg.length; k += 2) { const u = (c.seg[k] - m.x0) / m.CELL, v = (c.seg[k + 1] - m.y0) / m.CELL, i = Math.min(m.gw - 2, Math.floor(u)), j = Math.min(m.gh - 2, Math.floor(v)), f = u - i, g = v - j, e = (a, b) => m.E[(j + b) * m.gw + i + a];
    near(e(0, 0) * (1 - f) * (1 - g) + e(1, 0) * f * (1 - g) + e(0, 1) * (1 - f) * g + e(1, 1) * f * g, c.lv, 1e-3, "every point of a contour line lies at its pressure"); }
  const fronts = S.weatherFronts(tops, [[1, 2, 5, 4], [2, 3, 5, 9], [1, 3, 5, 1], [1, 8, 5, 9]]); assert.deepStrictEqual(fronts.map(f => [f.a.c, f.b.c, f.kind]), [[2, 3, "still"], [1, 2, "cold"]], "most journals first; one shared journal is no front; an unknown topic is skipped");
  const w = S.weatherForViews(m, tops, fronts, [{ id: "n", c: 1, x: 1.26, y: 2 }], c => `T${c}`); assert.deepStrictEqual([w.topics[0].name, w.notes[0].x, w.fronts[1].kind, w.field.at.length], ["T1", 1.3, "cold", m.gw * m.gh]); assert.strictEqual(w.wind.uv.length, w.wind.w * w.wind.h * 2); assert(w.wind.uv.every(Number.isFinite), "wind everywhere"); }
// ---- one way: excess degree for a directed graph, in a case by hand
{ const d = S.directedGraph(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['b', 'c'], ['a', 'a']]); assert.strictEqual(d.edges.length, 2, 'repeats and self-links dropped'); assert.deepStrictEqual(d.adj, [[1], [2], []]); }
{ const ids = Array.from({ length: 24 }, (_, i) => `n${i}`), pairs = ids.flatMap((id, i) => [[id, ids[(i + 1) % 24]], [id, ids[(i + 5) % 24]]]), g = S.graphOf(ids, pairs), g2 = S.graphOf(ids, pairs), g3 = S.graphOf(ids, pairs.slice(1));
  assert.strictEqual(S.graphKey(g), S.graphKey(g2), "the same links gave a different network key"); assert.notStrictEqual(S.graphKey(g), S.graphKey(g3), "a dropped link kept the network key");
  }
// Hill numbers: equal shares give the richness at every order; order rises as evenness rises
{ const e = S.hill([5, 5, 5, 5, 5]); near(e.q0, 5, 1e-9, "richness"); near(e.q1, 5, 1e-9, "q1, even"); near(e.q2, 5, 1e-9, "q2, even"); const u = S.hill([96, 1, 1, 1, 1]); assert(u.q1 < 1.4 && u.q2 < 1.1, "one topic taking nearly all"); near(S.hill([50, 50]).q1, 2, 1e-9, "two equal"); assert.strictEqual(S.hill([0, 0]).q1, 0, "nothing at all"); }
// Chao1 (Chao 1984): S + f1^2 / 2 f2; with no doubletons, the bias-corrected f1(f1-1)/2
{ const c = S.chao1([1, 1, 1, 1, 2, 2, 5]); assert.strictEqual(c.S, 7); assert.strictEqual(c.unseen, 4, "16 / 4"); assert.strictEqual(c.total, 11); assert.strictEqual(S.chao1([1, 1, 1, 3]).unseen, 3, "no doubletons"); }
// location quotient: in step is 1; twice its share is 2; nothing finished has no answer
{ near(S.locationQuotient(10, 100, 20, 200), 1, 1e-9, "in step"); near(S.locationQuotient(6, 100, 1, 33.33), 2, 0.01, "twice its share"); assert.strictEqual(S.locationQuotient(5, 10, 0, 10), null); }
// areas: the shares, what's outside the window doesn't count, nothing finished has no quotient
{ const rows = [{ text: "a", event: false }, { text: "a", event: false }, { text: "b", event: false }, { text: "b", event: false }, { text: "a", event: true, done: "2026-11-01" }, { text: "b", event: true, done: "2026-11-01" }, { text: "b", event: true, done: "2026-10-30" }, { text: "b", event: true, done: "2026-10-29" }, { text: "a", event: true, done: "2020-01-01" }, { text: "x", event: false }];
  const B = S.areaBalance(rows, "2026-11-02", 90, t => (t === "x" ? null : t)); assert.strictEqual(B.open, 4); assert.strictEqual(B.done, 4, "old work outside the window"); assert.strictEqual(B.rows[0].area, "a"); near(B.rows[0].lq, 2, 1e-9, "half of open, a quarter of finished"); near(B.rows[1].lq, 2 / 3, 1e-9, "the other"); }
// aging: with nothing censored the 85% point is the time the survival curve reaches 15%; open tasks past it are listed oldest first
{ const done = Array.from({ length: 20 }, (_, i) => ({ t: i + 1, event: true })); assert.strictEqual(S.serviceLevel(done, 0.85).days, 17, "17 of 20 by day 17"); const L = S.serviceLevel([...done, { t: 40, event: false, text: "old" }, { t: 60, event: false, text: "older" }, { t: 2, event: false, text: "new" }], 0.85); assert.deepStrictEqual(L.late.map(r => r.text), ["older", "old"]); assert.strictEqual(S.serviceLevel([{ t: 5, event: false }], 0.85).days, null, "never reached"); }
// ---- guide search (CRISPR): sequences you can count by hand
{ const at = r => r.map(h => [h.line, h.col, h.mismatches]);
  // exact, one letter off, two letters off: a 7-letter guide tolerates one mismatch at most (one in five), however many are asked for
  const dna = "GATTACA GATTAGA CATTAGA";
  assert.deepStrictEqual(S.guideMismatches(7, 3), 1); assert.deepStrictEqual(S.guideMismatches(4, 1), 0, "a short guide has no near matches"); assert.deepStrictEqual(S.guideMismatches(20, 9), 4);
  let r = S.guideScan(dna, { seq: "GATTACA" }); assert.deepStrictEqual([at(r.hits), at(r.near)], [[[1, 0, 0]], []], "exact only");
  r = S.guideScan(dna, { seq: "GATTACA", mismatches: 3 }); assert.deepStrictEqual([at(r.hits), at(r.near)], [[[1, 0, 0]], [[1, 8, 1]]], "the near match is reported apart, and two letters off is not one");
  assert.strictEqual(r.near[0].found, "GATTAGA");
  r = S.guideScan("GATTACAGAT CATTAGAGAT", { seq: "GATTACAGAT", mismatches: 2 }); assert.deepStrictEqual(at(r.near), [[1, 11, 2]], "ten letters tolerate two");
  // the PAM: a site counts only with the required neighbour right beside it
  r = S.guideScan("ACGTACGTAGG ACGTACGTATT", { seq: "ACGTACGT", word: false, after: "AGG" }); assert.deepStrictEqual([at(r.hits), r.skipped.context], [[[1, 0, 0]], 1], "no PAM, no match");
  r = S.guideScan("Dr Smith and Mr Smith", { seq: "Smith", before: "Dr " }); assert.deepStrictEqual([at(r.hits), r.skipped.context], [[[1, 3, 0]], 1], "a neighbour before");
  // a note: frontmatter, a body line, inline code, a task, a fenced block, a longer word and a misspelling
  const note = ["---", "tags:", "  - tech/python", "  - technology/python", "---", "# Note", "Uses tech/python daily and " + "`tech/python`" + " inline.", "- [ ] retag tech/python", "```sh", "echo tech/python", "```", "tech/pythons and teck/python"].join("\n");
  r = S.guideScan(note, { seq: "tech/python" });
  assert.deepStrictEqual(r.hits.map(h => [h.line, h.col, h.where]), [[3, 4, "frontmatter"], [7, 5, "body"], [8, 12, "task"]], "code is skipped, and a longer word is not a match");
  assert.deepStrictEqual([r.skipped.where, r.near.length], [2, 0], "inline code and the fenced line are counted as skipped");
  r = S.guideScan(note, { seq: "tech/python", mismatches: 1 }); assert.deepStrictEqual(r.near.map(h => [h.line, h.found]), [[12, "teck/python"]], "the misspelling is near, never a match");
  r = S.guideScan(note, { seq: "tech/python", where: ["frontmatter"] }); assert.deepStrictEqual([r.hits.length, r.skipped.where], [1, 4]);
  r = S.guideScan(note, { seq: "tech/python", where: ["code"] }); assert.deepStrictEqual(r.hits.map(h => h.line), [7, 10], "code when the guide asks for it");
  assert.deepStrictEqual(S.guideScan(note.replace(/\n/g, "\r\n"), { seq: "tech/python" }).hits.length, 3, "Windows line ends");
  // case, overlaps, a frontmatter block that never closes, an empty guide
  r = S.guideScan("The Fleet is out", { seq: "fleet" }); assert.strictEqual(r.hits[0].found, "Fleet"); assert.strictEqual(S.guideScan("The Fleet is out", { seq: "fleet", caseSensitive: true }).hits.length, 0);
  r = S.guideScan("aaaaaa", { seq: "aaaaa", word: false, mismatches: 1 }); assert.deepStrictEqual([r.hits.length, r.near.length], [1, 0], "sites on a line don't overlap");
  assert.strictEqual(S.guideScan("---\ntags: x\nfleet", { seq: "fleet" }).hits[0].where, "body", "no closing line, no frontmatter");
  assert.deepStrictEqual(S.guideScan(note, { seq: "" }), { hits: [], near: [], skipped: { where: 0, context: 0 } });
  assert.strictEqual(S.guideScan("the fleet. A flee. sleet", { seq: "fleet", mismatches: 1 }).near.map(h => h.found).join(), "sleet", "a near match is a whole word too");
  // ---- the repair: the cuts shown are the lines written, a look-alike and code are never cut
  const G = { seq: "tech/python", mismatches: 1 };
  let cuts = S.guideCuts(note, G, { to: "technology/python" });
  assert.deepStrictEqual(cuts.map(c => [c.line, c.after]), [[3, "  - technology/python"], [7, "Uses technology/python daily and `tech/python` inline."], [8, "- [ ] retag technology/python"]], "replace: three lines, inline code as it was");
  let w = S.guideApply(note, cuts), wl = w.text.split("\n"), nl = note.split("\n");
  assert.deepStrictEqual([w.done, w.left], [3, []]);
  assert.deepStrictEqual(wl.map((t, i) => (t === nl[i] ? 0 : i + 1)).filter(Boolean), [3, 7, 8], "only the previewed lines changed");
  cuts.forEach(c => assert.strictEqual(wl[c.line - 1], c.after, "what was written is what was shown"));
  assert.deepStrictEqual([wl[9], wl[11]], ["echo tech/python", "tech/pythons and teck/python"], "the fenced line and the look-alike are untouched");
  assert.deepStrictEqual(S.guideCuts(w.text, G, { to: "technology/python" }), [], "a second run finds nothing left to cut");
  // taking it out: the YAML item's line goes, a flow list keeps its commas right, a sentence keeps one space
  cuts = S.guideCuts(note, G, {}); assert.deepStrictEqual(cuts.map(c => [c.line, c.after]), [[3, null], [7, "Uses daily and `tech/python` inline."], [8, "- [ ] retag"]]);
  w = S.guideApply(note, cuts); assert.deepStrictEqual(w.text.split("\n").slice(0, 4), ["---", "tags:", "  - technology/python", "---"], "the list is still a list");
  const flow = t => S.guideCuts(`---\ntags: ${t}\n---\n`, { seq: "tech/python" }, {})[0].after;
  assert.deepStrictEqual([flow("[tech/python, a]"), flow("[a, tech/python]"), flow("[a, tech/python, b]"), flow("[tech/python]")], ["tags: [a]", "tags: [a]", "tags: [a, b]", "tags: []"]);
  assert.strictEqual(S.guideCuts('---\ntags:\n  - "tech/python"\n---', { seq: "tech/python" }, {})[0].after, null, "a quoted item goes with its quotes");
  assert.strictEqual(S.guideCuts("the fleet", { seq: "fleet" }, {})[0].after, "the"); assert.strictEqual(S.guideCuts("- fleet", { seq: "fleet" }, {})[0].after, null, "a list line with nothing left goes");
  // a line that changed since the preview is left, the rest are written; Windows line ends stay
  cuts = S.guideCuts(note, G, { to: "X" }); const edited = note.replace("- [ ] retag tech/python", "- [x] retag tech/python");
  w = S.guideApply(edited, cuts); assert.deepStrictEqual([w.done, w.left, w.text.split("\n")[7]], [2, [8], "- [x] retag tech/python"], "the changed line is left as it is");
  w = S.guideApply("new first line\n" + note, cuts); assert.deepStrictEqual([w.done, w.left.length, w.text], [0, 3, "new first line\n" + note], "lines that moved are left, and nothing is rewritten");
  w = S.guideApply(note.replace(/\n/g, "\r\n"), cuts); assert.ok(w.done === 3 && w.text.split("\r\n").length === nl.length && !/[^\r]\n/.test(w.text), "Windows line ends");
  assert.strictEqual(S.guideApply(note, [...cuts, cuts[0]]).done, 3, "the same line twice is written once");
  const rep = S.guideReport({ id: "2026-11-09 101500", guide: { seq: "tech/python" }, to: "", scope: { tag: "x" }, notes: 1, cuts: 2, left: 1, kept: ".trash/k" }, [{ path: "a/Note.md", cuts: S.guideCuts(note, G, {}), left: [8] }]);
  assert.ok(/## \[\[a\/Note\]\]/.test(rep) && /After: line removed/.test(rep) && /Left as it was: line 8/.test(rep) && !/retag`\n/.test(rep) && /tag #x/.test(rep), "the report lists what was written and what was left");
}
// ---- the genome's fold: each step against an answer known without this code
{ // contacts: two days are in contact once per note both name; a note on most days is left out
  const cm = S.contactMap([["a", "b"], ["a", "b", "c"], ["c"], ["a"], ["z"], ["z", "a"]], 0.5);
  assert.deepStrictEqual([cm.C[0][1], cm.C[1][2], cm.C[0][2], cm.C[4][5], cm.C[0][3]], [1, 1, 0, 1, 0], "shared notes, and 'a' (4 of 6 days) left out");
  assert.deepStrictEqual([cm.dropped, cm.days.get("a")], [["a"], [0, 1, 3, 5]], "the dropped note still knows its days");
  assert.strictEqual(S.contactMap([["a", "a", "b"], ["a", "b"]]).C[0][1], 2, "a note named twice in a day counts once");
  // balancing: a matrix with equal row sums, hidden under known biases, comes back with equal row sums and the same ratios
  const base = [[0, 2, 1, 1], [2, 0, 1, 1], [1, 1, 0, 2], [1, 1, 2, 0]], bias = [1, 3, 0.5, 2], seen = base.map((r, i) => r.map((v, j) => v * bias[i] * bias[j]));
  const bal = S.balance(seen, 500).B, sums = bal.map(r => r.reduce((x, y) => x + y, 0));
  sums.forEach(s => near(s, sums[0], 1e-6, "balanced row sums are equal")); near(bal[0][1] / bal[0][2], 2, 1e-6, "balancing gives back the hidden ratios"); near(bal[2][3] / bal[0][1], 1, 1e-6, "and across rows");
  assert.deepStrictEqual(Array.from(S.balance([[0, 0, 0], [0, 0, 1], [0, 1, 0]]).B[0]), [0, 0, 0], "a day with no contact stays empty");
  // expected contact by separation
  // distances: 1/contact, the strand ties next-door days at the middle contact distance, the rest is the shortest path
  const D = S.contactDistances([[0, 2, 0, 0], [2, 0, 0, 0], [0, 0, 0, 4], [0, 0, 4, 0]]);
  assert.deepStrictEqual([D[0][1], D[2][3], D[1][2], D[0][3]], [0.5, 0.25, 0.5, 1.25], "1/contact, the strand's own tie, and the path through both");
  { const six = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0, 0]); [[0, 1, 4], [2, 3, 2], [4, 5, 1]].forEach(([a, b, v]) => { six[a][b] = six[b][a] = v; });
    const D6 = S.contactDistances(six); assert.deepStrictEqual([D6[1][2], D6[3][4], D6[4][5], D6[0][5]], [0.5, 0.5, 0.5, 2.25], "next-door days are no further apart than the middle distance (0.5), whatever the weakest is (1)");
    assert.strictEqual(S.contactDistances(six, 0.5)[0][1], 0.5, "alpha softens: 1 / sqrt(4)"); }
  // Jacobi: [[2,1],[1,2]] has eigenvalues 3 and 1, vectors (1,1) and (1,-1)
  const e2 = S.symEigen([[2, 1], [1, 2]]); near(e2.values[0], 3, 1e-12, "eigenvalue 3"); near(e2.values[1], 1, 1e-12, "eigenvalue 1"); near(Math.abs(e2.vectors[0][0] / e2.vectors[0][1]), 1, 1e-9, "vector (1,1)");
  // the path graph's Laplacian on 6 points: eigenvalues 2 - 2cos(pi k / 6), the textbook closed form; the large solver agrees with Jacobi
  const L = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (i === j ? (i === 0 || i === 5 ? 1 : 2) : Math.abs(i - j) === 1 ? -1 : 0)));
  const eL = S.symEigen(L); for (let k = 0; k < 6; k++) near(eL.values[5 - k], 2 - 2 * Math.cos(Math.PI * k / 6), 1e-10, `path Laplacian eigenvalue ${k}`);
  const top = S.topEigen(L, 3); for (let k = 0; k < 3; k++) near(top.values[k], eL.values[k], 1e-8, `subspace iteration, eigenvalue ${k}`);
  // classical scaling: a 3-4-5 triangle comes back with its sides
  const tri = S.classicalMDS([[0, 3, 4], [3, 0, 5], [4, 5, 0]], 2).X, side = (a, b) => Math.hypot(tri[a][0] - tri[b][0], tri[a][1] - tri[b][1]);
  near(side(0, 1), 3, 1e-8, "side 3"); near(side(0, 2), 4, 1e-8, "side 4"); near(side(1, 2), 5, 1e-8, "side 5");
  // a helix: its own distances give back the same helix (every pairwise distance, so the same shape up to turning it)
  const helix = Array.from({ length: 60 }, (_, i) => [Math.cos(i * 0.4) * 3, Math.sin(i * 0.4) * 3, i * 0.25]), dist = (P, i, j) => Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1], P[i][2] - P[j][2]);
  const HD = helix.map((_, i) => helix.map((_, j) => dist(helix, i, j))), back = S.classicalMDS(HD, 3);
  near(S.stress(back.X, HD), 0, 1e-6, "the helix's stress"); let worst = 0; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) worst = Math.max(worst, Math.abs(dist(back.X, i, j) - HD[i][j])); near(worst, 0, 1e-5, "the helix's worst distance");
  near(S.stress(S.classicalMDS(HD, 1).X, HD) > 0.2 ? 1 : 0, 1, 0, "one dimension can't hold a helix: the stress says so");
  // the same helix from contacts alone (contact = 1 / distance, as the method assumes)
  const viaContacts = S.contactDistances(HD.map(r => r.map(d => (d ? 1 / d : 0)))); near(S.stress(S.classicalMDS(viaContacts, 3).X, HD), 0, 1e-6, "helix from its contacts");
  // insulation: three blocks of 10, 15 and 8 days that only meet inside themselves have borders at 10 and 25
  const blockOf = i => (i < 10 ? 0 : i < 25 ? 1 : 2), blocks = Array.from({ length: 33 }, (_, i) => Array.from({ length: 33 }, (_, j) => (i !== j && blockOf(i) === blockOf(j) ? 1 : 0)));
  const ins = S.insulation(blocks); assert.deepStrictEqual([ins.borders, ins.domains], [[10, 25], [[0, 9], [10, 24], [25, 32]]], "borders at the block edges");
  assert.deepStrictEqual(S.insulation(blocks.map(r => r.map((v, j) => (v || 1)))).borders, [], "an even map has no border");
  // loops: one planted contact far from the diagonal is found, exactly there; a smooth map has none
  const smooth = Array.from({ length: 40 }, (_, i) => Array.from({ length: 40 }, (_, j) => (i === j ? 0 : 1)));
  assert.deepStrictEqual(S.contactLoops(smooth), [], "no loop in an even map");
  smooth[8][30] = smooth[30][8] = 9; assert.deepStrictEqual(S.contactLoops(smooth).map(l => [l.a, l.b, l.count]), [[8, 30, 9]], "the planted loop");
  smooth[8][11] = smooth[11][8] = 9; assert.strictEqual(S.contactLoops(smooth).length, 1, "closer than a week is the strand, not a loop");
  // the whole method: two topics that take turns fold into two domains, and the days of one topic sit nearer each other than the other's
  const rows = Array.from({ length: 40 }, (_, i) => (i < 20 ? ["a1", "a2", i % 2 ? "a3" : "a4"] : ["b1", "b2", i % 2 ? "b3" : "b4"]));
  const f = S.genomeFold(rows); assert.deepStrictEqual(f.borders, [20], "the border between the two topics"); assert.strictEqual(f.X.length, 40);
  near(Math.max(...f.X.map(p => Math.hypot(...p))), 1, 1e-9, "scaled so the furthest day is 1 from the centre");
  const mean = (a, b, c, d) => { let t = 0, m = 0; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) if (i !== j) { t += Math.hypot(f.X[i][0] - f.X[j][0], f.X[i][1] - f.X[j][1], f.X[i][2] - f.X[j][2]); m++; } return t / m; };
  assert(mean(0, 19, 0, 19) < mean(0, 19, 20, 39) * 0.5, "days of one topic are nearer each other than to the other topic's");
  assert.deepStrictEqual(S.genomeFold([["a"], ["a"]]).X, [[0, 0, 0], [1, 0, 0]], "too few days to fold: laid in a line");
  assert.deepStrictEqual([0.02, 0.05, 0.1, 0.29].map(S.stressGrade), ["excellent", "good", "fair", "poor"], "Kruskal's grades for a fit");
}
// the fold's scaling stops once its answer has stopped moving, and is the answer all 150 rounds give
{ const n = 120, at = Array.from({ length: n }, (_, i) => [8 * Math.sin(i * 1.3), 4 * Math.cos(i * 2.1), 2 * Math.sin(i * 0.7)]);
  const D = at.map(p => at.map(q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))), row = D.map(r => r.reduce((t, v) => t + (v * v) / n, 0)), all = row.reduce((t, v) => t + v / n, 0);
  const B = D.map((r, i) => Float64Array.from(r, (d, j) => -0.5 * (d * d - row[i] - row[j] + all)));
  const quick = S.topEigen(B, 3), full = S.topEigen(B, 3, 5, 150, 3, 0);
  assert.strictEqual(full.steps, 150, "no tolerance: every round is run");
  assert(quick.steps <= 40, "stops once settled: " + quick.steps + " rounds");
  for (let k = 0; k < 3; k++) { near(quick.values[k], full.values[k], 1e-6 * full.values[0], "settled eigenvalue " + k);
    near(Math.max(...quick.vectors[k].map((v, i) => Math.abs(v - full.vectors[k][i]))), 0, 1e-4, "settled eigenvector " + k); } }
// the Food web as the library takes it: a chain a -> b -> c (a links to b, b to c) puts c at the base, a at the top, edges kept by index
{ const w = S.webForViews(S.directedGraph(["a", "b", "c"], [["a", "b"], ["b", "c"]]));
  assert.deepStrictEqual(w.ids, ["a", "b", "c"], "the notes, in order"); assert.deepStrictEqual(w.level, [3, 2, 1], "a feeds on b feeds on c: c is the base");
  assert.deepStrictEqual(w.edges, [[0, 1], [1, 2]], "each link keeps its direction"); assert.strictEqual(w.stats.maxLevel, 3, "the top level"); assert.strictEqual(w.stats.links, 2, "two links"); }
// ---- repulsion (Barnes-Hut): held to the plain every-pair sum on random clustered points, flat and deep, and to a work budget
for (const [n, three, seed] of [[2, false, 1], [40, true, 2], [600, false, 3], [2700, false, 4], [2700, true, 5]]) {
  const r = S.rng(seed), hubs = [...Array(8)].map(() => [r() * 4000, r() * 4000, r() * 4000]);
  const make = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  const pts = [...Array(n)].map((_, i) => { const h = hubs[i % 8]; return Object.assign(make(), { x: h[0] + r() * 600, y: h[1] + r() * 600, z: three ? h[2] + r() * 600 : 0 }); });
  if (n > 3) { pts[1].x = pts[0].x; pts[1].y = pts[0].y; pts[1].z = pts[0].z; }   // two on the same spot must still part
  const rad = pts.map(() => 4 + r() * 12), exact = pts.map(make);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = pts[i], b = pts[j]; let dx = a.x - b.x, dy = a.y - b.y, dz = three ? a.z - b.z : 0, l2 = dx * dx + dy * dy + dz * dz;
    if (l2 < 1) { dx = ((i * 31 + j) % 7) - 3 || 1; l2 = dx * dx; }
    let w = 40 / l2; const min = rad[i] + rad[j] + 2; if (l2 < min * min) w += (min - Math.sqrt(l2)) / Math.sqrt(l2) * 0.35;
    exact[i].vx += dx * w; exact[i].vy += dy * w; exact[i].vz += dz * w; exact[j].vx -= dx * w; exact[j].vy -= dy * w; exact[j].vz -= dz * w;
  }
  const worked = S.repel(pts, rad, 40, three);
  let off = 0, all = 0;
  pts.forEach((p, i) => { const e = exact[i]; off += (p.vx - e.vx) ** 2 + (p.vy - e.vy) ** 2 + (p.vz - e.vz) ** 2; all += e.vx ** 2 + e.vy ** 2 + e.vz ** 2; });
  assert(Math.sqrt(off / all) < 0.05, `repel ${n} ${three ? "3D" : "flat"}: ${(Math.sqrt(off / all) * 100).toFixed(1)}% off the every-pair sum`);
  assert(pts.every(p => isFinite(p.vx) && isFinite(p.vy) && isFinite(p.vz)), "a push that isn't a number");
  if (n > 2000) assert(worked < n * n * 0.25, `repel ${n} ${three ? "3D" : "flat"}: ${worked} pushes, over a quarter of every pair`);
}

console.log("ok - science: Kaplan-Meier on the 6-MP trial, the neuron's closed form, anatomy, guide search, the genome fold");
