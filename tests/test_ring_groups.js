// The attention rings are regrouped at every drawn frame. The rule stops a pass early once it has too many groups; this checks that
// the groups are exactly those of a plain version that finishes every pass, on random screens, and that a crowded one costs less.
//   node tests/test_ring_groups.js
const build = require("../build"), env = require("./env"), { checks, finish } = require("./kit");
const R = new Function(`${build.rulesSource(env.rules)}; return VGRules;`)();
const { fails, check } = checks();

function plain(items, gap, max) {
  const group = gap => { const out = [];
    for (const it of items) {
      const g = out.find(c => Math.hypot(c.x0 - it.x, c.y0 - it.y) < gap);
      if (g) { g.ids.push(it.id); g.sx += it.x; g.sy += it.y; } else out.push({ ids: [it.id], x0: it.x, y0: it.y, sx: it.x, sy: it.y });
    }
    return out; };
  let out = group(gap);
  while (max && out.length > max && gap < 2000) { gap *= 1.3; out = group(gap); }
  return out.map(g => ({ ids: g.ids, x: g.sx / g.ids.length, y: g.sy / g.ids.length }));
}
let seed = 20261223;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const screen = (n, w, h) => Array.from({ length: n }, (_, i) => ({ id: "n" + i, x: rnd() * w, y: rnd() * h }));

let merged = 0;
for (let i = 0; i < 300; i++) {
  // every tenth screen is far wider than the widest gap, so the groups never fit and the last pass has to be a whole one
  const wide = i % 10 === 0, items = screen(Math.floor(rnd() * 200), wide ? 60000 : 1200, wide ? 60000 : 800), max = i % 4 === 1 ? undefined : 1 + Math.floor(rnd() * 28);
  const got = R.ringClusters(items, 18, max), want = plain(items, 18, max);
  if (want.length < items.length) merged++;
  if (JSON.stringify(got) !== JSON.stringify(want)) check(`random screen ${i}: the same groups`, got, want);
}
check("the random screens do hold groups", merged > 150, true);

// counted, not timed: the reads of a note's place are the same on every computer
let reads = 0;
const crowded = screen(400, 1200, 800), counted = crowded.map(p => ({ id: p.id, get x() { reads++; return p.x; }, y: p.y }));
const whole = crowded.map(p => ({ id: p.id, get x() { reads++; return p.x; }, y: p.y }));
R.ringClusters(counted, 18, 24); const quick = reads; reads = 0;
plain(whole, 18, 24); const slow = reads;
check(`400 flagged notes: at most half the comparisons (${quick} against ${slow})`, quick * 2 <= slow, true);
finish(fails, `the ring groups match the plain version on 300 random screens; ${quick} comparisons against ${slow} when crowded`);
