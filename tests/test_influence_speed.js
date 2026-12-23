// Influence (how often a note sits on the shortest way between two others) against a plain version written straight from its
// definition: the same scores on random graphs, including loose notes and links to notes that aren't there, and several times
// quicker on a graph the size of a real vault. The two are timed side by side, so a slow computer slows both.
//   node tests/test_influence_speed.js
const { checks, finish } = require("./kit");
const E = new Function(`${require("../build").engineSource()}; return VGEngine;`)();
const { fails, check } = checks();

// for every pair, the share of its shortest ways that pass through each note in between
function plain(adj) {
  const names = Object.keys(adj), known = new Set(names), n = names.length, from = {};
  for (const s of names) {
    const dist = new Map([[s, 0]]), ways = new Map([[s, 1]]), queue = [s];
    for (const v of queue) for (const w of Object.keys(adj[v])) {
      if (!known.has(w)) continue;
      if (!dist.has(w)) { dist.set(w, dist.get(v) + 1); ways.set(w, 0); queue.push(w); }
      if (dist.get(w) === dist.get(v) + 1) ways.set(w, ways.get(w) + ways.get(v));
    }
    from[s] = { dist, ways };
  }
  const out = {};
  for (const v of names) {
    let sum = 0;
    for (const s of names) for (const t of names) {
      if (s === v || t === v || s === t || !from[s].dist.has(t) || !from[s].dist.has(v) || !from[v].dist.has(t)) continue;
      if (from[s].dist.get(v) + from[v].dist.get(t) === from[s].dist.get(t)) sum += from[s].ways.get(v) * from[v].ways.get(t) / from[s].ways.get(t);
    }
    out[v] = n > 2 ? sum / ((n - 1) * (n - 2)) : sum;
  }
  return out;
}
// the same walk with every note looked up by name at every step: the version this replaced
function byName(adj) {
  const nodes = Object.keys(adj), bc = Object.fromEntries(nodes.map(n => [n, 0]));
  for (const s of nodes) {
    const stack = [], preds = new Map(), sigma = new Map(nodes.map(n => [n, 0])), dist = new Map(nodes.map(n => [n, -1])), delta = new Map(nodes.map(n => [n, 0])), q = [s];
    sigma.set(s, 1); dist.set(s, 0);
    for (const v of q) { stack.push(v); for (const w of Object.keys(adj[v])) {
      if (dist.get(w) < 0) { dist.set(w, dist.get(v) + 1); q.push(w); }
      if (dist.get(w) === dist.get(v) + 1) { sigma.set(w, sigma.get(w) + sigma.get(v)); if (!preds.has(w)) preds.set(w, []); preds.get(w).push(v); }
    } }
    while (stack.length) { const w = stack.pop(); for (const v of preds.get(w) || []) delta.set(v, delta.get(v) + sigma.get(v) / sigma.get(w) * (1 + delta.get(w))); if (w !== s) bc[w] += delta.get(w); }
  }
  return bc;
}

let seed = 20261223;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
function graph(n, links) {
  const id = i => `Systems/Folder ${i % 7}/A note with a name of ordinary length ${i}.md`, adj = Object.fromEntries(Array.from({ length: n }, (_, i) => [id(i), {}]));
  for (let k = 0; k < links; k++) { const a = id(Math.floor(rnd() * n)), b = id(Math.floor(rnd() * rnd() * n)); if (a !== b) { adj[a][b] = 1; adj[b][a] = 1; } }
  return adj;
}

let worst = 0, scored = 0;
for (let i = 0; i < 60; i++) {
  const n = 1 + Math.floor(rnd() * 24), adj = graph(n, Math.floor(rnd() * n * 2.5));
  if (i % 3 === 0) adj[Object.keys(adj)[0]]["A note that is not there.md"] = 1;
  const a = E.betweenness(adj), b = plain(adj);
  check(`random graph ${i}: every note has a score`, Object.keys(a), Object.keys(adj));
  for (const k in b) { worst = Math.max(worst, Number.isFinite(a[k]) ? Math.abs(a[k] - b[k]) : Infinity); if (b[k] > 0) scored++; }
}
check("the scores match the definition", worst < 1e-12, true);
check("the random graphs do have notes in between others", scored > 200, true);
check("an empty vault has no scores", E.betweenness({}), {});

const big = graph(700, 4000), best = fn => { let t = Infinity; for (let i = 0; i < 3; i++) { const a = performance.now(); fn(); t = Math.min(t, performance.now() - a); } return t; };
E.betweenness(big);
const quick = best(() => E.betweenness(big)), slow = best(() => byName(big));
check(`700 notes: at least 3 times quicker than looking notes up by name (${quick.toFixed(0)} ms against ${slow.toFixed(0)} ms)`, slow / quick >= 3, true);
finish(fails, `influence: same scores as the definition on 60 random graphs; 700 notes in ${quick.toFixed(0)} ms against ${slow.toFixed(0)} ms by name`);
