#!/usr/bin/env node
// Writes fixtures/sample-brain.json: the brain of the sample vault, as the plugin hands it to the Neural view (inputs.brain).
// The anatomy is the plugin's (VGScience.brainPlaces and brainSurface, in src/core/science.js); this only runs it on
// fixtures/sample-graph.json so the dev page and the tests have a brain to draw without the plugin. Run it again when the sample
// data or the anatomy changes.
//   node scripts/sample_brain.cjs
const fs = require("fs"), path = require("path");
const S = require("./plugin_science.cjs")("brainPlaces", "brainSurface", "cortexAt");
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
const surface = S.brainSurface(36, 1).map(s => ({ lat: s.lat, lon: s.lon, p: Array.from(s.p, r3), f: Array.from(s.f, r3), l: Array.from(s.l) }));
fs.writeFileSync(path.join(root, "fixtures", "sample-brain.json"), JSON.stringify({ ids: active.map(n => n.id), at, captions, surface }) + "\n");
