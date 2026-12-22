// Would one more link help? The score is how easily the main notes reach each other: the mean
// effective resistance between every pair of hubs (1 for a single link, lower is better connected).
// A pair with no route costs the size of the vault. A gain only counts when it beats a null model:
// the same number of links added between random unlinked notes (never a note the candidates leave out, such as a hub).
import { pressures } from "./physarum.js";

// A small seeded random generator (mulberry32): the same seed gives the same run on any computer.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function component(n, bars) {
  const adj = Array.from({ length: n }, () => []);
  for (const [i, j] of bars) { adj[i].push(j); adj[j].push(i); }
  const comp = new Array(n).fill(-1); let c = 0;
  for (let s = 0; s < n; s++) { if (comp[s] >= 0) continue; const q = [s]; comp[s] = c; while (q.length) for (const w of adj[q.pop()]) if (comp[w] < 0) { comp[w] = c; q.push(w); } c++; }
  return comp;
}

// Mean effective resistance over hub pairs. Lower is better.
export function score(n, bars, hubs) {
  if (hubs.length < 2) return 0;
  const comp = component(n, bars), cond = bars.map(() => 1);
  let sum = 0, pairs = 0;
  for (let a = 0; a < hubs.length; a++) for (let b = a + 1; b < hubs.length; b++) {
    pairs++;
    sum += comp[hubs[a]] !== comp[hubs[b]] ? n : pressures(n, bars, cond, hubs[a], hubs[b])[hubs[a]];
  }
  return sum / pairs;
}

// The same score without a solve for every candidate: invert the grounded Laplacian once (G, one grounded note in each piece of the
// vault), then the resistance between two notes of a piece is G[a][a] + G[b][b] - 2 G[a][b]. One more link (i, j) inside a piece lowers it
// by d^2 / (1 + R(i, j)), d = G[a][i] - G[a][j] - G[b][i] + G[b][j] (the Sherman-Morrison update). A link that joins two pieces is the only
// route between them, so a pair on its two sides is R(a, i) + 1 + R(j, b); every other pair is unchanged. A view's notes are usually in
// several pieces: solving in full there took minutes and locked the app. null only when there is nothing to link.
export function scorer(n, bars, hubs) {
  if (n < 2) return null;
  const comp = component(n, bars), row = new Int32Array(n).fill(-1), grounded = new Set(); let m = 0;
  for (let i = 0; i < n; i++) if (grounded.has(comp[i])) row[i] = m++; else grounded.add(comp[i]);
  const A = Array.from({ length: m }, (_, r) => { const line = new Float64Array(2 * m); line[m + r] = 1; return line; });
  for (const [i, j] of bars) { const a = row[i], b = row[j]; if (a >= 0) A[a][a]++; if (b >= 0) A[b][b]++; if (a >= 0 && b >= 0) { A[a][b]--; A[b][a]--; } }
  for (let c = 0; c < m; c++) {
    let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; const d = A[c][c];
    for (let k = c; k < 2 * m; k++) A[c][k] /= d;
    for (let r = 0; r < m; r++) { if (r === c || !A[r][c]) continue; const f = A[r][c]; for (let k = c; k < 2 * m; k++) A[r][k] -= f * A[c][k]; }
  }
  const G = (a, b) => (row[a] < 0 || row[b] < 0 ? 0 : A[row[a]][m + row[b]]), R = (a, b) => G(a, a) + G(b, b) - 2 * G(a, b);
  const pairs = []; for (let a = 0; a < hubs.length; a++) for (let b = a + 1; b < hubs.length; b++) pairs.push([hubs[a], hubs[b]]);
  const apart = (a, b) => comp[a] !== comp[b], now = (a, b) => (apart(a, b) ? n : R(a, b));
  const mean = f => (pairs.length ? pairs.reduce((s, [a, b]) => s + f(a, b), 0) / pairs.length : 0);
  const base = mean(now);
  return {
    base,
    after: ([i, j]) => {
      if (apart(i, j)) return mean((a, b) => (comp[a] === comp[i] && comp[b] === comp[j] ? R(a, i) + 1 + R(j, b)
        : comp[a] === comp[j] && comp[b] === comp[i] ? R(a, j) + 1 + R(i, b) : now(a, b)));
      if (!pairs.length) return 0;
      // d is v(a) - v(b) with v(h) = G(h, i) - G(h, j), and d^2 summed over every pair of k hubs is k * sum(v^2) - sum(v)^2: one pass over the hubs, not one per pair
      let k = 0, sum = 0, squares = 0;
      for (const h of hubs) { if (comp[h] !== comp[i]) continue; const v = G(h, i) - G(h, j); k++; sum += v; squares += v * v; }
      return base - (k * squares - sum * sum) / (1 + R(i, j)) / pairs.length;
    },
  };
}

