// engine.js - the analysis: topics, mentions, gaps, maps, reports. It runs on Obsidian's index on every device, with nothing
// else to install; the slow parts run in a worker.
//
// Graphs are plain objects {node: {neighbour: weight}} in a fixed key order, so floating-point sums and ties come out the same
// on every run and every device. It was moved from a Python analysis, whose results it matched on a real vault before that was
// retired (git history: analysis/), which is why it keeps Python's string order, random numbers and rounding.
const VGEngineMake = () => {
  // Python's string order (code points); JS compares UTF-16 units, which differs only around surrogate pairs
  const SURR = /[\uD800-\uDFFF]/;
  const pyCmp = (a, b) => { if (a === b) return 0;
    if (!SURR.test(a) && !SURR.test(b)) return a < b ? -1 : 1;
    const A = Array.from(a, c => c.codePointAt(0)), B = Array.from(b, c => c.codePointAt(0));
    for (let i = 0; i < Math.min(A.length, B.length); i++) if (A[i] !== B[i]) return A[i] - B[i];
    return A.length - B.length; };
  const sorted = xs => [...xs].sort((a, b) => pyCmp(String(a), String(b)));

  // Python's random.Random(seed) for a non-negative int seed below 2^32, and its shuffle: the same Mersenne Twister
  // (init_by_array, genrand_uint32) and the same draws (getrandbits, _randbelow), so Louvain visits nodes in the same order
  function pyRandom(seed) {
    const N = 624, mt = new Uint32Array(N); let mti = N + 1;
    const initGenrand = s => { mt[0] = s >>> 0; for (mti = 1; mti < N; mti++) { const p = mt[mti - 1] ^ (mt[mti - 1] >>> 30); mt[mti] = (Math.imul(1812433253, p) + mti) >>> 0; } };
    const key = [seed >>> 0];
    initGenrand(19650218);
    let i = 1, j = 0;
    for (let k = Math.max(N, key.length); k; k--) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(p, 1664525)) + key[j] + j) >>> 0;
      i++; j++; if (i >= N) { mt[0] = mt[N - 1]; i = 1; } if (j >= key.length) j = 0;
    }
    for (let k = N - 1; k; k--) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(p, 1566083941)) - i) >>> 0;
      i++; if (i >= N) { mt[0] = mt[N - 1]; i = 1; }
    }
    mt[0] = 0x80000000;
    const uint32 = () => {
      if (mti >= N) {
        for (let kk = 0; kk < N; kk++) { const y = (mt[kk] & 0x80000000) | (mt[(kk + 1) % N] & 0x7fffffff); mt[kk] = mt[(kk + 397) % N] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
        mti = 0;
      }
      let y = mt[mti++];
      y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
      return y >>> 0;
    };
    const getrandbits = k => uint32() >>> (32 - k);   // k <= 32
    const randbelow = n => { const k = 32 - Math.clz32(n); let r = getrandbits(k); while (r >= n) r = getrandbits(k); return r; };
    return {
      uint32, getrandbits, randbelow,
      shuffle(x) { for (let i = x.length - 1; i > 0; i--) { const j = randbelow(i + 1); [x[i], x[j]] = [x[j], x[i]]; } return x; },
    };
  }

  // ---- topics
  // Louvain modularity clustering (weighted, undirected): node -> community number
  function louvain(adj, seed = 7) {
    const rng = pyRandom(seed);
    let graph = new Map(sorted(Object.keys(adj)).map(n => [n, new Map(sorted(Object.keys(adj[n])).map(t => [t, adj[n][t]]))]));
    let membership = new Map([...graph.keys()].map(n => [n, n]));
    for (;;) {
      const [comm, moved] = louvainLevel(graph, rng);
      if (!moved) break;
      membership = new Map([...membership].map(([n, s]) => [n, comm.get(s)]));
      const agg = new Map();
      for (const [u, nbrs] of graph) for (const [v, w] of nbrs) {
        const cu = comm.get(u), cv = comm.get(v);
        if (!agg.has(cu)) agg.set(cu, new Map());
        const row = agg.get(cu); row.set(cv, (row.get(cv) || 0) + w);
      }
      graph = agg;
      for (const c of new Set(comm.values())) if (!graph.has(c)) graph.set(c, new Map());
    }
    const ids = new Map(sorted(new Set(membership.values())).map((c, i) => [c, i]));
    return Object.fromEntries([...membership].map(([n, c]) => [n, ids.get(c)]));
  }
  function louvainLevel(graph, rng) {
    const k = new Map(), comm = new Map();
    for (const [u, nb] of graph) { let s = 0; for (const w of nb.values()) s += w; k.set(u, s); comm.set(u, u); }
    let m2 = 0; for (const v of k.values()) m2 += v;
    const tot = new Map(k);
    if (m2 === 0) return [comm, false];
    let movedAny = false, improved = true;
    const nodes = sorted(graph.keys());
    while (improved) {
      improved = false;
      rng.shuffle(nodes);
      for (const u of nodes) {
        const cu = comm.get(u), wTo = new Map(), ku = k.get(u);
        for (const [v, w] of graph.get(u)) if (v !== u) { const c = comm.get(v); wTo.set(c, (wTo.get(c) || 0) + w); }
        tot.set(cu, tot.get(cu) - ku);
        let best = cu, bestGain = (wTo.get(cu) || 0) - tot.get(cu) * ku / m2;
        for (const [c, w] of wTo) { const gain = w - tot.get(c) * ku / m2; if (gain > bestGain + 1e-12) { best = c; bestGain = gain; } }
        tot.set(best, tot.get(best) + ku);
        if (best !== cu) { comm.set(u, best); improved = movedAny = true; }
      }
    }
    return [comm, movedAny];
  }
  // Louvain leaves fragments of 3-5 notes; each joins the topic it is most tied to when that tie is at least `share` of
  // all its ties (and that topic is no smaller), else it stays a topic of its own
  function absorbSmall(comm0, g, small = 6, share = 0.25) {
    const comm = new Map(Object.entries(comm0));
    for (let round = 0; round < 3; round++) {
      const size = new Map(); for (const c of comm.values()) size.set(c, (size.get(c) || 0) + 1);
      let changed = false;
      const order = [...size].filter(([, n]) => n < small).map(([c]) => c).sort((a, b) => size.get(a) - size.get(b) || a - b);
      for (const c of order) {
        const ms = [...comm].filter(([, x]) => x === c).map(([r]) => r);
        if (!ms.length) continue;
        const ties = new Map(); let total = 0;
        for (const r of ms) for (const [t, w] of Object.entries(g[r] || {})) { total += w; const ct = comm.has(t) ? comm.get(t) : c; if (ct !== c) ties.set(ct, (ties.get(ct) || 0) + w); }
        if (ties.size && total) {
          let best = null, bw = -Infinity;
          for (const [x, w] of ties) if (w > bw || (w === bw && x < best)) { best = x; bw = w; }   // max by (weight, -id)
          if (bw / total >= share && size.get(best) >= size.get(c)) {
            for (const r of ms) comm.set(r, best);
            size.set(best, size.get(best) + size.get(c)); size.set(c, 0); changed = true;
          }
        }
      }
      if (!changed) break;
    }
    return Object.fromEntries(comm);
  }

  // ---- influence: Brandes betweenness on the unweighted link graph, normalised. Notes are numbered once and the walk keeps
  // its counts in number arrays: looking every note up by its path at every step took nine times as long.
  function betweenness(adj) {
    const nodes = Object.keys(adj), n = nodes.length, at = new Map(nodes.map((v, i) => [v, i]));
    const near = nodes.map(v => Object.keys(adj[v]).map(w => at.get(w)).filter(w => w !== undefined));
    const bc = new Float64Array(n), sigma = new Float64Array(n), delta = new Float64Array(n), dist = new Int32Array(n), order = new Int32Array(n), preds = nodes.map(() => []);
    for (let s = 0; s < n; s++) {
      sigma.fill(0); delta.fill(0); dist.fill(-1); for (const p of preds) p.length = 0;
      sigma[s] = 1; dist[s] = 0; order[0] = s;
      let head = 0, count = 1;
      while (head < count) {
        const v = order[head++];
        for (const w of near[v]) {
          if (dist[w] < 0) { dist[w] = dist[v] + 1; order[count++] = w; }
          if (dist[w] === dist[v] + 1) { sigma[w] += sigma[v]; preds[w].push(v); }
        }
      }
      while (count > 1) {   // farthest first, back to the start, which earns nothing from its own walk
        const w = order[--count];
        for (const v of preds[w]) delta[v] += sigma[v] / sigma[w] * (1 + delta[w]);
        bc[w] += delta[w];
      }
    }
    const scale = n > 2 ? 1 / ((n - 1) * (n - 2)) : 1;
    return Object.fromEntries(nodes.map((v, i) => [v, bc[i] * scale]));
  }

  // ---- sums: math.fsum (Shewchuk's exact partials, then one correctly rounded result), and dot products with it.
  // Python's math.sumprod gives this same correctly rounded sum for float32 vectors (checked on 20,000 pairs of this
  // vault's embeddings), so meaning scores match to the last bit.
  function fsum(xs) {
    const partials = [];
    for (let x of xs) {
      let i = 0;
      for (let y of partials) {
        if (Math.abs(x) < Math.abs(y)) [x, y] = [y, x];
        const hi = x + y, lo = y - (hi - x);
        if (lo) partials[i++] = lo;
        x = hi;
      }
      partials.length = i; partials.push(x);
    }
    let n = partials.length, hi = 0, lo = 0;
    if (n > 0) {
      hi = partials[--n];
      while (n > 0) { const x = hi, y = partials[--n]; hi = x + y; const yr = hi - x; lo = y - yr; if (lo !== 0) break; }
      if (n > 0 && ((lo < 0 && partials[n - 1] < 0) || (lo > 0 && partials[n - 1] > 0))) { const y = lo * 2, x = hi + y, yr = x - hi; if (y === yr) hi = x; }
    }
    return hi;
  }
  // two notes' closeness: word lists (a Map, wordVectors) or an index's vectors
  const dot = (a, b) => { if (a instanceof Map) { let s = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a]; for (const [k, v] of x) { const w = y.get(k); if (w) s += v * w; } return s; } const p = new Array(a.length); for (let i = 0; i < a.length; i++) p[i] = a[i] * b[i]; return fsum(p); };

  // ---- note names: Python's \d is any Unicode digit, so \p{Nd} here
  const stemOf = r => { const base = VGShared.baseOf(r), i = base.lastIndexOf("."); return i > 0 ? base.slice(0, i) : base; };
  const DATED = /\p{Nd}{4}-\p{Nd}{2}(-\p{Nd}{2})?/u, DATED_G = /\p{Nd}{4}-\p{Nd}{2}(-\p{Nd}{2})?/gu, SERIES_G = /[\p{Nd}\s_\-–—()]+/gu;
  // the series a dated note belongs to: what its title says before the date ("Transaction Updates 2026-05-05" ->
  // "transaction updates"; "Release Notes 2025-04-29 - Draft" -> "release notes"), else its title without dates; "" when undated
  const seriesKey = r => { const name = stemOf(r), m = name.match(DATED); if (!m) return "";
    const lead = name.slice(0, m.index).replace(SERIES_G, " ").trim().toLowerCase();
    return lead || name.replace(DATED_G, " ").replace(SERIES_G, " ").trim().toLowerCase(); };

  // ---- embeddings: the Smart Connections plugin's index, if it has one.
  // *.ajson files are append-only logs of `"<key>": {...},` lines (the last one wins; null = deleted). Each source's
  // embedding.default.<file>.file_i is a slot in the binary file <file>: float32 vectors of the model's dims.
  function parseAjson(text) {
    const out = new Map();
    for (const raw of String(text).split("\n")) {
      const line = raw.trim().replace(/,$/, ""); if (!line) continue;
      try { const o = JSON.parse("{" + line + "}"), k = Object.keys(o); if (k.length) out.set(k[k.length - 1], o[k[k.length - 1]]); } catch (e) { /* a torn line */ }
    }
    return out;
  }
  // files: { sources: smart_sources.ajson text, models: embedding_models.ajson text, blob(name) -> Uint8Array | null };
  // notes: the paths to keep. Returns Map path -> Float64Array (the float32 values), in the log's order.
  function embeddings(files, notes) {
    const want = notes instanceof Set ? notes : new Set(notes), vectors = new Map();
    if (!files || files.sources == null || files.models == null) return vectors;
    const dims = new Set([...parseAjson(files.models).values()].filter(m => m && m.dims).map(m => m.dims));
    if (dims.size !== 1) return vectors;   // several models: which file is whose can't be told
    const d = [...dims][0], blobs = new Map();
    for (const value of parseAjson(files.sources).values()) {
      if (!(value && want.has(value.path))) continue;
      const refs = ((value.embedding || {}).default) || {};
      for (const [file, ref] of Object.entries(refs)) {
        if (!(ref && typeof ref === "object" && "file_i" in ref) || /[\/\\]/.test(file)) continue;
        if (!blobs.has(file)) blobs.set(file, files.blob(file) || new Uint8Array(0));
        const b = blobs.get(file), at = ref.file_i * d * 4;
        if (at + d * 4 > b.length) continue;   // a slot past the end: written after the file was read
        const view = new DataView(b.buffer, b.byteOffset + at, d * 4), v = new Float64Array(d);
        for (let i = 0; i < d; i++) v[i] = view.getFloat32(i * 4, true);
        vectors.set(value.path, v);
      }
    }
    return vectors;
  }
  // each note's k nearest in meaning: [[score, path]] best first, ties by the larger path (heapq.nlargest on tuples).
  // sameName false leaves out same-name copies (the similar-notes report).
  function topNeighbours(vectors, k, sameName = true) {
    const paths = sorted(vectors.keys()), scores = new Map(paths.map(p => [p, []]));
    if (paths.length && vectors.get(paths[0]) instanceof Map) {
      const has = new Map(); paths.forEach((p, i) => { for (const w of vectors.get(p).keys()) { if (!has.has(w)) has.set(w, []); has.get(w).push(i); } });
      paths.forEach((p, i) => { const sum = new Map(), vp = vectors.get(p); for (const [w, x] of vp) for (const j of has.get(w)) if (j > i) sum.set(j, (sum.get(j) || 0) + x * vectors.get(paths[j]).get(w));
        for (const [j, d] of sum) { const q = paths[j]; scores.get(p).push([d, q]); scores.get(q).push([d, p]); } });
      return nearestOf(scores, k, sameName);
    }
    for (let i = 0; i < paths.length; i++) { const p = paths[i], vp = vectors.get(p), sp = scores.get(p);
      for (let j = i + 1; j < paths.length; j++) { const q = paths[j], d = dot(vp, vectors.get(q)); sp.push([d, q]); scores.get(q).push([d, p]); } }
    return nearestOf(scores, k, sameName);
  }
  function nearestOf(scores, k, sameName) {
    const low = p => stemOf(p).toLowerCase(), out = new Map();
    for (const [p, list] of scores) out.set(p, list.filter(x => sameName || low(x[1]) !== low(p)).sort((a, b) => b[0] - a[0] || pyCmp(b[1], a[1])).slice(0, k));
    return out;
  }

  // ---- the graph topics are found in: links, plus weaker ties links miss: consecutive
  // notes of a dated series, mutual nearest-in-meaning notes, and each note's two closest notes in the same folder
  const SERIES_W = 1.0, SEMANTIC_W = 0.45, FOLDER_W = 0.3, FOLDER_MAX = 60, SEMANTIC_TOP_K = 5;
  function cohesionGraph(graph, knowledge, vectors) {
    const g = new Map(), row = a => { if (!g.has(a)) g.set(a, new Map()); return g.get(a); };
    for (const [r, nbrs] of Object.entries(graph)) for (const [t, w] of Object.entries(nbrs)) { const m = row(r); m.set(t, (m.get(t) || 0) + w); }
    const tie = (a, b, w) => { if (a === b) return; const ma = row(a), mb = row(b); ma.set(b, (ma.get(b) || 0) + w); mb.set(a, (mb.get(a) || 0) + w); };
    const series = new Map();
    for (const r of knowledge) { const key = seriesKey(r); if (key) { if (!series.has(key)) series.set(key, []); series.get(key).push([stemOf(r).match(DATED)[0], r]); } }
    for (const members of series.values()) if (members.length >= 2) {
      members.sort((a, b) => pyCmp(a[0], b[0]) || pyCmp(a[1], b[1]));
      for (let i = 1; i < members.length; i++) tie(members[i - 1][1], members[i][1], SERIES_W);
    }
    if (vectors && vectors.size) {
      const top = topNeighbours(vectors, SEMANTIC_TOP_K);
      for (const [p, near] of top) for (const [, q] of near) if (pyCmp(p, q) < 0 && (top.get(q) || []).some(([, q2]) => q2 === p)) tie(p, q, SEMANTIC_W);
      const folders = new Map();
      for (const r of vectors.keys()) if (r.split("/").slice(1).join("/").includes("/")) { const f = r.slice(0, r.lastIndexOf("/")); if (!folders.has(f)) folders.set(f, []); folders.get(f).push(r); }
      for (const ms of folders.values()) {
        if (ms.length < 3 || ms.length > FOLDER_MAX) continue;
        const inF = new Set(ms);
        for (const p of ms) {
          const near = top.get(p) || [];
          near.filter(([, q]) => inF.has(q)).sort((a, b) => b[0] - a[0] || pyCmp(b[1], a[1])).slice(0, 2).forEach(([, q]) => tie(p, q, FOLDER_W));
          if (!near.some(([, q]) => inF.has(q))) {   // nothing close enough: its nearest folder-mate
            let best = null, bd = -Infinity;
            for (const q of ms) { if (q === p) continue; const d = dot(vectors.get(p), vectors.get(q)); if (d > bd) { best = q; bd = d; } }
            tie(p, best, FOLDER_W);
          }
        }
      }
    }
    const out = {};
    for (const r of sorted(g.keys())) { const nb = g.get(r); if (!nb.size) continue; out[r] = {}; for (const t of sorted(nb.keys())) out[r][t] = nb.get(t); }
    return out;
  }

  // ---- the notes topics are found among, and their links
  // notes: [{ path, tags }] (tags as frontmatterTags gives them); links: { path: [resolved .md targets] };
  // o: { kind(path, tags) (VGRules.noteKind), isHub(path, tags), joinsWhenLinked(path, tags) } from this vault's rules.
  // Not daily notes, skipped folders, people or hubs; an inbox note joins once a topic note links to it; catch-all
  // task lists (30+ links, half of them to notes that link nowhere else) are dropped like hubs.
  // -> { knowledge: [paths], hubs: [paths], graph: {path: {path: links}} (linked notes only, in order) }
  const CATCHALL_MIN_LINKS = 30;
  function topicGraph(notes, links, o) {
    const tagsOf = new Map(notes.map(n => [n.path, n.tags || []]));
    const knowledge = new Set(), hubs = new Set();
    for (const { path } of notes) {
      const kind = o.kind(path, tagsOf.get(path));
      if (kind === "note") knowledge.add(path); else if (kind === "hub") hubs.add(path);
    }
    for (const r of [...knowledge]) for (const t of links[r] || []) {
      if (knowledge.has(t) || !tagsOf.has(t)) continue;
      const tags = tagsOf.get(t);
      if (o.joinsWhenLinked(t, tags) && !o.isHub(t, tags)) knowledge.add(t);
    }
    const adj = new Map([...knowledge].map(r => [r, new Map()]));
    for (const { path: r } of notes) {
      if (!knowledge.has(r)) continue;
      for (const t of new Set(links[r] || [])) if (knowledge.has(t) && t !== r) { bump(adj.get(r), t); bump(adj.get(t), r); }
    }
    const catchalls = [...knowledge].filter(r => adj.get(r).size >= CATCHALL_MIN_LINKS && [...adj.get(r).keys()].filter(t => adj.get(t).size === 1).length >= 0.5 * adj.get(r).size);
    for (const r of catchalls) { for (const t of adj.get(r).keys()) adj.get(t).delete(r); adj.delete(r); knowledge.delete(r); hubs.add(r); }
    const linked = sorted([...knowledge].filter(r => adj.get(r).size)), graph = {};
    const inLinked = new Set(linked);
    for (const r of linked) { graph[r] = {}; for (const t of sorted(adj.get(r).keys())) if (inLinked.has(t)) graph[r][t] = adj.get(r).get(t); }
    return { knowledge: sorted(knowledge), hubs: sorted(hubs), graph };
  }
  // notes linked to but never written: unresolved: { path: { target: links } } (Obsidian's
  // unresolvedLinks); notes: the topic notes. Ranked by how many topic notes link each, the 40 most linked.
  const ATTACHMENT = /\.(png|jpe?g|gif|svg|webp|bmp|pdf|mp4|mov|mp3|csv|xlsx?|docx?|pptx?|zip|canvas|excalidraw)$/i;
  const PLACEHOLDER = /^(resource|link|note|page|item|example|placeholder)\s*\d*$|['",]/i, FILENAME_BAD = /[\\/:*?"<>|#^[\]]/;
  function wantedNotes(unresolved, notes, max = 40) {
    const inNotes = new Set(notes), refs = new Map(), spell = new Map();
    for (const [src, targets] of Object.entries(unresolved || {})) {
      if (!inNotes.has(src)) continue;
      for (const raw of Object.keys(targets)) {
        const name = VGShared.baseOf(raw.replace(/\\$/, "")).trim(), k = name.toLowerCase();
        if (!(name.length > 2 && name.length < 120) || PLACEHOLDER.test(name) || ATTACHMENT.test(name)) continue;
        if (!refs.has(k)) { refs.set(k, new Set()); spell.set(k, new Map()); }
        refs.get(k).add(src); bump(spell.get(k), name);
      }
    }
    return [...refs].sort((a, b) => b[1].size - a[1].size || pyCmp(a[0], b[0])).slice(0, max).map(([k, rs]) => {
      const name = mostCommon(spell.get(k));
      return { id: `wanted:${k}`, name, refs: sorted(rs), creatable: !FILENAME_BAD.test(name) };
    });
  }
  // Notes that many of the same notes link to but that don't link each other: a pair worth linking in any vault, from
  // its own links (co-mentions need daily notes). nb: Map note -> Set of linked notes.
  // Scored by how much of both notes' links they share (shared / sqrt(links a * links b)), so two busy notes aren't
  // paired just for being busy; a note with more than `busy` links (a hub, a catch-all list) doesn't make pairs.
  // -> [{ a, b, n, score }] best first, n = notes linking both, at least `min`.
  function sharedPairs(nb, o = {}) {
    const min = o.min || 3, busy = o.busy || 60, max = o.max || 15, skip = o.skip || (() => false), shared = new Map();
    for (const ns of nb.values()) {
      if (ns.size < 2 || ns.size > busy) continue;
      const list = sorted(ns);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (nb.has(a) && nb.get(a).has(b)) continue;
        const k = a + "\u0000" + b; shared.set(k, (shared.get(k) || 0) + 1);
      }
    }
    const out = [];
    for (const [k, n] of shared) {
      if (n < min) continue;
      const [a, b] = k.split("\u0000");
      if (skip(a, b)) continue;
      out.push({ a, b, n, score: n / Math.sqrt((nb.get(a) || new Set()).size * (nb.get(b) || new Set()).size || 1) });
    }
    return out.sort((x, y) => y.score - x.score || y.n - x.n || pyCmp(x.a, y.a) || pyCmp(x.b, y.b)).slice(0, max);
  }
  // a note's topic tags from its frontmatter, as the analysis reads them: lower case, without periodic ones
  const frontmatterTags = fm => { let t = fm && typeof fm === "object" ? fm.tags : null; if (typeof t === "string") t = [t]; if (!Array.isArray(t)) return [];
    return [...new Set(t.filter(x => x).map(x => String(x).trim().replace(/^#/, "").toLowerCase()).filter(x => !x.endsWith("/standup") && x !== "daily"))]; };   // Obsidian's index gives a few with the # on
  // the tags the graph data carries: every status/ and type/ tag (the shared rules read them), plus up to six others
  const nodeTags = tags => { const rule = sorted(tags.filter(t => t.startsWith("status/") || t.startsWith("type/"))), other = sorted(tags.filter(t => !rule.includes(t))); return [...rule, ...other.slice(0, 6)]; };

  // ---- topic names
  // Python counts characters by code point (slices, len); these helpers do the same
  const cps = t => Array.from(String(t)), cpLen = t => cps(t).length, cpSlice = (t, a, b) => cps(t).slice(a, b).join("");
  const isUpperIn = t => /\p{Lu}/u.test(t);
  const capitalize = t => { const c = cps(t); return c.length ? c[0].toUpperCase() + c.slice(1).join("").toLowerCase() : ""; };
  const titleCase = t => { let out = "", prev = false; for (const ch of cps(t)) { const cased = ch.toLowerCase() !== ch.toUpperCase(); out += cased ? (prev ? ch.toLowerCase() : ch.toUpperCase()) : ch; prev = cased; } return out; };   // str.title()
  const stripChars = (t, set) => { const c = cps(t); let a = 0, b = c.length; while (a < b && set.includes(c[a])) a++; while (b > a && set.includes(c[b - 1])) b--; return c.slice(a, b).join(""); };
  // Counter.most_common(1)[0][0]: the highest count, the first counted on a tie
  const mostCommon = m => { let best = null, bn = -Infinity; for (const [k, n] of m) if (n > bn) { best = k; bn = n; } return best; };
  const bump = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
  const wordStem = w => (w.length > 4 ? w.toLowerCase().replace(/s+$/, "") : w.toLowerCase());
  const TITLE_STOP = new Set(("the and for with from into how to of in on a an vs via notes note context overview guide process documentation draft new old final complete part pages page md readme " +
    "fix address investigate create update updates issue issues add bug").split(" "));
  const TEXT_STOP = new Set([...TITLE_STOP, ...(`this that these those there their them they then than when where which while what who will would should could can cannot not are was were been being have has had does did doing done also just only
    very more most some such each other into onto over under after before about above below between through during all any both few many much own same your you our its it's we he she his her him use used using uses make made
    one two three first second next last need needs needed get gets got set sets via per out off yes no now see like well back way new add added adding remove removed check checked work worked working run runs running
    file files table column value values data type name names list item items step steps note notes page link links section example time date today yesterday tomorrow week status todo task tasks http https www com`).split(/\s+/)]);
  const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n/, WORD = /[A-Za-z][A-Za-z0-9]{2,}/g;
  // a note body's content words, in the order they appear (no frontmatter, code, links or URLs; the first 6000 characters)
  function noteWords(text) {
    const body = cpSlice(String(text).replace(FRONTMATTER, ""), 0, 6000).replace(/```[\s\S]*?```|`[^`]*`|\[\[[^\]]*\]\]|\]\([^)]*\)|https?:\/\/\S+/g, " ");
    return [...new Set((body.match(WORD) || []).filter(w => !TEXT_STOP.has(w.toLowerCase())))];
  }
  // 2-3 words per topic, frequent in its notes and rare in the others' (tf-idf): title words weigh 3, a body word
  // counts when it's in several of the topic's notes (2+ and 15%+). Shown in the notes' own spelling (EC2, RTI, Odoo).
  function topicWords(clusters, raw) {
    const spelling = new Map(), words = [];
    const spell = (st, tok) => { if (!spelling.has(st)) spelling.set(st, new Map()); bump(spelling.get(st), tok); };
    for (const m of clusters) {
      const titleC = new Map(), bodyC = new Map();
      for (const r of m) {
        const title = [...new Set((stemOf(r).match(WORD) || []).filter(t => !TITLE_STOP.has(wordStem(t))))];
        const body = (raw && raw[r] != null ? noteWords(raw[r]) : []).filter(t => !TEXT_STOP.has(wordStem(t)) && !TEXT_STOP.has(t.toLowerCase()));
        for (const t of title) { bump(titleC, wordStem(t)); spell(wordStem(t), t); }
        for (const st of new Set(body.map(wordStem))) bump(bodyC, st);
        for (const t of body) spell(wordStem(t), t);
      }
      const floor = Math.max(2, 0.15 * m.length), c = new Map([...titleC].map(([w, n]) => [w, 3 * n]));
      for (const [w, n] of bodyC) if (n >= floor) bump(c, w, n);
      words.push(c);
    }
    const df = new Map(); words.forEach(c => c.forEach((_, w) => bump(df, w)));
    return words.map(c => {
      const score = w => -(c.get(w) * Math.log((1 + words.length) / df.get(w)));
      const shown = [...c.keys()].sort((a, b) => score(a) - score(b) || pyCmp(a, b)).slice(0, 3).map(w => mostCommon(spelling.get(w)));
      return shown.map(t => (isUpperIn(t) ? t : capitalize(t))).join(" · ") || "(untitled)";
    });
  }
  const NAME_LEAD = /^(?:[^\p{L}\p{N}_]|\p{Nd}|_)+/u, PHRASE_STOP = new Set("the and for with from into how to of in on a an vs via md readme context draft final copy".split(" "));
  // a title as a phrase source: no dates, brackets, "- Context", leading numbering; dashes inside words become spaces
  // "... Part VI - The Greatest Generation": one part of a whole; the whole's name is what comes before
  const PART = /\s+(?:Part|Pt\.?)\s+(?:[IVXL]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b.*$/i;
  const cleanTitle = r => {
    let t = stemOf(r).replace(PART, "").replace(DATED_G, " ").replace(/\(.*?\)|\s-\s*Context$|\s+Context$/g, " ").replace(/(?<=[\p{L}\p{N}_])[-_](?=[\p{L}\p{N}_])/gu, " ");
    return stripChars(t.replace(NAME_LEAD, "").replace(/\s+/g, " "), [" ", "-", "—", "_", "·", ","]);
  };
  // names people would give: the phrase most of a topic's titles share, else its most central note's title; two
  // topics never share a name (the second gets its top keyword added)
  function readableNames(clusters, keywords, core) {
    const gramsOf = clusters.map(m => {
      const g = new Map();
      for (const r of m) {
        const toks = cleanTitle(r).match(/[A-Za-z][A-Za-z0-9&+.]*/g) || [], seen = new Set();
        for (const n of [3, 2, 1]) for (let i = 0; i + n <= toks.length; i++) {
          const ph = toks.slice(i, i + n);
          if (PHRASE_STOP.has(ph[0].toLowerCase()) || PHRASE_STOP.has(ph[n - 1].toLowerCase()) || (n === 1 && (ph[0].length < 3 || TITLE_STOP.has(wordStem(ph[0]))))) continue;
          const key = ph.map(wordStem).join(" ");
          if (!seen.has(key)) { seen.add(key); if (!g.has(key)) g.set(key, new Map()); bump(g.get(key), ph.join(" ")); }
        }
      }
      return g;
    });
    const total = sp => [...sp.values()].reduce((a, b) => a + b, 0), df = new Map();
    gramsOf.forEach(g => g.forEach((sp, k) => { if (total(sp) >= 2) bump(df, k); }));
    const names = clusters.map((m, ci) => {
      const g = gramsOf[ci], kw = keywords[ci], cr = core[ci];
      let best = null, bs = 0;
      for (const [key, sp] of g) {
        const cov = total(sp) / m.length;
        if (total(sp) < 2 || cov < 0.25) continue;
        const score = cov * (1 + 0.35 * (key.split(" ").length - 1)) / (1 + 0.5 * Math.max(0, (df.get(key) || 0) - 1));   // longer and distinctive wins
        if (score > bs) { best = mostCommon(sp); bs = score; }
      }
      let name;
      if (best) {
        name = isUpperIn(best) ? best : titleCase(best);
        if (!name.includes(" ")) { const extra = kw.split(" · ").find(w => wordStem(w) !== wordStem(name) && !name.toLowerCase().includes(w.toLowerCase())); if (extra) name = `${name} · ${extra}`; }
      } else {
        name = cr.length ? cleanTitle(cr[0]) : kw.split(" · ")[0];
        if (cpLen(name) > 34) { const cut = cpSlice(name, 0, 33), i = cut.lastIndexOf(" "); name = (i >= 0 ? cut.slice(0, i) : cut) + "…"; }
      }
      return name || kw;
    });
    const taken = new Map();
    names.forEach((n, i) => { bump(taken, n.toLowerCase()); if (taken.get(n.toLowerCase()) > 1) { const extra = keywords[i].split(" · ").find(w => !n.toLowerCase().includes(w.toLowerCase())); names[i] = `${n} · ${extra != null ? extra : String(i)}`; } });
    return names;
  }
  // a topic's stack: the technology (else project) tag most of its notes carry and few other topics do
  // s: the rules file's "stack" block (VGRules.RULES.stack): skip (tag words too broad to name a topic), words (how a
  // tag word is spelled in a name: "aws" -> "AWS"), platforms (project tags that name a platform, not a piece of work)
  const STACK_MIN_SHARE = { "technology/": 0.2, "project/": 0.3 };   // technology tags are sparser, and name a stack better
  const stackName = (tag, words) => { const parts = tag.split("/").slice(1);
    if (parts[0] === "aws" && parts.length > 1) return "AWS " + (words[parts[1]] || parts[1].toUpperCase());
    const w = parts[parts.length - 1]; return words[w] || w.split("-").map(x => words[x] || capitalize(x)).join(" "); };
  function stacks(clusters, tags, s = {}) {
    const STACK_SKIP = new Set(s.skip || []), STACK_PLATFORMS = new Set(s.platforms || []), words = s.words || {};
    const kind = t => (t.startsWith("technology/") || STACK_PLATFORMS.has(t) ? "technology/" : "project/");
    const share = clusters.map(m => { const c = new Map();
      for (const r of m) for (const t of tags[r] || []) if ((t.startsWith("technology/") || t.startsWith("project/")) && !STACK_SKIP.has(VGShared.baseOf(t))) bump(c, t);
      return new Map([...c].map(([t, n]) => [t, n / m.length])); });
    const df = new Map(); share.forEach(sh => sh.forEach((v, t) => { if (v >= STACK_MIN_SHARE[kind(t)]) bump(df, t); }));
    return share.map(sh => {
      const best = [...sh].filter(([t, v]) => v >= STACK_MIN_SHARE[kind(t)] && (kind(t) === "technology/" || df.get(t) <= 3))
        .map(([t, v]) => [v + (kind(t) === "technology/" ? 0.25 : 0) + 0.1 * (t.split("/").length - 2), t]).sort((a, b) => b[0] - a[0] || pyCmp(b[1], a[1]));
      return best.length ? stackName(best[0][1], words) : "";
    });
  }
  const withStack = (name, stack) => (!stack || stack.split(" ").some(w => cpLen(w) > 2 && name.toLowerCase().includes(w.toLowerCase())) ? name : `${stack} · ${name}`);
  // a topic's most central notes (most links inside it), its main folder and its commonest tags (ties: by name)
  function label(members, adj, tags) {
    const inside = new Set(members), deg = new Map(members.map(r => [r, Object.entries(adj[r] || {}).reduce((s, [t, w]) => s + (inside.has(t) ? w : 0), 0)]));
    const folders = new Map(); members.forEach(r => bump(folders, (r.match(/\//g) || []).length >= 2 ? r.split("/").slice(0, 2).join("/") : r.split("/")[0]));
    const tc = new Map(); members.forEach(r => (tags[r] || []).forEach(t => bump(tc, t)));
    return { core: [...members].sort((a, b) => deg.get(b) - deg.get(a) || pyCmp(a, b)).slice(0, 4), folder: mostCommon(folders),
      tags: [...tc].sort((a, b) => b[1] - a[1] || pyCmp(a[0], b[0])).slice(0, 3).map(([t]) => t) };
  }
  // the topics: notes grouped by community, topics of fewer than minSize left out, each topic's notes in order and
  // the biggest topic first
  function topicsOf(comm, minSize = 3) {
    const by = new Map(); for (const [r, c] of Object.entries(comm)) { if (!by.has(c)) by.set(c, []); by.get(c).push(r); }
    return [...by.values()].filter(m => m.length >= minSize).map(m => sorted(m)).sort((a, b) => b.length - a.length || pyCmp(a[0], b[0]));
  }
  // keep each topic's id (and colour) across runs: match it to last run's topic with the most overlap (Jaccard 0.3+);
  // new topics get the smallest free ids, biggest first. prev: { id: [members] } from the last run.
  function stableIds(clusters, prev) {
    const sets = clusters.map(m => new Set(m)), pairs = [];
    sets.forEach((s, i) => Object.entries(prev || {}).forEach(([pid, pm]) => { const ps = new Set(pm); let both = 0; s.forEach(x => { if (ps.has(x)) both++; });
      pairs.push([both / (s.size + ps.size - both), i, Number(pid)]); }));
    pairs.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
    const out = clusters.map(() => null), taken = new Set();
    for (const [score, i, pid] of pairs) { if (score < 0.3) break; if (out[i] === null && !taken.has(pid)) { out[i] = pid; taken.add(pid); } }
    let next = 0; const free = () => { while (taken.has(next)) next++; return next++; };
    return out.map(o => (o !== null ? o : free()));
  }

  // ---- what notes and daily notes say, apart from topics's daily loop, text_twins and
  // similar_unlinked; vault_graph.dated_series, task_ages, note_quality and followthrough). No Obsidian in here: the
  // plugin gathers the text and links (notesJob's input) and this runs off the main thread.
  const unixLines = t => String(t).replace(/\r\n?/g, "\n");   // Python reads text with universal newlines
  const FM_BLOCK = /^---\n[\s\S]*?\n---\n/, PY_LINES = /\n|[\v\f\x1c-\x1e\x85\u2028\u2029]/;
  const bodyOf = t => unixLines(t).replace(FM_BLOCK, "");
  const LINK_OR_URL = /\[\[[^\]]*\]\]|\]\([^)]*\)/g, LINE_MARK = /^\s*(?:[-*+]\s*(?:\[.\]\s*)?|\d+[.)]\s*|#+\s*|>\s*)/u;
  const pyRound = (x, d) => { const p = 10 ** d; return Math.round((x + Number.EPSILON) * p) / p; };
  const cpTake = (t, n) => (String(t).length <= n ? String(t) : cpSlice(t, 0, n));
  const regexEscape = VGShared.escapeRegex;
  function contentLines(text) {
    const t = bodyOf(text).replace(/```[\s\S]*?```/g, "").replace(LINK_OR_URL, " "), out = new Set();
    for (const raw of t.split(PY_LINES)) {
      if (raw.trimStart().startsWith("|")) continue;   // standup story tables: carried forward, status edits only
      const line = raw.replace(LINE_MARK, "").trim().toLowerCase().replace(/\s+/g, " ");
      if (cpLen(line) >= 4) out.add(line);
    }
    return out;
  }
  // Plain-text mentions count too, but only on lines new since the last few dailies of the same kind, so carried-over
  // tasks and template text don't count again every day. A daily whose links repeat the previous one's is boilerplate.
  const CARRY_OVER_DAYS = 3;
  // a daily split into the units that are about one thing: each top-level list item with its nested lines, or each paragraph
  function blocksOf(text) {
    const t = bodyOf(text).replace(/```[\s\S]*?```/g, ""), blocks = []; let cur = [];
    const flush = () => { if (cur.length) { blocks.push(cur); cur = []; } };
    for (const line of t.split(PY_LINES)) { const s = line.trim();
      if (!s || s.startsWith("#") || s.startsWith("|") || s === "---") { flush(); continue; }
      if (/^(?:[-*+]|\p{Nd}+[.)])\s/u.test(line)) flush();
      cur.push(line); }
    flush();
    return blocks;
  }
  const normLine = l => l.replace(LINK_OR_URL, " ").replace(LINE_MARK, "").trim().toLowerCase().replace(/\s+/g, " ");
  // what a block links to, by the daily's own links (d.linkOf: lower-case target -> the note it resolves to)
  const blockLinks = (lines, linkOf) => { const out = new Set(); if (!linkOf) return out;
    for (const l of lines) { for (const m of l.matchAll(/\[\[([^\]|#]+)/g)) { let t = m[1].trim().replace(/\\+$/, "").trim().replace(/\\/g, "/"); if (t.toLowerCase().endsWith(".md")) t = t.slice(0, -3); const r = linkOf[t.toLowerCase()]; if (r) out.add(r); }
      for (const m of l.matchAll(/\]\(([^)\s#]+\.md)\)/g)) { let t = m[1]; try { t = decodeURIComponent(t); } catch (e) { /* as written */ } const r = linkOf[t.toLowerCase()]; if (r) out.add(r); } }
    return out; };
  function mentionPass({ dailies, knowledge, people, terms, recentSince }) {
    const K = new Set(knowledge), P = new Set(people), alts = Object.keys(terms).sort((a, b) => cpLen(b) - cpLen(a)).map(regexEscape);
    const matcher = alts.length ? new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_-])(?:${alts.join("|")})(?![\\p{L}\\p{N}\\p{M}_-])`, "giu") : null;
    const earlier = {}, previous = {}, mentions = {}, recent = {}, said = {}, saidDays = {}, mentionDays = {}, personMentions = {}, personPairs = {}, comention = {}, pairDays = {}, dayNotes = {}; let used = 0;   // dayNotes: day -> { path: that day's journal (its standup when there's no journal), notes named that day }
    const add = (o, k) => { o[k] = (o[k] || 0) + 1; }, list = (o, k, v) => { (o[k] = o[k] || []).push(v); };
    for (const d of [...dailies].sort((a, b) => pyCmp(a.day, b.day) || pyCmp(a.path, b.path))) {
      const kind = d.path.toLowerCase().includes("standup") ? "standup" : "journal", lines = contentLines(d.text), seen = earlier[kind] = earlier[kind] || [];
      const fresh = [...lines].filter(l => !seen.some(s => s.has(l)));
      seen.push(lines); if (seen.length > CARRY_OVER_DAYS) seen.shift();
      const named = new Set();
      if (matcher) for (const l of fresh) for (const m of l.matchAll(matcher)) (terms[m[0].toLowerCase()] || []).forEach(n => named.add(n));
      const resolved = new Set(d.links), key = sorted([...resolved].filter(r => K.has(r) || P.has(r))).join("\n"), boilerplate = key === previous[kind];
      previous[kind] = key;
      const linked = boilerplate ? [] : [...resolved].filter(r => K.has(r)), who = boilerplate ? [] : [...resolved].filter(r => P.has(r));
      const here = sorted(new Set([...linked, ...named]));
      if (!here.length && !who.length) continue;
      used++;
      for (const n of named) if (!(K.has(n) && resolved.has(n))) { add(said, n); list(saidDays, n, d.path); }
      for (const n of here) { add(mentions, n); list(mentionDays, n, d.day); if (d.day >= recentSince) add(recent, n); }
      { const day = dayNotes[d.day] = dayNotes[d.day] || { path: d.path, notes: [] }; if (kind === "journal") day.path = d.path; for (const n of here) if (!day.notes.includes(n)) day.notes.push(n); }
      for (const p of who) { personMentions[p] = (personMentions[p] || 0) + here.length; for (const n of here) add(personPairs, `${p}\n${n}`); }
      const hereSet = new Set(here), freshSet = new Set(fresh), blockPairs = new Set();
      for (const lines of blocksOf(d.text)) { const inBlk = new Set([...blockLinks(lines, d.linkOf)].filter(r => hereSet.has(r)));
        if (matcher) for (const l of lines) if (freshSet.has(normLine(l))) for (const m of l.matchAll(matcher)) (terms[m[0].toLowerCase()] || []).forEach(n => { if (hereSet.has(n)) inBlk.add(n); });
        const s = sorted(inBlk); for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) blockPairs.add(`${s[i]}\n${s[j]}`); }
      for (const k of blockPairs) { comention[k] = (comention[k] || 0) + 1; list(pairDays, k, [d.day, d.path]); }
    }
    return { mentions, recent, said, saidDays, mentionDays, dayNotes, personMentions, personPairs, comention, pairDays, used };
  }
  // real task ages: the first journal or standup a task appears in (journals carry tasks forward), else the note's birth
  const taskKey = t => cpTake(VGShared.plainLinks(t.toLowerCase()).replace(/\d{4}-\d{2}-\d{2}|https?:\/\/\S+|[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).join(" "), 60);
  const TASK_ANY = /^\s*[-*+] \[(.)\] (.+)$/gmu;
  function taskAges(dailyDays, raw, born, paths) {
    const first = new Map();
    for (const d of dailyDays) for (const m of unixLines(d.text).matchAll(TASK_ANY)) { const k = taskKey(m[2]); if (cpLen(k) >= 8 && (!first.has(k) || d.day < first.get(k))) first.set(k, d.day); }
    const out = {};
    for (const p of paths) {
      const items = [...bodyOf(raw[p] || "").matchAll(TASK_ANY)].filter(m => m[1] === " ").map(m => [cpTake(m[2].trim(), 90), [first.get(taskKey(m[2])), born[p]].filter(Boolean).sort(pyCmp)[0] || born[p] || null]);
      if (items.length) out[p] = items.map((x, i) => [x, i]).sort((a, b) => pyCmp(a[0][1] || "9999", b[0][1] || "9999") || a[1] - b[1]).map(x => x[0]);
    }
    return out;
  }
  const noteCounts = text => { const b = bodyOf(text); return { tasks: (b.match(/^\s*[-*+] \[ \] /gm) || []).length, words: (b.match(/[A-Za-z0-9]+/g) || []).length }; };
  // notes that differ only by a date: a series, oldest first
  function datedSeries(paths) {
    const groups = new Map();
    for (const r of paths) { const name = stemOf(r), m = DATED.exec(name); if (!m) continue;
      const key = name.replace(DATED_G, " ").replace(SERIES_G, " ").trim().toLowerCase(); if (!groups.has(key)) groups.set(key, []); groups.get(key).push([m[0], r]); }
    return [...groups.keys()].sort(pyCmp).filter(k => k && groups.get(k).length >= 3).map(k => { const members = groups.get(k).sort((a, b) => pyCmp(a[0], b[0]) || pyCmp(a[1], b[1]));
      return { name: stripChars(stemOf(members[members.length - 1][1]).replace(DATED_G, ""), [" ", "-", "—", "_"]), notes: members.map(x => x[1]) }; });
  }
  // ---- standup follow-through: each planned item against the completed work of the next standups
  const FT_STOP = new Set(`the and for with that this from into onto then than have has had was were are will would could should
not but its it's out off our their there them they you your about after before again also more most some any all
can just get got make made making work working done doing look looked looking continue continued finish finished
start started need needs needed sure still today tomorrow next week day days new up down over under via per
what when where which while who how why each other same see set use used using way well back`.split(/\s+/));
  function ftWords(text) {
    const t = VGShared.plainLinks(text.toLowerCase()), out = new Set();
    for (let w of t.match(/[a-z0-9][a-z0-9_-]{2,}/g) || []) { if (FT_STOP.has(w) || /^\d+$/.test(w)) continue;
      if (w.length > 4) w = w.replace(/(ings?|ed|es|s)$/, "").replace(/e+$/, ""); out.add(w); }
    return out;
  }
  const ftSection = (text, head) => { const m = new RegExp(`^## \\d+\\.\\s*${regexEscape(head)}[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m").exec(text); return m ? m[1] : ""; };
  function ftItems(sec) {
    const items = []; let cur = null;
    for (const line of sec.split(PY_LINES)) {
      if (/^\d+\.\s+\S/.test(line)) { if (cur) items.push(cur); cur = line.replace(/^\d+\.\s+/, "").trim(); }
      else if (cur !== null && /^\s+(\d+\.|[-*])\s+\S/.test(line)) cur += " · " + line.replace(/^\s+(\d+\.|[-*])\s+/, "").trim();
    }
    if (cur) items.push(cur);
    return items.map(i => i.split("**").join("")).filter(i => ftWords(i).size >= 2);   // Python filters the stripped text's words the same
  }
  function followThrough({ standups, today, days = 150, planHead = "Work Expected", doneHead = "Work Completed" }) {
    const dates = Object.keys(standups).sort(pyCmp), cutoff = VGShared.shiftDay(today, -days), parsed = {};
    for (const d of dates) { const t = unixLines(standups[d]), done = [];
      for (const item of ftItems(ftSection(t, doneHead))) { const [head, ...subs] = item.split(" · ");
        if (subs.length) subs.forEach(s => done.push(`${head} ${s}`)); else done.push(head);
        if (subs.length > 1) done.push([head, ...subs].join(" ")); }
      parsed[d] = { exp: ftItems(ftSection(t, planHead)), done: done.map(x => [x, ftWords(x)]) }; }
    const df = new Map(); let lines = 0;
    for (const d of dates) for (const [, cw] of parsed[d].done) { lines++; cw.forEach(w => df.set(w, (df.get(w) || 0) + 1)); }
    const nLines = Math.max(1, lines), idf = w => Math.log((nLines + 1) / ((df.get(w) || 0) + 1)) + 0.1, sum = a => a.reduce((x, w) => x + idf(w), 0);
    const overlap = (ws, cw) => { const key = [...ws].sort((a, b) => idf(b) - idf(a) || pyCmp(a, b)).slice(0, 6), shared = key.filter(w => cw.has(w)); return shared.length >= 2 ? sum(shared) / Math.max(1e-9, sum(key)) : 0; };
    const best = (ws, ls) => { let sc = 0, hit = ""; for (const [text, cw] of ls) { const s = overlap(ws, cw); if (s > sc) { sc = s; hit = text; } } return [sc, hit]; };
    const out = [];
    dates.forEach((d, i) => { if (d < cutoff || i === dates.length - 1) return;
      for (const item of parsed[d].exp) { const ws = ftWords(item), hw = ftWords(item.split(" · ")[0]); let status = "dropped", when = null, match = "", carried = 0;
        const later = dates.slice(i + 1, i + 8);
        for (let j = 0; j < later.length; j++) { const d2 = later[j], a = best(ws, parsed[d2].done), b = hw.size >= 2 ? best(hw, parsed[d2].done) : [0, ""], [sc, hit] = b[0] > a[0] || (b[0] === a[0] && pyCmp(b[1], a[1]) > 0) ? b : a;
          if (sc >= 0.38) { status = j === 0 ? "next" : "later"; when = d2; match = hit; break; }
          if (parsed[d2].exp.some(e => overlap(ws, ftWords(e)) >= 0.5)) carried++; }
        if (status === "dropped" && carried) status = "carried";
        if (status === "dropped" && i >= dates.length - 2) status = "pending";
        out.push({ d, t: cpTake(item, 220), s: status, w: when, m: cpTake(match, 200), c: carried }); } });
    return { items: out, standups: dates.filter(d => d >= cutoff).length, days };
  }
  // ---- duplicates: copies by their text (5-word runs), then pairs only the embeddings find
  const TEXT_TWIN = 0.9, TEXT_TWIN_MIN = 50, DUPLICATE_SIMILARITY = 0.93, TOP_SEMANTIC = 20;
  const CODE_LINE = /^\s*(--\s|(SELECT|INSERT|UPDATE|DELETE|ALTER|CREATE|SET|FROM|WHERE|VALUES|ADD|JOIN|UNIQUE|PRIMARY|INTO)\b)|;\s*$/;
  function mostlyCode(text) { let fence = null, n = 0, code = 0;
    for (const line of bodyOf(text).split(PY_LINES)) { const s = line.trim(); if (!s) continue;
      if (s.startsWith("```")) { fence = fence !== null ? null : s.slice(3).trim().toLowerCase(); continue; }
      n++; if ((fence !== null && fence !== "mermaid") || (fence === null && CODE_LINE.test(line))) code++; }
    return n >= 5 && code / n >= 0.6; }
  function shingles(text) {
    const w = bodyOf(text).replace(/^## Related\b[\s\S]*?(?=^#{1,2} |(?![\s\S]))/gm, " ").toLowerCase().match(/[a-z0-9]+/g) || [], out = new Set();
    if (w.length >= TEXT_TWIN_MIN) for (let i = 0; i + 4 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]} ${w[i + 3]} ${w[i + 4]}`);
    return out; }
  function textTwins(notes, raw, quiet) {
    const sh = new Map(); for (const r of sorted(notes)) if (!quiet.has(r)) { const s = shingles(raw[r] || ""); if (s.size) sh.set(r, s); }
    const index = new Map(); for (const [r, s] of sh) for (const x of s) { const l = index.get(x); if (l) l.push(r); else index.set(x, [r]); }
    const shared = new Map();
    for (const rs of index.values()) if (rs.length > 1 && rs.length <= 50) for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const k = `${rs[i]}\n${rs[j]}`; shared.set(k, (shared.get(k) || 0) + 1); }
    const out = [];
    for (const [k, n] of shared) { const [a, b] = k.split("\n"), j = n / (sh.get(a).size + sh.get(b).size - n); if (j >= TEXT_TWIN && !(seriesKey(a) && seriesKey(a) === seriesKey(b))) out.push([a, b, pyRound(j, 3), "text"]); }
    return out.sort((x, y) => y[2] - x[2] || pyCmp(x[0], y[0]) || pyCmp(x[1], y[1]));
  }
  // same-name copies resolve together: one pair per pair of names, best first. skip(a, b): a pair not to offer (dismissed)
  function byName(pairs, limit, skip, rank) {
    const seen = new Set(), out = [];
    const score = rank || (x => x[2]);
    for (const x of [...pairs].sort((p, q) => score(q) - score(p) || pyCmp(p[0], q[0]) || pyCmp(p[1], q[1]))) {
      const a = stemOf(x[0]).toLowerCase(), b = stemOf(x[1]).toLowerCase(), key = pyCmp(a, b) < 0 ? `${a}\n${b}` : `${b}\n${a}`;
      if (a !== b && !seen.has(key) && !(skip && skip(x[0], x[1]))) { seen.add(key); out.push(x); }
      if (out.length === limit) break;
    }
    return out;
  }
  // mutual nearest with no direct link, from word lists or an index. Word lists also say which words the two share. Returned unranked: byName ranks them on the main thread, where the
  // dismissed pairs are known.
  function similarPairs(vectors, adj, quiet) {
    const top = topNeighbours(vectors, SEMANTIC_TOP_K, false), pairs = [], tight = t => stemOf(t).toLowerCase().replace(SERIES_G, "");
    const linked = nameLinked(adj);
    for (const p of sorted(vectors.keys())) for (const [s, q] of top.get(p)) {
      if (pyCmp(p, q) < 0 && !quiet.has(p) && !quiet.has(q) && top.get(q).some(x => x[1] === p) && !linked(p, q) && tight(p) !== tight(q) && !(seriesKey(p) && seriesKey(p) === seriesKey(q)) && s > 0) pairs.push(vectors.get(p) instanceof Map ? [p, q, pyRound(s, 3), sharedWords(vectors.get(p), vectors.get(q))] : [p, q, pyRound(s, 3)]); }
    return pairs;
  }
  const sharedWords = (a, b) => [...a].filter(([w]) => b.has(w)).map(([w, x]) => [w, x * b.get(w)]).sort((x, y) => y[1] - x[1] || pyCmp(x[0], y[0])).slice(0, 4).map(x => x[0]);
  // ---- word matching: every note reduced to the unusual words it uses, the same on any device, with nothing to install. Log word count × idf, at unit
  // length, so dot is cosine. Generated sections, code, IDs and links' targets say nothing about what a note is about; a word in over a quarter of the
  // notes, or only this one, can't connect two.
  const WORD_MAX_SHARE = 0.25, WORD_TITLE = 3, WORD_TOKEN = /[A-Za-z0-9_-]+/g;
  const WORD_STOP = new Set("diagram diagrams drawing excalidraw legend arrow arrows box boxes dashed dotted solid dark light red orange yellow green blue purple pink grey gray black white".split(" "));
  const CREATED_FROM = /^>\s*Created from Vault Graph\b/;
  function withoutGenerated(text, generated) {
    const re = generated ? new RegExp(generated, "i") : null, out = []; let skip = 0;
    for (const l of String(text).replace(FRONTMATTER, "").split(/\r?\n/)) { if (CREATED_FROM.test(l)) continue; const m = /^(#{1,6})\s+(.*)/.exec(l); if (m) { if (skip && m[1].length <= skip) skip = 0; if (!skip && re && re.test(m[2])) { skip = m[1].length; continue; } } if (!skip) out.push(l); }
    return out.join("\n");
  }
  function wordVectors(knowledge, raw, generated) {
    const counts = new Map(), df = new Map(), words = t => (t.match(WORD_TOKEN) || []).filter(w => w.length >= 3 && !/[0-9_]/.test(w) && !TEXT_STOP.has(w.toLowerCase()) && !WORD_STOP.has(w.toLowerCase())).map(wordStem);
    for (const r of knowledge) { const c = new Map(), clean = withoutGenerated(raw[r] || "", generated).replace(/```[\s\S]*?```|`[^`]*`|\]\([^)]*\)|https?:\/\/\S+/g, " ");
      words(clean).forEach(w => bump(c, w)); words(stemOf(r)).forEach(w => bump(c, w, WORD_TITLE)); counts.set(r, c); for (const w of c.keys()) bump(df, w); }
    const n = knowledge.length, out = new Map();
    for (const [r, c] of counts) { const v = new Map(); let sq = 0; for (const [w, k] of c) { const d = df.get(w); if (d < 2 || d > WORD_MAX_SHARE * n) continue; const x = (1 + Math.log(k)) * Math.log(n / d); v.set(w, x); sq += x * x; } if (sq) { const len = Math.sqrt(sq); for (const [w, x] of v) v.set(w, x / len); out.set(r, v); } }
    return out;
  }
  // What the graph suggests linking, from word matching, with an index's pairs as an extra where one is installed. Pairs both found first; one note in at most
  // SIMILAR_CAP pairs, so one busy note doesn't fill the list; two dated records aren't suggested, since they stay as written. -> { near, rel: [[a, b, score, why]] }
  const SIMILAR_CAP = 3, TOP_MEANING = 5;
  function similarLinks({ similar = [], meaning = [], codey = [], records = [], twins = [], skip }) {
    const key = x => [x[0], x[1]].sort().join("\n"), code = new Set(codey), rec = new Set(records), copies = new Set(twins.map(key)), oneOf = new Map(twins.map(x => [x[1], x[0]])), same = r => oneOf.get(r) || r, keep = x => !copies.has(key(x)) && !(code.has(x[0]) && code.has(x[1])) && !(rec.has(x[0]) && rec.has(x[1]));
    const inMeaning = new Set(meaning.map(key)), inWords = new Set(similar.map(key)), both = x => inMeaning.has(key(x));
    const pairsSeen = new Set(), capped = (list, limit, seen = new Map()) => { const out = []; for (const x of list) { if (out.length === limit) break; const k = key([same(x[0]), same(x[1])]); if (pairsSeen.has(k)) continue; if ((seen.get(x[0]) || 0) >= SIMILAR_CAP || (seen.get(x[1]) || 0) >= SIMILAR_CAP) continue; pairsSeen.add(k); bump(seen, x[0]); bump(seen, x[1]); out.push(x); } return out; };
    const seen = new Map(), near = byName(meaning.filter(x => x[2] >= DUPLICATE_SIMILARITY), TOP_SEMANTIC, skip);
    const words = capped(byName(similar.filter(keep), Infinity, skip, x => (both(x) ? 10 : 0) + x[2]), TOP_SEMANTIC, seen).map(x => [x[0], x[1], x[2], `shared words: ${(x[3] || []).join(", ")}${both(x) ? " · similar meaning" : ""}`]);
    const extra = capped(byName(meaning.filter(x => x[2] < DUPLICATE_SIMILARITY && keep(x) && !inWords.has(key(x))), Infinity, skip), TOP_MEANING, seen).map(x => [x[0], x[1], x[2], `similar meaning (${x[2]})`]);
    return { near, rel: [...words, ...extra] };
  }
  const vectorsOf = (smart, knowledge) => (smart ? embeddings({ sources: smart.sources, models: smart.models, blob: f => smart.blobs[f] }, knowledge) : new Map());
  function notesJob({ dailies, dailyDays, knowledge, people, terms, recentSince, raw, born, adj, quiet, smart, vectors: given, generated, records, standups, today, planHead, doneHead }) {
    const M = mentionPass({ dailies, knowledge, people, terms, recentSince }), q = new Set(quiet);
    const counts = {}; for (const r of knowledge) counts[r] = noteCounts(raw[r] || "");
    const vectors = given || wordVectors(knowledge, raw, generated), index = vectorsOf(smart, knowledge);
    const codey = knowledge.filter(r => mostlyCode(raw[r] || ""));
    return { ...M, counts, tasks: taskAges(dailyDays, raw, born, knowledge), series: datedSeries(knowledge), follow: followThrough({ standups, today, planHead, doneHead }),
      twins: textTwins(knowledge, raw, q), similar: vectors.size ? similarPairs(vectors, adj, q) : [], meaning: index.size ? similarPairs(index, adj, q) : [], records: records || [], codey };
  }

  // ---- the topics, from what the plugin has gathered (the graph, the notes' text and tags):
  // the slow part of building the graph, as one step with no Obsidian in it, so it can run off the main thread.
  function topicsJob({ graph, adj, knowledge, vectors: given, generated, raw, tags, prev, stack }) {
    graph = graph || adj;
    const vectors = given || wordVectors(knowledge, raw, generated);
    const coh = cohesionGraph(graph, knowledge, vectors), topics = topicsOf(absorbSmall(louvain(coh), coh));
    const ids = stableIds(topics, prev || {}), kw = topicWords(topics, raw), labels = topics.map(m => label(m, graph, tags)), st = stacks(topics, tags, stack);
    const names = readableNames(topics, kw, labels.map(l => l.core)).map((n, i) => withStack(n, st[i]));
    return { topics: topics.map((m, i) => ({ id: ids[i], size: m.length, name: names[i], stack: st[i], keywords: kw[i], ...labels[i], members: m })), bc: betweenness(graph), vectors: vectors.size };
  }
  // ---- everything keyed by topics, worked out together so its numbers agree
  // vault_graph.timeline, rhythm and closest_passages). A topic's id is what a gap, a map or a week of the timeline points at.
  const MIN_COMENTIONS = 2, MIN_ASSOC = 0.05, TOP_GAPS = 8, TOP_COMENTIONS = 20, EVIDENCE_PER_PAIR = 3;
  const TOPIC_TAG = /^(project|technology|feature|hardware)\//;
  // Gaps: two topics that are related but link less than two topics their size usually do. Related means named together in
  // daily notes (assoc: each pair of their notes' co-mentions, scaled by how often each note is named), or tags in common:
  // the share of their tags they have in common (same tags = 3, worth about one strong co-mention), counting only tags few
  // other topics carry. A tag on most topics, like a project every note sits under, says nothing about these two, and a share
  // rather than a count keeps big topics, which carry more tags, from looking related for their size alone. A pair with
  // the usual number of links or more is joined already, so it is never a gap; below that, fewer links score higher. The usual
  // rate is all the links between topics over all the note pairs between topics, so "usual" is about two topics as big as these two.
  //   sizes: notes per topic · links, assoc, days: Map "i,j" (i < j) -> links between them, summed assoc, daily notes naming both
  //   tagSets: each topic's Set of topic tags. Returns the pairs that score, best first.
  function rankGaps({ sizes, links, assoc, days, tagSets }) {
    const many = Math.max(2, sizes.length / 2), carriers = new Map(); tagSets.forEach(s => s.forEach(t => bump(carriers, t)));
    let between = 0, room = 0;
    for (let i = 0; i < sizes.length; i++) for (let j = i + 1; j < sizes.length; j++) { between += links.get(`${i},${j}`) || 0; room += sizes[i] * sizes[j]; }
    const rate = room ? between / room : 0, out = [];
    for (let i = 0; i < sizes.length; i++) for (let j = i + 1; j < sizes.length; j++) {
      const p = `${i},${j}`, telling = s => [...s].filter(t => carriers.get(t) <= many), ti = telling(tagSets[i]), tj = new Set(telling(tagSets[j]));
      const shared = ti.filter(t => tj.has(t)), union = ti.length + tj.size - shared.length, related = 10 * (assoc.get(p) || 0) + (union ? 3 * shared.length / union : 0);
      if (related < 2) continue;
      const l = links.get(p) || 0, usual = rate * sizes[i] * sizes[j];
      if (l && l >= usual) continue;
      out.push({ i, j, shared: sorted(shared), links: l, comentions: days.get(p) || 0, usual: Math.round(usual), score: Math.round((related / (1 + (usual ? l / usual : 0))) * 100) / 100 });
    }
    return out.sort((x, y) => y.score - x.score || x.i - y.i || x.j - y.j);
  }
  const nameLinked = adj => { const memo = new Map(), names = r => { if (!memo.has(r)) memo.set(r, new Set(Object.keys(adj[r] || {}).map(t => stemOf(t).toLowerCase()))); return memo.get(r); };
    return (a, b) => names(a).has(stemOf(b).toLowerCase()) || names(b).has(stemOf(a).toLowerCase()); };
  const dismissTest = keys => { const off = new Set(keys || []); return (a, b) => { const x = stemOf(a).toLowerCase(), y = stemOf(b).toLowerCase(); return off.has(x < y ? `${x}|${y}` : `${y}|${x}`); }; };
  // the line of a daily note that best shows two notes together (both named > either)
  function snippet(text, ta, tb) {
    let best = "", bestScore = 0;
    for (const line of bodyOf(text).split(PY_LINES)) { const s = line.trim(); if (cpLen(s) < 6 || s.startsWith("```") || s.startsWith("|")) continue;
      const low = s.toLowerCase(), has = set => [...set].some(x => low.includes(x)), score = (has(ta) ? 1 : 0) + (has(tb) ? 1 : 0);
      if (score > bestScore) { best = s; bestScore = score; if (score === 2) break; } }
    best = VGShared.plainLinks(best).replace(/^\s*(?:[-*+]\s*(?:\[.\]\s*)?|\d+[.)]\s*|#+\s*)/u, "").split("**").join("").split("__").join("").trim();
    return cpLen(best) > 160 ? cpSlice(best, 0, 157) + "…" : best;
  }
  // where two notes meet: the two passages with the most words in common (tf-idf cosine), not meaning
  const CODE_SPANS = /```[\s\S]*?```|`[^`\n]*`/g, METADATA_LINE = /^(-{3,}|\*{3,}|[-*+]?\s*\**[\p{L}\p{N}\p{M}_ /&-]{2,30}\**\s*:\**\s|#[\p{L}\p{N}\p{M}_/-]+(\s+#[\p{L}\p{N}\p{M}_/-]+)*$|\|)/u;
  const SKIP_SECTION = /^(related|references|links|see also|backlinks|sources|tags)\b/i, SQL_WORD = /\b(?:SELECT|INSERT|UPDATE|CREATE|DELETE|ALTER|DECLARE|BEGIN|COLLATE)\b|SET @/g, WIKILINK = /\[\[[^\]]*\]\]/g;
  function paragraphs(text) {
    const lines = bodyOf(text).replace(CODE_SPANS, " ").split(PY_LINES), out = []; let heading = "", buf = [];
    const flush = () => { const para = buf.join(" ").trim(); if (cpLen(para) >= 40) out.push([heading, para]); buf = []; };
    for (const line of lines) { const s = line.trim();
      if (s.startsWith("#") && !s.startsWith("#meta") && s.includes(" ")) { flush(); heading = s.replace(/^#+/, "").trim(); }
      else if (!s || METADATA_LINE.test(s)) flush();
      else buf.push(s.replace(/^[-+]\s*(\[.\]\s*)?|^\*\s+(\[.\]\s*)?|^\p{Nd}+[.)]\s*/u, "").split("**").join("")); }
    flush();
    const keep = [];
    for (const [h, p] of out) { if (SKIP_SECTION.test(h) || (p.match(SQL_WORD) || []).length >= 2) continue;
      const prose = p.replace(WIKILINK, " "); if (cpLen(prose.trim()) < 0.5 * cpLen(p) || (prose.match(/[A-Za-z]{3,}/g) || []).length < 6) continue;
      keep.push([h, VGShared.plainLinks(p)]); }
    return keep;
  }
  function closestPassages(pairs, raw) {
    const tok = s => (s.toLowerCase().match(/[a-z][a-z0-9]{2,}/g) || []).filter(w => !TEXT_STOP.has(w)), out = {}, clip = t => (cpLen(t) <= 160 ? t : cpSlice(t, 0, 157) + "…");
    for (const [x, y] of pairs) { const px = paragraphs(raw[x] || "").slice(0, 120), py = paragraphs(raw[y] || "").slice(0, 120); if (!px.length || !py.length) continue;
      const docs = [...px, ...py].map(([, p]) => { const c = new Map(); tok(p).forEach(w => bump(c, w)); return c; }), df = new Map(); docs.forEach(d => d.forEach((_, w) => bump(df, w)));
      const n = docs.length, vec = docs.map(d => new Map([...d].map(([w, c]) => [w, c * Math.log(1 + n / df.get(w))]))), norm = vec.map(d => Math.sqrt([...d.values()].reduce((s, v) => s + v * v, 0)) || 1);
      let best = 0, bi = 0, bj = 0;
      for (let i = 0; i < px.length; i++) for (let j = 0; j < py.length; j++) { const a = vec[i], b = vec[px.length + j]; let s = 0; a.forEach((v, w) => { s += v * (b.get(w) || 0); }); s /= norm[i] * norm[px.length + j]; if (s > best) { best = s; bi = i; bj = j; } }
      if (best >= 0.12) out[`${x}|${y}`] = { a: [px[bi][0], clip(px[bi][1])], b: [py[bj][0], clip(py[bj][1])] }; }
    return out;
  }
  // daily-note mentions per week for the last half year: per topic, and for the 40 most-mentioned notes
  const TIMELINE_WEEKS = 26;
  function timeline(mentionDays, cid, paths, today) {
    const dayN = d => Math.floor(VGShared.utcNoon(d) / VGShared.DAY_MS), iso = n => new Date(n * VGShared.DAY_MS + 432e5).toISOString().slice(0, 10), t0 = dayN(today), weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
    const start = t0 - weekday - 7 * (TIMELINE_WEEKS - 1), weeks = Array.from({ length: TIMELINE_WEEKS }, (_, i) => iso(start + 7 * i)), clusters = {}, notes = {}, P = new Set(paths);
    for (const [r, days] of Object.entries(mentionDays)) { if (!P.has(r)) continue; const row = new Array(TIMELINE_WEEKS).fill(0);
      for (const d of days) { const i = Math.floor((dayN(d) - start) / 7); if (i >= 0 && i < TIMELINE_WEEKS) row[i]++; }
      if (!row.some(Boolean)) continue; notes[r] = row; const c = cid[r];
      if (c != null && c >= 0) clusters[c] = (clusters[c] || new Array(TIMELINE_WEEKS).fill(0)).map((v, i) => v + row[i]); }
    const total = r => notes[r].reduce((a, b) => a + b, 0), top = Object.keys(notes).map((r, i) => [r, i]).sort((a, b) => total(b[0]) - total(a[0]) || a[1] - b[1]).slice(0, 40).map(x => x[0]);
    return { weeks, clusters, notes: Object.fromEntries(top.map(r => [r, notes[r]])) };
  }
  // the dailies as one strand, a day at a time: the last STRAND_DAYS days that named a note, each with its journal and the
  // notes it named (rows[i] holds places in ids, so a note's path is written once)
  const STRAND_DAYS = 366;
  function strand(dayNotes, paths) {
    const P = new Set(paths), days = Object.keys(dayNotes || {}).filter(d => dayNotes[d].notes.some(r => P.has(r))).sort(pyCmp).slice(-STRAND_DAYS), ids = [], at = new Map();
    const rows = days.map(d => sorted(dayNotes[d].notes.filter(r => P.has(r))).map(r => { if (!at.has(r)) { at.set(r, ids.length); ids.push(r); } return at.get(r); }));
    return { days, paths: days.map(d => dayNotes[d].path), ids, rows };
  }
  function rhythm(mentionDays, cid) {
    const out = {};
    for (const [r, days] of Object.entries(mentionDays)) { const c = cid[r]; if (c == null) continue; const t = out[c] = out[c] || { wd: new Array(7).fill(0), mo: new Array(12).fill(0) };
      for (const d of days) { const dt = new Date(`${String(d).slice(0, 10)}T12:00:00Z`); if (isNaN(dt)) continue; t.wd[(dt.getUTCDay() + 6) % 7]++; t.mo[dt.getUTCMonth()]++; } }
    return out;
  }
  // ---- maps: which topics each map claims, what it lists and what it misses
  const DQL_BLOCK = /```dataview\s*\n([\s\S]*?)```/gi, DQL_FROM = /\bFROM\s+([\s\S]+?)(?=\s+(?:WHERE|SORT|LIMIT|GROUP|FLATTEN)\b|\s*$)/gi;
  const NAV_SPREAD = 0.35, NAV_MIN = 60;
  function dataviewMembers(text, tagsOf) {
    const out = new Set();
    for (const block of unixLines(text).matchAll(DQL_BLOCK)) for (const from of block[1].matchAll(DQL_FROM)) for (let term of from[1].trim().split(/\s+(?:OR|AND)\s+/i)) {
      term = stripChars(term.trim(), ["(", ")"]); if (term.startsWith("-") || term.startsWith("!")) continue;
      if (term.startsWith('"') && term.endsWith('"')) { const folder = stripChars(term, ['"']).replace(/\/+$/, "") + "/"; for (const r of Object.keys(tagsOf)) if (r.startsWith(folder)) out.add(r); }
      else if (term.startsWith("#")) { const tag = term.slice(1).toLowerCase(); for (const [r, ts] of Object.entries(tagsOf)) if (ts.some(t => t === tag || t.startsWith(tag + "/"))) out.add(r); } }
    return out;
  }
  const mapTitle = (r, text) => { const m = /^# (.+)$/m.exec(unixLines(text)), t = VGShared.plainLinks(m ? m[1] : stemOf(r)); return t.replace(/\s*[-–]?\s*(MOC|Hub|Map of Content.*)$/i, "").trim() || stemOf(r); };
  const GENERATED = "%% vault-graph:generated";
  function mapsOf({ maps, tags, knowledge, clusters, ids, names, keywords, bc, cid, mapRules, bridgeNotes, graph }) {
    const mapPaths = new Set(maps.map(m => m.path)), suggested = (m, list) => VGShared.mapSuggestions({ id: m.path, members: [...m.members] }, list, r => Object.keys((graph || {})[r] || {}), p => mapPaths.has(p)).map(s => s.id);
    const K = new Set(knowledge), tagsOf = {}; knowledge.forEach(r => { tagsOf[r] = tags[r] || []; });
    const sizes = new Map(clusters.map((m, i) => [ids[i], m.length])), membersOf = new Map(ids.map(id => [id, []])); Object.entries(cid).forEach(([r, c]) => { if (membersOf.has(c)) membersOf.get(c).push(r); });
    const claims = (n, size) => n >= mapRules.min_claim && n >= mapRules.min_cover * size;
    const mocs = maps.map(m => { const fixed = m.links.filter(t => K.has(t)), query = dataviewMembers(m.text, tagsOf), members = new Set([...fixed, ...query]), per = new Map();
      members.forEach(x => { if (cid[x] != null) bump(per, cid[x]); });
      const all = [...per.values()].reduce((a, b) => a + b, 0), most = per.size ? Math.max(...per.values()) : 0;
      return { path: m.path, title: mapTitle(m.path, m.text), fixed, members, per, nav: per.size > 0 && members.size >= NAV_MIN && most < NAV_SPREAD * all && per.size >= 6, mocFor: m.mocFor != null, generated: unixLines(m.text).includes(GENERATED) }; });
    const claim = new Map(), owner = new Map(), better = (a, b, c, withFor) => (withFor && a.mocFor !== b.mocFor ? a.mocFor : a.per.get(c) !== b.per.get(c) ? a.per.get(c) > b.per.get(c) : pyCmp(a.path, b.path) > 0);
    const pick = (list, c, withFor) => list.reduce((best, m) => (!best || better(m, best, c, withFor) ? m : best), null);
    for (const c of sizes.keys()) { let best = pick(mocs.filter(m => !m.nav && (m.per.get(c) || 0) >= mapRules.min_claim), c, true);
      if (!(best && claims(best.per.get(c), sizes.get(c)))) best = pick(mocs.filter(m => m.nav && (m.per.get(c) || 0) >= mapRules.min_claim), c, false);
      if (best && claims(best.per.get(c), sizes.get(c))) { owner.set(c, best); if (!claim.has(best.path)) claim.set(best.path, []); claim.get(best.path).push(c); } }
    const out = [];
    for (const m of mocs) { const cl = claim.get(m.path) || []; if (!cl.length && !m.nav) continue;
      out.push({ id: m.path, title: m.title, nav: m.nav && !cl.length, clusters: cl, generated: m.generated, members: sorted([...m.members].filter(x => K.has(x))),
        missing: Object.fromEntries(cl.map(c => [String(c), suggested(m, membersOf.get(c).filter(r => !m.members.has(r)).sort((a, b) => (bc[b] || 0) - (bc[a] || 0) || pyCmp(a, b)))])) }); }
    const byStem = new Map(mocs.map(m => [stemOf(m.path).toLowerCase(), m.path])), bridges = {}, drift = Object.fromEntries(out.flatMap(o => Object.entries(o.missing)));
    for (const [r, targets] of Object.entries(bridgeNotes || {})) bridges[r] = targets.map(x => byStem.get(VGShared.baseOf(String(x).replace(/^\[\[|\]\]$|\|.*$/g, "")).toLowerCase())).filter(Boolean);
    const detail = { mocs: mocs.map(m => ({ path: m.path, title: m.title, nav: m.nav, members: [...m.members], fixed: m.fixed, per: Object.fromEntries(m.per) })), owner: Object.fromEntries([...owner].map(([c, m]) => [c, m.path])), missing: drift };
    const labels = {}, wordsIn = t => new Set(t.toLowerCase().match(/[\p{L}\p{N}\p{M}_]+/gu) || []);
    // one map claiming several topics labels each "Map · word"; the word is the first one the map's title lacks, and no two
    // topics share a label (a repeat takes its next unused word, then a number), because the lists and search show only the label
    const taken = new Set([...owner].filter(([c, m]) => claim.get(m.path).length === 1).map(([, m]) => m.title));
    owner.forEach((m, c) => { if (claim.get(m.path).length === 1) { labels[c] = m.title; return; }
      const i = ids.indexOf(c), own = names[i].split(" · ")[0], title = wordsIn(m.title), words = (keywords[i] || names[i]).split(" · ");
      const first = ![...wordsIn(own)].some(w => title.has(w)) ? own : (words.find(w => !title.has(w.toLowerCase())) || words[0]);
      const options = [first, ...words, ...names[i].split(" · ")].filter((w, k, all) => w && all.indexOf(w) === k).map(w => `${m.title} · ${w}`);
      let label = options.find(o => !taken.has(o)); for (let n = 2; !label; n++) { const o = `${options[0]} ${n}`; if (!taken.has(o)) label = o; }
      taken.add(label); labels[c] = label; });
    return { mocs: out, bridges, labels, detail };
  }
  function topicParts({ T, N, graph, adj, tags, quiet, raw, dailies, terms, dismissed, today, maps, mapRules, bridgeNotes, knowledge, hubDegree, personLinks }) {
    const clusters = T.topics.map(t => t.members), ids = T.topics.map(t => t.id), cid = {}, index = {}; clusters.forEach((m, i) => m.forEach(r => { cid[r] = ids[i]; index[r] = i; }));
    const linked = nameLinked(adj), skip = dismissTest(dismissed), q = new Set(quiet), M = N.mentions, com = Object.entries(N.comention).map(([k, n]) => { const [a, b] = k.split("\n"); return [a, b, n]; });
    const assoc = x => x[2] / Math.sqrt(Math.max(M[x[0]] || 0, 1) * Math.max(M[x[1]] || 0, 1)), significant = x => x[2] >= MIN_COMENTIONS && assoc(x) >= MIN_ASSOC;
    const key2 = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`), links = new Map(), related = new Map(), relAssoc = new Map(), examples = new Map();
    for (const r of Object.keys(graph)) for (const [t, w] of Object.entries(graph[r])) if (pyCmp(r, t) < 0 && index[r] != null && index[t] != null && index[r] !== index[t]) bump(links, key2(index[r], index[t]), w);
    // related: the daily notes that name a note of each topic together, each daily note once however many pairs it names
    const relDays = new Map();
    for (const x of com) { const [a, b] = x; if (index[a] != null && index[b] != null && index[a] !== index[b] && !linked(a, b) && significant(x)) { const p = key2(index[a], index[b]);
        if (!relDays.has(p)) relDays.set(p, new Set()); (N.pairDays[`${a}\n${b}`] || N.pairDays[`${b}\n${a}`] || []).forEach(([, path]) => relDays.get(p).add(path));
        bump(relAssoc, p, assoc(x)); if (!examples.has(p)) examples.set(p, []); examples.get(p).push(x); } }
    relDays.forEach((s, p) => related.set(p, s.size));
    const tagSets = clusters.map(m => new Set(m.flatMap(r => (tags[r] || []).filter(t => TOPIC_TAG.test(t)))));
    const gaps = rankGaps({ sizes: clusters.map(m => m.length), links, assoc: relAssoc, days: related, tagSets }).map(g => { const p = `${g.i},${g.j}`;
      return { shared_tags: g.shared.slice(0, 5), clusters: [g.i, g.j], a: ids[g.i], b: ids[g.j], links: g.links, comentions: g.comentions, usual: g.usual, score: g.score,
        suggest: byName((examples.get(p) || []).filter(x => !q.has(x[0]) && !q.has(x[1])), 3, skip, assoc) }; });
    const top = gaps.slice(0, TOP_GAPS), unlinked = byName(com.filter(x => !linked(x[0], x[1]) && significant(x) && !q.has(x[0]) && !q.has(x[1])), TOP_COMENTIONS, skip, assoc);
    // the daily notes behind a co-mention: its most recent days, and the line in each that names the two
    const termsOf = {}; Object.entries(terms).forEach(([t, ns]) => ns.forEach(n => { (termsOf[n] = termsOf[n] || new Set()).add(t); })), dailyText = new Map(dailies.map(d => [d.path, d.text])), evidence = {};
    for (const [a, b] of [...unlinked, ...top.flatMap(g => g.suggest)]) { const [x, y] = N.pairDays[`${a}\n${b}`] ? [a, b] : [b, a], days = [...(N.pairDays[`${x}\n${y}`] || [])].sort((p, s) => pyCmp(s[0], p[0]) || pyCmp(s[1], p[1])).slice(0, EVIDENCE_PER_PAIR);
      const ta = new Set([...(termsOf[x] || []), stemOf(x).toLowerCase()]), tb = new Set([...(termsOf[y] || []), stemOf(y).toLowerCase()]);
      evidence[`${x}|${y}`] = days.map(([day, p]) => [day, p, snippet(dailyText.get(p) || "", ta, tb)]); }
    // suggested links, each pair once: co-mentions, a gap's suggestions, then similar notes
    const { near, rel } = similarLinks({ ...N, skip });
    const seen = new Set(), out = [], edge = (x, y, kind, why) => { const k = x < y ? `${x}\n${y}` : `${y}\n${x}`; if (seen.has(k) || x === y) return; seen.add(k); const e = { source: x, target: y, w: 1, kind, why }, ev = evidence[`${x}|${y}`] || evidence[`${y}|${x}`]; if (ev) e.ev = ev; out.push(e); };
    unlinked.forEach(([x, y, n]) => edge(x, y, "gap", `named together in ${VGShared.plural(n, "daily note")}`));
    top.forEach(g => g.suggest.forEach(([x, y, n]) => edge(x, y, "gap", `named together in ${VGShared.plural(n, "daily note")}`)));
    rel.forEach(([x, y, , why]) => edge(x, y, "similar", why));
    const passages = closestPassages(out.map(l => [l.source, l.target]), raw);
    out.forEach(l => { const p = passages[`${l.source}|${l.target}`]; if (p) { l.pa = p.a; l.pb = p.b; } });
    const pairs = []; for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) { const p = `${i},${j}`, l = links.get(p) || 0, r = related.get(p) || 0; if (l || r) pairs.push([ids[i], ids[j], l, r]); }
    const mp = mapsOf({ maps, tags, knowledge, clusters, ids, names: T.topics.map(t => t.name), keywords: T.topics.map(t => t.keywords), bc: T.bc, cid, mapRules, bridgeNotes, graph });
    const linkedNotes = Object.keys(graph).filter(r => Object.keys(graph[r]).length), inGraph = new Set(linkedNotes), comps = [], seenC = new Set();
    for (const s of linkedNotes) { if (seenC.has(s)) continue; const q = [s], comp = new Set(); while (q.length) { const v = q.pop(); if (comp.has(v)) continue; comp.add(v); Object.keys(graph[v] || {}).forEach(t => { if (inGraph.has(t)) q.push(t); }); } comp.forEach(x => seenC.add(x)); comps.push(comp.size); }
    const nameSet = p => new Set((personLinks[p] || []).map(x => stemOf(x).toLowerCase())), personRows = Object.entries(N.personPairs).map(([k, n]) => { const [p, r] = k.split("\n"); return [p, r, n]; }).filter(([p, r, n]) => n >= 3 && !nameSet(p).has(stemOf(r).toLowerCase()));
    const twinKeys = new Set(N.twins.map(x => [x[0], x[1]].sort().join("\n"))), hubs = Object.keys(hubDegree || {}).sort((a, b) => hubDegree[b] - hubDegree[a] || pyCmp(a, b));
    const report = { gaps: top, unlinked, evidence, similar: rel, near: [...N.twins, ...near.filter(x => !twinKeys.has([x[0], x[1]].sort().join("\n")))], embedded: T.vectors, knowledge: knowledge.length, linked: linkedNotes.length, components: comps.sort((a, b) => b - a), hubs,
      bridges: Object.keys(T.bc).sort((a, b) => pyRound(T.bc[b], 6) - pyRound(T.bc[a], 6) || pyCmp(a, b)).slice(0, 15).map(r => [r, pyRound(T.bc[r], 4), cid[r] ?? null]),
      said: Object.keys(N.said).filter(r => N.said[r] >= 3).sort((a, b) => N.said[b] - N.said[a] || pyCmp(a, b)).slice(0, 20).map(r => [r, N.said[r]]), personTopics: byName(personRows, TOP_COMENTIONS, skip),
      neglected: knowledge.filter(r => !Object.keys(graph[r] || {}).length && (M[r] || 0) >= 3).sort((a, b) => M[b] - M[a] || pyCmp(a, b)).slice(0, 15).map(r => [r, M[r]]) };
    return { report, cid, gaps: top, pairs, links: out, near, timeline: timeline(N.mentionDays, cid, knowledge, today), strand: strand(N.dayNotes, knowledge), rhythm: rhythm(N.mentionDays, cid), ...mp };
  }
  // the whole analysis in one step, for a desktop that owns topics and for a vault with no analysis file
  function analyseJob(input) {
    const vectors = wordVectors(input.knowledge, input.raw, input.generated), T = topicsJob({ ...input, vectors }), N = notesJob({ ...input, vectors });
    return { T, N, parts: topicParts({ ...input, T, N, graph: input.adj }) };
  }

  // ---- code and notes: git history, file paths and dates only, against the files and components
  // notes mention. repos: [{ name, log, files }] from git (gitArgs); docs: [{ rel, text, edit }]. No git, no repos: the view isn't offered.
  const CODE_DAYS = 365, CODE_EXT = "(?:jsx?|tsx?|py|java|sql|sh|cjs|mjs|css)", CODE_FILE = new RegExp(`\\.${CODE_EXT}$`);
  const SKIP_CODE = /(^|\/)(node_modules|\.next|dist|build|__pycache__|coverage|\.git)\/|package-lock\.json$|\.min\.js$/;
  const POINT_IN_TIME = /Release[- ]Notes|Scopes? of Work|Retrospective|Standup|Show and Tell|\d{4}-\d{2}-\d{2}/i;
  const dayShift = (today, n) => VGShared.shiftDay(today, -n);
  const gitArgs = today => ({ log: ["log", `--since=${dayShift(today, CODE_DAYS)}`, "--no-merges", "--name-only", "--format=@@%ad", "--date=short"], files: ["ls-files"] });
  function codeDocs({ repos: given, docs, today, roots }) {
    const d90 = dayShift(today, 90), repos = [], touches = new Map(), tracked = new Set();
    for (const r of given) { if (!r.log.includes("@@")) continue; repos.push(r.name); let day = null;
      for (const line of r.log.split("\n")) { if (line.startsWith("@@")) day = line.slice(2).trim();
        else if (line.trim() && day && CODE_FILE.test(line) && !SKIP_CODE.test(line)) { const k = `${r.name}/${line.trim()}`; if (!touches.has(k)) touches.set(k, []); touches.get(k).push(day); } }
      for (const f of r.files.split("\n")) if (CODE_FILE.test(f) && !SKIP_CODE.test(f)) tracked.add(`${r.name}/${f}`); }
    if (!repos.length) return { repos: [], roots: roots || [] };
    const files = new Set([...tracked, ...touches.keys()]), byBase = new Map(), byStem = new Map();
    for (const f of files) { const base = VGShared.baseOf(f), low = base.toLowerCase(); if (!byBase.has(low)) byBase.set(low, []); byBase.get(low).push(f);
      const st = base.slice(0, base.lastIndexOf(".")); if (/^[A-Z][a-z]+(?:[A-Z][a-z0-9]+)+$/.test(st) && st.length >= 8) { if (!byStem.has(st)) byStem.set(st, []); byStem.get(st).push(f); } }
    const lowFiles = [...files].map(f => [f, f.toLowerCase()]);
    const resolve = mention => { const m = stripChars(mention, [..."`'\"()[],.:;"]).replace(/\\/g, "/");
      if (m.includes("/")) { const suf = "/" + m.replace(/^[./]+/, "").toLowerCase(), hits = lowFiles.filter(([, l]) => l.endsWith(suf)).map(([f]) => f); return hits.length > 0 && hits.length <= 3 ? hits : []; }
      const hits = byBase.get(m.toLowerCase()) || []; return hits.length === 1 ? hits : []; };
    const pathRe = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_/])((?:[\\p{L}\\p{N}\\p{M}_.\\[\\]@-]+/)*[\\p{L}\\p{N}\\p{M}_.\\[\\]@-]+\\.${CODE_EXT})(?![\\p{L}\\p{N}\\p{M}_])`, "gu"), compRe = /\b([A-Z][a-z]+(?:[A-Z][a-z0-9]+)+)\b/g;
    const docFiles = {}, docEdit = {};
    for (const { rel, text, edit } of docs) { const hit = new Set();
      for (const m of text.matchAll(pathRe)) resolve(m[1]).forEach(f => hit.add(f));
      for (const c of new Set([...text.matchAll(compRe)].map(m => m[1]))) if ((byStem.get(c) || []).length === 1) hit.add(byStem.get(c)[0]);
      if (hit.size) { docFiles[rel] = sorted(hit); docEdit[rel] = edit; } }
    const docsOf = new Map(); for (const [rel, fs] of Object.entries(docFiles)) for (const f of fs) { if (!docsOf.has(f)) docsOf.set(f, []); docsOf.get(f).push(rel); }
    const dirOf = f => f.slice(0, f.lastIndexOf("/")), areas = new Map();
    for (const [f, days] of touches) { const k = dirOf(f); if (!areas.has(k)) areas.set(k, { c90: 0, c365: 0, last: "", files: new Set(), docs: new Set() }); const a = areas.get(k);
      a.c365 += days.length; a.c90 += days.filter(x => x >= d90).length; a.last = [a.last, ...days].sort(pyCmp).pop(); a.files.add(f); }
    for (const [f, rels] of docsOf) if (areas.has(dirOf(f))) rels.forEach(r => areas.get(dirOf(f)).docs.add(r));
    const stable = (list, cmp) => list.map((x, i) => [x, i]).sort((a, b) => cmp(a[0], b[0]) || a[1] - b[1]).map(x => x[0]);
    const areaOut = stable([...areas].filter(([, a]) => a.c365 >= 3).map(([k, a]) => [k, a.c90, a.c365, a.last, a.files.size, sorted(a.docs)]), (x, y) => y[1] - x[1] || y[2] - x[2]).slice(0, 80);
    const behind = [];
    for (const [rel, fs] of Object.entries(docFiles)) { if (POINT_IN_TIME.test(rel)) continue;
      const rows = stable(fs.map(f => { const t = touches.get(f) || []; return [f, t.filter(x => x > docEdit[rel]).length, [...t, ""].sort(pyCmp).pop()]; }).filter(r => r[1]), (x, y) => y[1] - x[1]);
      if (rows.length) behind.push([rel, docEdit[rel], rows.reduce((s, r) => s + r[1], 0), rows.slice(0, 8)]); }
    const hot = stable([...touches].map(([f, d]) => [f, d.length, d.filter(x => x >= d90).length, [...d].sort(pyCmp).pop(), docsOf.get(f) || []]), (x, y) => y[2] - x[2] || y[1] - x[1]).slice(0, 60);
    return { repos, days: CODE_DAYS, areas: areaOut, behind: stable(behind, (x, y) => y[2] - x[2]).slice(0, 60), hot, docs: Object.keys(docFiles).length, files: files.size };
  }
  // ---- what changed since the last run
  function snapshotOf(data) {
    const nodes = data.nodes.filter(n => !n.ghost && !n.person), ids = sorted(nodes.map(n => n.id));
    return { date: data.date, clusters: Object.fromEntries(data.clusters.map(c => [String(c.id), c.name])), gaps: sorted(data.gaps.map(g => `${g.a}|${g.b}`)),
      suggested: sorted(data.links.filter(l => l.kind === "gap" || l.kind === "similar").map(l => `${l.source}|${l.target}`)), recent: sorted(nodes.filter(n => n.recent > 0).map(n => n.id)), notes: ids,
      linked_notes: nodes.filter(n => !n.isolated).length, cluster_of: Object.fromEntries(nodes.filter(n => n.cluster >= 0).map(n => [n.id, n.cluster])) };
  }
  function changesFrom(cur, prev, links) {
    if (!prev) return { since: null };
    const linked = new Set(links.filter(l => l.kind === "link").map(l => [l.source, l.target].sort(pyCmp).join("|"))), P = k => new Set(prev[k] || []), minus = (a, b) => sorted([...a].filter(x => !b.has(x)));
    const cg = new Set(cur.gaps), cr = new Set(cur.recent), cn = new Set(cur.notes);
    return { since: prev.date, linked_delta: cur.linked_notes - (prev.linked_notes ?? cur.linked_notes), new_notes: minus(cn, P("notes")).slice(0, 30),
      new_clusters: Object.keys(cur.clusters).filter(k => !(k in (prev.clusters || {}))).map(k => cur.clusters[k]), gone_clusters: Object.entries(prev.clusters || {}).filter(([k]) => !(k in cur.clusters)).map(([, v]) => v),
      gaps_closed: minus(P("gaps"), cg), gaps_new: minus(cg, P("gaps")), acted: [...P("suggested")].filter(p => linked.has(p.split("|").sort(pyCmp).join("|"))).slice(0, 30),
      quiet: minus(P("recent"), cr).slice(0, 20), active: minus(cr, P("recent")).slice(0, 20) };
  }

  // ---- the written reports: text only. The plugin writes
  // them, and a row a person ticks in the map report is applied by the plugin's own actions.
  const noteLink = r => `[[${stemOf(r)}]]`, pyFloat = x => (Number.isInteger(x) ? x.toFixed(1) : String(x));
  const pyJson = v => (Array.isArray(v) ? `[${v.map(pyJson).join(", ")}]` : v && typeof v === "object" ? `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${pyJson(x)}`).join(", ")}}` : JSON.stringify(v));
  const clusterLine = c => `**C${c.id}** (${c.size} notes · \`${c.folder}\`) — ${c.core.slice(0, 3).map(noteLink).join(", ")}`;
  const evidenceLine = (ev, x, y, indent) => { for (const [, path, line] of ev[`${x}|${y}`] || ev[`${y}|${x}`] || []) if (line) return [`${indent}- e.g. ${noteLink(path)}: “${line}”`]; return []; };
  function gapsReport({ R, T, date, since, used }) {
    const info = T.topics, by = new Map(info.map(c => [c.id, c])), L = ["---", "type: report", `created: ${date}`, "tags:", "  - meta/cleanup", "---", "", `# Gaps & Bridges — ${date}`, "",
      "Local, InfraNodus-style structure report. **Clusters** come from links between knowledge notes; **gaps** are cluster pairs that your journals/standups keep mentioning together (or that share tags few other clusters carry) but that link less than two clusters their size usually do. Suggestions only — nothing was edited.", "",
      `- Daily notes used: **${used}** (since ${since || "the beginning"}; links plus plain-text mentions of titles/aliases; carried-over lines and repeated template link lists counted once)`,
      `- Knowledge notes: **${R.knowledge}** · linked: **${R.linked}** · no links to other knowledge notes: **${R.knowledge - R.linked}**`,
      `- Clusters (≥3 notes): **${info.length}** · connected components: ${R.components.slice(0, 6).join(", ")}`,
      `- Hubs excluded from clustering: ${R.hubs.length} (${R.hubs.slice(0, 6).map(noteLink).join(", ")}…)`, "", "## Gaps — related but unlinked topic clusters"];
    if (!R.gaps.length) L.push("- none found");
    for (const g of R.gaps) { const why = []; if (g.comentions) why.push(`${g.comentions} co-mentions in daily notes`); if (g.shared_tags.length) why.push("shared tags " + g.shared_tags.map(t => `\`${t}\``).join(", "));
      L.push(`- ${clusterLine(by.get(g.a))}`, `  ↔ ${clusterLine(by.get(g.b))}`, `  - ${why.join("; ")} · only **${g.links}** link(s) between them`);
      for (const [x, y, n] of g.suggest) L.push(`  - [ ] consider linking ${noteLink(x)} ↔ ${noteLink(y)} (${n}× together in daily notes)`, ...evidenceLine(R.evidence, x, y, "    ")); }
    L.push("", "## Bridge notes — what holds topics together", "_Most routes between topics run through these notes: neglecting them splits the graph. Keep them current._", "");
    for (const [r, score, c] of R.bridges) L.push(`- ${noteLink(r)} — ${pyFloat(score)}${c != null ? ` (C${c})` : ""}`);
    L.push("", "## Frequently co-mentioned, never linked", "_Pairs linked from the same daily notes again and again, with no direct link between them._", "");
    for (const [x, y, n] of R.unlinked) L.push(`- [ ] ${noteLink(x)} ↔ ${noteLink(y)} — ${n}×`, ...evidenceLine(R.evidence, x, y, "  "));
    L.push("", "## Similar notes, never linked");
    if (R.embedded) { L.push(`_Each note is in the other's top ${SEMANTIC_TOP_K} by the unusual words they share (${R.embedded} notes compared), with no direct link. Catches related notes that never show up in the same daily note._`, "");
      if (R.similar.length) R.similar.forEach(([x, y, , why]) => L.push(`- [ ] ${noteLink(x)} ↔ ${noteLink(y)} — ${why}`)); else L.push("- none");
      if (R.near.length) L.push("", "## Possible duplicates under different names", `_Similarity ≥ ${DUPLICATE_SIMILARITY} (same-name copies score 0.93–0.999). The duplicate scan only compares same-name files, so these are new. Judgment only — never merged automatically._`, "", ...R.near.map(x => `- [ ] \`${x[0]}\` ↔ \`${x[1]}\` — ${x[3] === "text" ? "same text, " : ""}${pyFloat(x[2])}`));
    } else L.push("- none");
    if (R.said.length) L.push("", "## Mentioned in daily notes, never linked there", "_Daily notes that name a topic in plain text (title, context name or alias) without linking it — the topic's note never hears about that work. Linking the first mention in a standup fixes it._", "", ...R.said.slice(0, 12).map(([r, n]) => `- ${noteLink(r)} — named in ${n} daily notes without a link`));
    if (R.personTopics.length) L.push("", "## People ↔ topics, unlinked", "_Person and note named together in ≥3 daily notes, but neither links the other. Candidates for the person's \"Current Projects & Relations\" section._", "", ...R.personTopics.map(([p, r, n]) => `- [ ] ${noteLink(p)} ↔ ${noteLink(r)} — ${n}×`));
    if (R.neglected.length) L.push("", "## Talked about, but isolated", "_Mentioned in ≥3 daily notes yet linked to no other knowledge note._", "", ...R.neglected.map(([r, n]) => `- ${noteLink(r)} — ${n} daily mentions`));
    L.push("", "## Topic clusters", "");
    for (const c of info.slice(0, 12)) L.push(`- ${clusterLine(c)}${c.tags.length ? ` · tags: ${c.tags.map(t => `\`${t}\``).join(", ")}` : ""}`);
    return L.join("\n") + "\n";
  }
  // where a new map goes: where most of its topic lives, named for that folder when it's a real topic folder
  function suggestMapPath(ms, name, taken, { inbox, notTops }) {
    const usable = ms.filter(m => m.includes("/") && !notTops.includes(m.split("/")[0])), folders = new Map(); usable.forEach(m => bump(folders, m.slice(0, m.lastIndexOf("/"))));
    const folder = folders.size ? mostCommon(folders) : inbox, n = folders.size ? folders.get(folder) : 0, leaf = VGShared.baseOf(folder).replace(/^\d+[-_ ]*/, "").replace(/-/g, " ").trim();
    let out; if (ms.filter(m => m.endsWith(" - Context.md")).length >= 5) out = "Project Contexts"; else if ((folder.match(/\//g) || []).length >= 1 && n >= 0.5 * ms.length && !["active", "archive", "user stories"].includes(leaf.toLowerCase())) out = leaf; else out = name.split(" · ").slice(0, 2).join(" ");
    while (taken.has(`${out} MOC`.toLowerCase())) out += " " + name.split(" · ").pop();
    taken.add(`${out} MOC`.toLowerCase()); return [folder, out];
  }
  const DRIFT_ROWS = 12, NEW_MOC_MIN = 6, OVERLAP = 0.5, MIN_MAP_WORDS = 3000;
  const actRow = (text, act) => `- [ ] ${text} %%act:${pyJson(act)}%%`;
  function mapReport({ P, T, raw, tags, knowledge, date, inbox, notTops, min_claim, moveTarget }) {
    const D = P.detail, mocs = D.mocs, info = new Map(T.topics.map(c => [c.id, c])), bc = T.bc, sizes = new Map(T.topics.map(c => [c.id, c.size])), owner = new Map(Object.entries(D.owner).map(([c, p]) => [Number(c), mocs.find(m => m.path === p)])), membersOf = new Map(T.topics.map(c => [c.id, Object.keys(P.cid).filter(r => P.cid[r] === c.id)]));
    Object.values(mocs).forEach(m => { m.memberSet = m.memberSet || new Set(m.members); m.staticSet = m.staticSet || new Set(m.fixed); });
    const wordsOf = r => (String(raw[r] || "").match(/[\p{L}\p{N}\p{M}_]+/gu) || []).length, dated = r => /\d{4}-\d{2}-\d{2}/.test(VGShared.baseOf(r));
    const catchallPaths = new Set(Object.keys(bc).filter(r => wordsOf(r) > MIN_MAP_WORDS && (dated(r) || !r.includes("/")) && bc[r] > 0.1));
    const bySize = [...info.keys()].sort((a, b) => sizes.get(b) - sizes.get(a)), byBc = (a, b) => (bc[b] || 0) - (bc[a] || 0);
    const stable = (list, cmp) => list.map((x, i) => [x, i]).sort((a, b) => cmp(a[0], b[0]) || a[1] - b[1]).map(x => x[0]);
    const L = ["---", "type: report", `created: ${date}`, "tags:", "  - meta/cleanup", "---", "", `# MOC Alignment — ${date}`, "",
      "Do the maps of content match the topic clusters the graph finds? Tick rows to approve; **Apply ticked rows** in Vault Graph's map view applies **only ticked rows**, with Undo, and only appending. Edit the names/paths in a row before ticking if you like.", "",
      "MOC members = notes it links to **plus** notes its Dataview queries pull in (folder/tag `FROM`; `WHERE` filters ignored).", "", "## Topic clusters and their MOC", "", "| Cluster | Notes | MOC | Covered |", "|---|---|---|---|"];
    for (const c of bySize) { const m = owner.get(c), cov = m ? `${membersOf.get(c).filter(r => m.memberSet.has(r)).length}/${sizes.get(c)}` : "—";
      let weak = ""; if (!m) { const w = mocs.filter(x => !x.nav && (x.per[c] || 0) >= min_claim).reduce((b, x) => (!b || x.per[c] > b.per[c] ? x : b), null); if (w) weak = ` (closest: ${noteLink(w.path)}, ${w.per[c]}/${sizes.get(c)})`; }
      L.push(`| C${c} ${info.get(c).name} | ${sizes.get(c)} | ${m ? noteLink(m.path) : `**none**${weak}`} | ${cov} |`); }
    const nav = mocs.filter(m => m.nav); if (nav.length) L.push("", "Navigation hubs (span many topics — fine as indexes, not as topic maps): " + nav.map(m => noteLink(m.path)).join(", "));
    L.push("", "## Catch-all notes posing as bridges", "", "_Task dumps link everywhere, so they win \"most connecting\" and fill the Neural core. Treat them as hubs._", "");
    const ranked = stable(Object.keys(bc), byBc); let flagged = 0;
    for (const r of ranked.slice(0, 10)) { const w = wordsOf(r); if (w > MIN_MAP_WORDS && (dated(r) || !r.includes("/"))) { flagged++; L.push(`- ${noteLink(r)} — most connecting ${bc[r].toFixed(3)} (next best ${bc[ranked[r === ranked[0] ? 1 : 0]].toFixed(3)}), ${w} words`, "  " + actRow(`treat ${noteLink(r)} as a hub (add tag \`meta/hub\`)`, { op: "tag", path: r, tag: "meta/hub" }));
        if (!r.includes("/")) L.push("  " + actRow(`move ${noteLink(r)} into \`${moveTarget}/\` (it's a root stray)`, { op: "move", path: r, to: moveTarget })); } }
    for (const r of sorted(knowledge.filter(x => (tags[x] || []).includes("meta/moc")))) { flagged++; L.push(`- ${noteLink(r)} is tagged as a MOC but counted as a topic note — fixed automatically once the analysis treats \`meta/moc\` as a hub (no edit needed)`); }
    if (!flagged) L.push("- none");
    L.push("", "## Overlapping MOCs", "", "_Two MOCs sharing most of their notes. Merge = the other gets a \"superseded by\" callout and its links not already in the canonical one are appended there. Nothing is deleted._", "");
    let over = 0; const key = m => stemOf(m.path).toLowerCase().replace(/(moc|hub|documentation|index)/g, "").replace(/[^a-z]/g, "");
    for (const x of mocs) for (const y of mocs) { if (pyCmp(x.path, y.path) >= 0 || x.nav || y.nav || !x.members.length || !y.members.length) continue;
      const shared = x.members.filter(r => y.memberSet.has(r)).length / Math.min(x.members.length, y.members.length); if (shared < OVERLAP && key(x) !== key(y)) continue;
      const [canon, other] = [x, y].sort((a, b) => b.members.length - a.members.length || pyCmp(a.path, b.path)); over++; const extra = sorted(other.fixed.filter(r => !canon.memberSet.has(r)));
      L.push(`- ${noteLink(other.path)} (${other.members.length} notes) overlaps ${noteLink(canon.path)} (${canon.members.length} notes) — ${Math.round(100 * shared)}% shared`, "  " + actRow(`merge ${noteLink(other.path)} into ${noteLink(canon.path)} (${extra.length} links to carry over)`, { op: "merge", path: other.path, into: canon.path, links: extra })); }
    if (!over) L.push("- none");
    L.push("", "## Topics with no MOC", "", "_Creates a MOC (tagged `meta/moc`, `type: moc`) listing the cluster's notes below a generated marker, so the graph can refresh it later. Rename before ticking if the suggested name is off._", "");
    let none = 0; const taken = new Set(mocs.map(m => stemOf(m.path).toLowerCase()));
    for (const c of bySize) { if (owner.has(c) || sizes.get(c) < NEW_MOC_MIN) continue; none++; const [folder, name] = suggestMapPath(membersOf.get(c), info.get(c).name, taken, { inbox, notTops }), core = stable(membersOf.get(c), byBc).slice(0, 5);
      L.push(`- C${c} **${info.get(c).name}** — ${sizes.get(c)} notes, e.g. ${core.slice(0, 3).map(noteLink).join(", ")}`, "  " + actRow(`create \`${folder}/${name} MOC.md\``, { op: "create", cluster: c, path: `${folder}/${name} MOC.md`, name, core })); }
    if (!none) L.push("- none");
    const mapPaths = new Set([...mocs.map(m => m.path), ...catchallPaths]);
    L.push("", "## MOC drift — notes in the topic that its MOC misses", "", "_Ticked notes are appended to the MOC under \"## Also in this topic (added <date>)\"._", "");
    for (const c of [...owner.keys()].sort((a, b) => sizes.get(b) - sizes.get(a))) { const m = owner.get(c), missing = (D.missing[c] || []).filter(r => !mapPaths.has(r)); if (!missing.length) continue;
      L.push(`### ${noteLink(m.path)} → C${c} ${info.get(c).name} (${missing.length} missing)`); missing.slice(0, DRIFT_ROWS).forEach(r => L.push(actRow(noteLink(r), { op: "add", moc: m.path, note: r })));
      if (missing.length > DRIFT_ROWS) L.push(`- …and ${missing.length - DRIFT_ROWS} more (see the graph's MOC coverage view)`); L.push(""); }
    L.push("## Bridge notes for the biggest gaps", "", `_Drafts a note in \`${inbox}/\` with \`type: bridge\` and \`bridges:\` pointing at both MOCs; the graph puts bridge notes in the Neural core. File it once it's written._`, "");
    for (const g of P.report.gaps.slice(0, 5)) { const mi = owner.get(g.a), mj = owner.get(g.b); if ((mi && mj && mi.path === mj.path) || info.get(g.a).name === info.get(g.b).name) continue;
      L.push(actRow(`bridge **${info.get(g.a).name}** ↔ **${info.get(g.b).name}** (${g.comentions} co-mentions, ${g.links} links)`, { op: "bridge", a: g.a, b: g.b, moc_a: mi ? mi.path : null, moc_b: mj ? mj.path : null, name_a: mi ? mi.title : info.get(g.a).name, name_b: mj ? mj.title : info.get(g.b).name, suggest: g.suggest.map(([x, y]) => [x, y]), core_a: stable(membersOf.get(g.a), byBc).slice(0, 5), core_b: stable(membersOf.get(g.b), byBc).slice(0, 5) })); }
    return L.join("\n") + "\n";
  }
  // what ticking a map report's row writes: the text only, the plugin does the writing
  const ACT_ROW = /^\s*- \[([ xX\-])\] (.*?)%%act:(\{.*?\})%%/gm, MAP_MARK = "%% vault-graph:generated";
  const linkedIn = (text, note) => { const st = stemOf(note).toLowerCase(); for (const m of String(text).matchAll(/\[\[([^\]|#]+)/g)) { let t = m[1].trim().replace(/\\+$/, "").split(/[\\/]/).pop().toLowerCase(); if (t.endsWith(".md")) t = t.slice(0, -3); if (t === st) return true; } return false; };
  const appendSection = (text, heading, body) => { const nl = text.includes("\r\n") ? "\r\n" : "\n";
    if (text.includes(heading)) { const at = text.indexOf(heading) + heading.length; let end = text.indexOf(nl + "#", at); if (end < 0) end = text.length; return text.slice(0, end).trimEnd() + nl + body.join(nl) + nl + text.slice(end); }
    return text.trimEnd() + nl + nl + heading + nl + nl + body.join(nl) + nl; };
  const underFrontmatter = (text, line) => { const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(text); return m ? text.slice(0, m[0].length) + line + text.slice(m[0].length) : line + text; };
  const mapNote = (name, ms, date) => ["---", `created: ${date}`, "tags:", "  - meta/moc", "type: moc", "---", "", `# ${name}`, "", "> Map of content. Write an overview here; everything below the marker is regenerated by Vault Graph.", "", MAP_MARK, "", "## Core", ...ms.slice(0, 6).map(r => `- ${noteLink(r)}`), "", "## All notes", ...ms.map(r => `- ${noteLink(r)}`), ""].join("\n");
  const bridgeNote = (act, name, date) => { const mocs = [act.moc_a, act.moc_b].filter(Boolean).map(x => `  - "${noteLink(x)}"`), body = ["---", `created: ${date}`, "type: bridge", ...(mocs.length ? ["bridges:", ...mocs] : []), "---", "", `# ${name}`, "", "> Drafted from the MOC alignment report. These topics come up together in your daily notes but barely link. Fill this in, then link it from both MOCs.", "", `## ${act.name_a}`, ...act.core_a.map(r => `- ${noteLink(r)}`), "", `## ${act.name_b}`, ...act.core_b.map(r => `- ${noteLink(r)}`), ""];
    if (act.suggest.length) body.push("## Where they already meet", ...act.suggest.map(([x, y]) => `- ${noteLink(x)} ↔ ${noteLink(y)}`), ""); body.push("## Questions", `- How does ${act.name_a} depend on ${act.name_b}, or the other way round?`, "- Which decisions in one changed the other?", "- Is there a process or person that already connects them?", "", "## Notes", ""); return body.join("\n"); };
  const rowsOf = text => [...String(text).matchAll(ACT_ROW)].map(m => { let act = null; try { act = JSON.parse(m[3]); } catch (e) { /* a row edited by hand into nothing readable */ } return { state: m[1], label: m[2].trim(), act, at: m.index }; });
  // The weekly note: what's heating up, what's waiting, which keystone notes are going stale, when each topic comes up
  const WD_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  function stateNote(d, { levels, isRecord, topicWeather }) {
    const notes = d.nodes.filter(n => !n.person && !n.moc), cname = new Map(d.clusters.map(c => [c.id, c.label || c.name])), stale = (d.quality || {}).stale_days ?? 180, names = {}; notes.forEach(n => { names[n.name] = (names[n.name] || 0) + 1; });
    const link = n => (names[n.name] > 1 ? `[[${n.id.slice(0, -3)}|${n.name}]]` : `[[${n.name}]]`), linked = notes.filter(n => !n.isolated).length;
    const L = ["---", `created: ${d.date}`, "type: report", "tags:", "  - meta/cleanup", "---", "", `# State of the vault: ${d.date}`, "", "_Written by Vault Graph from the same data as its maps. \"Unchanged\" means the note's text, not its file date (bulk link and tag passes don't count)._", "",
      `**${notes.length} notes** · ${linked} linked · ${notes.length - linked} unlinked · ${d.clusters.length} topics · ${notes.filter(n => (n.age || 0) > stale).length} unchanged for ${stale}+ days`, ""];
    const T = d.timeline || { clusters: {} }, w = [];
    for (const [c, ser] of Object.entries(T.clusters)) { if (ser.length < 6 || !cname.has(+c)) continue; const t = topicWeather(ser, ser.length); w.push([t.ratio, +c, t.recent, t.base, t.storm]); }
    const desc = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; }; w.sort(desc);
    L.push("## Weather: what your daily notes are talking about", "");
    const hot = w.filter(x => x[0] >= 1.4 && x[2] >= 1).slice(0, 4), cold = [...w].sort((a, b) => desc(b, a)).filter(x => x[0] <= 0.6 && x[3] >= 1).slice(0, 3);
    if (hot.length) hot.forEach(([r, c, rec, base, storm]) => L.push(`- 🔴 **${cname.get(c)}**: ${r.toFixed(1)}× its usual over the last three weeks (${rec.toFixed(1)} vs ${base.toFixed(1)} mentions a week)${storm ? " · ⛈ burst this week" : ""}`)); else L.push("- Nothing unusually busy.");
    cold.forEach(([, c, rec, base]) => L.push(`- 🔵 **${cname.get(c)}** has gone quiet (${rec.toFixed(1)} vs ${base.toFixed(1)} a week)`)); L.push("");
    const tn = notes.filter(n => n.taskAge != null).map((n, i) => [n, i]).sort((a, b) => b[0].taskAge - a[0].taskAge || a[1] - b[1]).map(x => x[0]);
    L.push("## Open tasks", "", `${notes.reduce((s, n) => s + (n.tasks || 0), 0)} open tasks in ${notes.filter(n => n.tasks).length} notes · ${tn.filter(n => n.taskAge > 90).length} notes with tasks waiting 90+ days. Oldest:`, "");
    tn.slice(0, 5).forEach(n => { const [t, since] = n.taskItems[0]; L.push(`- ${link(n)}: “${cpTake(t, 80)}” · waiting since ${since} (${n.taskAge} days)`); }); L.push("");
    const lv0 = levels(notes.filter(n => !n.isolated)), lvl = lv0 instanceof Map ? Object.fromEntries(lv0) : lv0, adj = new Map();   // the shared rule gives a Map
    for (const l of d.links) if (l.kind === "link" && l.source in lvl && l.target in lvl) { if (!adj.has(l.source)) adj.set(l.source, new Set()); if (!adj.has(l.target)) adj.set(l.target, new Set()); adj.get(l.source).add(l.target); adj.get(l.target).add(l.source); }
    const deps = x => { const seen = new Set([x]), q = [x]; while (q.length) { const y = q.pop(); (adj.get(y) || []).forEach(m => { if (!seen.has(m) && lvl[m] > lvl[y]) { seen.add(m); q.push(m); } }); } return seen.size - 1; };
    const ks = notes.filter(n => n.id in lvl && (n.age || 0) > stale && !isRecord(n)).map((n, i) => [deps(n.id), n, i]).sort((a, b) => b[0] - a[0] || (b[1].age || 0) - (a[1].age || 0) || a[2] - b[2]).filter(x => x[0] >= 3);
    L.push("## Food web: keystone notes at risk", "", "_Notes many others depend on whose text hasn't changed in a long while: worth a look, or a `Still current` in the graph._", "");
    if (ks.length) ks.slice(0, 6).forEach(([k, n]) => L.push(`- ${link(n)}: ${k} notes depend on it · unchanged for ${n.age} days`)); else L.push("- None: every note others lean on is current."); L.push("");
    const rh = d.rhythm || {}; if (Object.keys(rh).length) { const tot = new Array(7).fill(0); Object.values(rh).forEach(v => v.wd.forEach((x, i) => { tot[i] += x; }));
      L.push("## Heat clock: when you work on what", "", `Busiest day: **${WD_NAMES[tot.indexOf(Math.max(...tot))]}**.`, "");
      WD_NAMES.slice(0, 5).forEach((day, i) => { const tops = Object.entries(rh).filter(([c, v]) => cname.has(+c) && v.wd.reduce((a, b) => a + b, 0) >= 5).map(([c, v]) => [v.wd[i] / Math.max(1, v.wd.reduce((a, b) => a + b, 0)), +c]).sort(desc).slice(0, 2); if (tops.length) L.push(`- ${day}: ${tops.map(([, c]) => cname.get(c)).join(", ")}`); }); L.push(""); }
    if ((d.gaps || []).length) { L.push("## Gaps: topics that belong together but barely link", ""); d.gaps.slice(0, 3).forEach(g => L.push(`- ${cname.get(g.a) ?? g.a} ↔ ${cname.get(g.b) ?? g.b} · ${VGShared.gapWhy(g)}`)); L.push(""); }
    const ch = d.changes; if (ch && Object.keys(ch).length) { const plus = n => (n >= 0 ? `+${n}` : String(n)); L.push(`## Since ${ch.since === undefined ? "last run" : ch.since === null ? "None" : ch.since}`, "", `- ${plus(ch.linked_delta || 0)} linked notes · ${(ch.new_notes || []).length} new notes · ${(ch.gaps_closed || []).length} gaps closed · ${(ch.acted || []).length} suggestions acted on`, ""); }
    L.push("## Maps", "", "_Run **Vault Graph: Add map snapshots to the latest State of the vault note** in Obsidian to add pictures here._", "");
    return L.join("\n");
  }

  // A job in a worker, so the app stays free while it runs (seconds on a big vault; a phone is slower). If a worker can't
  // start, it runs here.
  const stats = { via: null };
  const JOBS = { topicsJob, notesJob, analyseJob, codeDocs };
  const run = (name, input) => VGShared.offThread({ makers: { VGEngineMake }, listen: "e => { postMessage(VGEngineMake()[e.data.name](e.data.input)); }", message: { name, input }, here: () => JOBS[name](input), label: `${name} is`, stats });

  return { wordVectors, similarLinks, rankGaps, gapsReport, mapReport, stateNote, rowsOf, linkedIn, appendSection, underFrontmatter, mapNote, bridgeNote, nodeTags, isAttachment: t => ATTACHMENT.test(t), dayShift, codeDocs, gitArgs, snapshotOf, changesFrom, run, stats, topicsJob, notesJob, analyseJob, topicParts, closestPassages, timeline, rhythm, mapsOf, mentionPass, taskAges, datedSeries, followThrough, textTwins, similarPairs, byName, mostlyCode, pyCmp, pyRandom, louvain, absorbSmall, betweenness, fsum, dot, stemOf, seriesKey, parseAjson, embeddings, topNeighbours, cohesionGraph,
    noteWords, topicWords, topicsOf, topicGraph, frontmatterTags, wantedNotes, sharedPairs, cleanTitle, readableNames, stacks, withStack, label, stableIds, titleCase };
};
const VGEngine = VGEngineMake();
