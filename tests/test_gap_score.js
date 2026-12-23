#!/usr/bin/env node
// What makes two topics a gap (VGEngine.rankGaps), on numbers worked out by hand. Found on the real vault, 2026-12-13: the
// top gap was two topics with 23 links, twice what two topics their size usually have, ranked first because they shared
// tags nearly every topic carries. A tag most topics carry doesn't relate two of them, and links count against a gap
// compared with what is usual for two topics that size, not on a fixed scale that barely moves for big topics.
//   node tests/test_gap_score.js        exit 0 = pass
const { checks, finish } = require("./kit");
const E = new Function(`${require("../build").engineSource()}; return VGEngine;`)();
const { fails, check } = checks();
check("the engine has one gap rule", typeof E.rankGaps, "function");

// four topics of 10 notes. 60 links between topics over 6 pairs of 10 x 10 notes: 0.1 a note pair, so about 10 is usual.
const m = o => new Map(Object.entries(o));
const everywhere = ["project/office", "project/infrastructure", "technology/aws", "feature/reports", "project/kiosk", "technology/bash", "project/console", "feature/inventory"];
const printers = ["hardware/printer", "hardware/scanner", "technology/zebra", "feature/labels"];
const input = { sizes: [10, 10, 10, 10],
  tagSets: [new Set(everywhere), new Set(everywhere), new Set([...everywhere, ...printers]), new Set([...everywhere, ...printers])],
  links: m({ "0,1": 25, "1,2": 20, "0,3": 10, "2,3": 5 }),
  assoc: m({ "0,2": 0.3, "1,2": 0.3 }),
  days: m({ "0,2": 2, "1,2": 3 }) };
if (typeof E.rankGaps === "function") {
  const got = E.rankGaps(input).map(g => ({ pair: `${g.i},${g.j}`, score: g.score, links: g.links, usual: g.usual, comentions: g.comentions, shared: g.shared }));
  check("ranked by how related, over links compared with the usual", got, [
    // named together (10 x 0.3 = 3), no links: 3 / (1 + 0)
    { pair: "0,2", score: 3, links: 0, usual: 10, comentions: 2, shared: [] },
    // the same telling tags and no others (all 4 of 4 shared: 3), linked half as much as usual: 3 / (1 + 0.5)
    { pair: "2,3", score: 2, links: 5, usual: 10, comentions: 0, shared: ["feature/labels", "hardware/printer", "hardware/scanner", "technology/zebra"] },
    // 1,2 is named together as much as 0,2, but has twice the usual links: joined already, not a gap (on the real vault,
    // 2026-12-23, all four listed gaps had two to four times the usual links)
    // 0,1 shares eight tags, but every topic carries them: not a gap
  ]);
  // two big topics with many tags each, four of them shared: a small share of their tags, so not related by tags
  const own = (k, n) => Array.from({ length: n }, (_, x) => `technology/${k}${x}`), wide = [new Set([...printers, ...own("a", 16)]), new Set([...printers, ...own("b", 16)]), new Set(own("c", 3)), new Set(own("d", 3))];
  check("four shared tags out of 36 don't make a gap", E.rankGaps({ ...input, assoc: m({}), days: m({}), tagSets: wide }), []);
  // random topics: more links never make a pair more of a gap, and a tag on every topic never changes one
  let worse = 0, tagged = 0, joined = 0, found = 0;
  for (let n = 0; n < 300; n++) {
    const r = k => Math.floor(Math.random() * k), sizes = [2 + r(60), 2 + r(60), 2 + r(60)], keys = ["0,1", "0,2", "1,2"];
    const links = m(Object.fromEntries(keys.map(k => [k, r(40)]))), assoc = m(Object.fromEntries(keys.map(k => [k, Math.random()]))), days = m({});
    const tags = [0, 1, 2].map(() => new Set(["project/all", ...(r(2) ? ["hardware/x"] : [])]));
    const at = (list, k) => (list.find(g => `${g.i},${g.j}` === k) || { score: 0 }).score, base = E.rankGaps({ sizes, links, assoc, days, tagSets: tags });
    // no pair with the usual links or more is ever listed
    const all = keys.reduce((a, q) => a + links.get(q), 0), room = keys.reduce((a, q) => a + sizes[q[0]] * sizes[q[2]], 0);
    for (const g of E.rankGaps({ sizes, links, assoc, days, tagSets: tags })) { found++; if (g.links && g.links >= all / room * sizes[g.i] * sizes[g.j]) joined++; }
    // more links on one pair, the others unchanged (the usual rate rises a little with them, which only lowers the score further)
    const k = keys[r(3)], more = new Map(links); more.set(k, links.get(k) + 1 + r(20));
    if (at(E.rankGaps({ sizes, links: more, assoc, days, tagSets: tags }), k) > at(base, k) + 1e-9) worse++;
    const extra = tags.map(s => new Set([...s, "project/also-everywhere"]));
    if (keys.some(q => at(E.rankGaps({ sizes, links, assoc, days, tagSets: extra }), q) !== at(base, q))) tagged++;
  }
  check("random topics gave some gaps to check", found > 100, true);
  check("a pair with the usual links or more is never a gap", joined, 0);
  check("adding links to a pair never raises its score", worse, 0);
  check("a tag every topic carries never changes a score", tagged, 0);
}
finish(fails, "a gap is two related topics that link less than topics their size usually do", "gap score");