const key = (i, j) => (i < j ? i + "," + j : j + "," + i);

// A random link between two notes that are not linked yet (null when the vault is complete). Nodes in `skip` are never an end:
// the rival of a suggested link is a link a person could add, so it is drawn from the same pool as the candidates.
export function randomNonEdge(n, taken, rand, skip = null) {
  const free = (i, j) => i !== j && !taken.has(key(i, j)) && !(skip && (skip.has(i) || skip.has(j)));
  for (let t = 0; t < 200; t++) { const i = Math.floor(rand() * n), j = Math.floor(rand() * n); if (free(i, j)) return [i, j]; }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (free(i, j)) return [i, j];
  return null;
}

// Gain of adding `link`, and how often a random link does at least as well (p, with the +1 so it is never 0).
export function testAdd(n, bars, hubs, link, { shuffles = 50, seed = 1, fast, skip = null } = {}) {
  const sc = fast === undefined ? scorer(n, bars, hubs) : fast;
  const base = sc ? sc.base : score(n, bars, hubs), after = l => (sc ? sc.after(l) : score(n, [...bars, l], hubs));
  const taken = new Set(bars.map(([i, j]) => key(i, j)));
  const out = skip && skip.length ? new Set(skip) : null;
  if (link[0] === link[1] || taken.has(key(link[0], link[1])) || (out && (out.has(link[0]) || out.has(link[1])))) return { gain: 0, p: 1, valid: false };
  const gain = base - after(link), rand = rng(seed);
  let count = 0;
  const others = new Set(taken); others.add(key(link[0], link[1]));   // the link under test is not its own rival
  for (let s = 0; s < shuffles; s++) {
    const r = randomNonEdge(n, others, rand, out); if (!r) break;
    if (base - after(r) >= gain) count++;
  }
  return { gain, p: (1 + count) / (1 + shuffles), valid: true };
}

// Candidate links, best first: only those that beat the null model (p < alpha) and gain at least minGain.
export function rank(n, bars, hubs, candidates, { shuffles = 50, seed = 1, alpha = 0.05, minGain = 1e-3, skip = null } = {}) {
  const fast = scorer(n, bars, hubs);
  return candidates.map(link => ({ link, ...testAdd(n, bars, hubs, link, { shuffles, seed, fast, skip }) }))
    .filter(r => r.valid && r.p < alpha && r.gain >= minGain).sort((a, b) => b.gain - a.gain || a.p - b.p);
}

// Candidate links to try: every unlinked pair, or a seeded sample of `max` of them when there are more. Nodes in `skip`
// (generated notes, such as hubs, that a person does not link by hand) are never an end of a candidate.
export function candidates(n, bars, { max = 200, seed = 1, skip = null } = {}) {
  const taken = new Set(bars.map(([i, j]) => key(i, j))), all = [], out = new Set(skip || []);
  for (let i = 0; i < n; i++) if (!out.has(i)) for (let j = i + 1; j < n; j++) if (!out.has(j) && !taken.has(key(i, j))) all.push([i, j]);
  if (all.length <= max) return all;
  const rand = rng(seed);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, max).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

// The greedy loop: take the best link that beats the null model, add it, and look again, up to `steps` links.
// It stops early when nothing left beats the null model (the honest answer is then "no more links help").
export function simulate(n, bars, hubs, { steps = 5, max = 200, shuffles = 50, seed = 1, alpha = 0.05, minGain = 1e-3, skip = null } = {}) {
  let cur = bars.map(([i, j]) => [i, j]); const out = [], start = score(n, cur, hubs);
  for (let s = 0; s < steps; s++) {
    const best = rank(n, cur, hubs, candidates(n, cur, { max, seed: seed + s, skip }), { shuffles, seed: seed + s, alpha, minGain, skip })[0];
    if (!best) break;
    cur = [...cur, best.link]; out.push(best);
  }
  return { added: out, before: start, after: score(n, cur, hubs) };
}
