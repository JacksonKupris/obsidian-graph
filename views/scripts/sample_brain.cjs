#!/usr/bin/env node
// Writes fixtures/sample-brain.json: the brain of the sample vault, as the plugin hands it to the Neural view (inputs.brain).
// The anatomy is the plugin's (VGScience.brainPlaces and brainSurface, in src/core/science.js); this only runs it on
// fixtures/sample-graph.json so the dev page and the tests have a brain to draw without the plugin. Run it again when the sample
// data or the anatomy changes.
//   node scripts/sample_brain.cjs
const fs = require("fs"), path = require("path");
const S = require("./plugin_science.cjs")("brainPlaces", "brainSurface", "cortexAt", "graphOf", "lifNetwork");
const root = path.join(__dirname, ".."), data = JSON.parse(fs.readFileSync(path.join(root, "fixtures", "sample-graph.json"), "utf8"));
const special = n => n.person || n.ghost || n.moc;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const degree = {};
for (const l of data.links) for (const id of [l.source, l.target]) degree[id] = (degree[id] || 0) + 1;
const byInfluence = (a, b) => (degree[b.id] || 0) - (degree[a.id] || 0) || String(a.name).localeCompare(String(b.name));
const active = data.nodes.filter(n => !n.isolated), ranked = active.filter(n => !special(n)).sort(byInfluence).map(n => n.id);
const L = S.brainPlaces({ nodes: data.nodes, active, ranked, topics: [...data.clusters].sort((a, b) => b.size - a.size), size: 1, special, hash, byInfluence, shuffle: null });
const r3 = x => Math.round(x * 1000) / 1000;
const at = active.map(n => (L.at.get(n.id) || L.halo(n)).map(r3));
const captions = data.clusters.filter(c => L.centre[c.id]).map(c => {
  const d = L.centre[c.id], len = Math.hypot(...d), r = S.cortexAt(...d).r * 1.16;
  return { cluster: c.id, lobe: L.lobes[c.id], at: d.map(x => r3((x / len) * r)) };
});
const surface = S.brainSurface(80, 1).map(s => ({ lat: s.lat, lon: s.lon, p: Array.from(s.p, r3), f: Array.from(s.f, r3), l: Array.from(s.l) }));
// pulses: three seconds of the plugin's neuron network (src/graph/view/12-gl.js neuroNet: same delays, seed and background input),
// after half a second to settle. A shot is [from, to, left at, arrives at, inhibitory], places in ids, times in simulated ms.
const ids = active.filter(n => !special(n)).map(n => n.id), where = new Map(active.map((n, i) => [n.id, i]));
const g = S.graphOf(ids, data.links.filter(l => l.kind === "link").map(l => [l.source, l.target]));
const delay = (i, j) => { const a = at[where.get(g.ids[i])], b = at[where.get(g.ids[j])], mm = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 84; return mm / Math.min(12, 3 + mm * 0.18) + 0.5; };
const net = S.lifNetwork(g, { delay, seed: 17 }), STEP = 0.25, SETTLE = 500, LOOP = 3000, shots = [];
while (net.time() < SETTLE + LOOP) for (const f of net.step(STEP, () => 0.3 * STEP)) {
  const t0 = f.t - SETTLE;
  if (t0 >= 0 && t0 < LOOP) for (const to of f.to) shots.push([where.get(g.ids[f.i]), where.get(g.ids[to.j]), r3(t0), r3(to.arrive - SETTLE), f.inhib ? 1 : 0]);
}
fs.writeFileSync(path.join(root, "fixtures", "sample-brain.json"), JSON.stringify({ ids: active.map(n => n.id), at, captions, surface, spikes: { ms: LOOP, shots } }) + "\n");
