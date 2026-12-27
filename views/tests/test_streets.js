// Lit streets: which districts the notes join (a hand-built vault with a known answer), and a route between two buildings
// that keeps to the streets, in every town plan.
//   node tests/test_streets.js
import { checks } from "./kit.js";
import { crossings, streetGraph, MOST_ROUTES } from "../src/streets.js";
import { PLANS, townPlan, offLine } from "../src/townplans.js";

const { ok, same, done } = checks("streets");

// districts: a* = 0, b* = 1, c* = 2; "map" takes no part
const district = id => ({ a: 0, b: 1, c: 2 })[id[0]] ?? null;
const link = (source, target, kind = "link") => ({ source, target, kind });
const links = [
  link("a1", "b1"), link("a1", "b2"), link("b2", "a2"), link("a1", "b3"), link("b3", "a1"),   // 0-1: four links (a1-b3 both ways is one)
  link("c1", "a1"), link("a3", "c1"),                                                          // 0-2: two links
  link("b1", "c1"),                                                                           // 1-2: one link, too few
  link("a1", "a2"), link("map", "b1"), link("a2", "b9", "wanted"),                            // inside a topic, from a map, wanted
];
same("the most joined pair comes first, each with the note on either side that carries most", crossings(links, district), [
  { a: 0, b: 1, n: 4, ends: ["a1", "b2"] },   // b2 and b3 carry... b2 has two (a1, a2)
  { a: 0, b: 2, n: 2, ends: ["a1", "c1"] },
]);
const many = Array.from({ length: 20 }, (_, i) => i).flatMap(i => [link(`x${i}`, `y${i}`), link(`x${i}z`, `y${i}z`)]);
same("no more routes than a town can carry", crossings(many, id => (id[0] === "x" ? 0 : Number(id.match(/\d+/)[0]) + 1)).length, MOST_ROUTES);

const sizes = [60, 50, 40, 30, 20, 16, 12, 10, 8, 6, 5, 4];
for (const p of PLANS) {
  const town = townPlan(p.id, sizes.map(n => ({ n, hall: true }))), graph = streetGraph(town.roads);
  const spots = town.blocks.map(b => [b.lots[0].x, b.lots[0].z]);
  let off = 0, short = [], leaps = [];
  // which streets touch which, worked out here: a long step is only ever a way over open ground, between two such groups
  const group = town.roads.map((_, i) => i), of = i => (group[i] === i ? i : (group[i] = of(group[i])));
  const points = town.roads.map(r => r.pts.slice(1).flatMap(([x, z], k) => Array.from({ length: 41 }, (_, u) => [r.pts[k][0] + ((x - r.pts[k][0]) * u) / 40, r.pts[k][1] + ((z - r.pts[k][1]) * u) / 40])));
  town.roads.forEach((r, i) => town.roads.forEach((q, j) => { if (j > i && points[i].some(at => offLine(q.pts, ...at) <= (r.w + q.w) / 2 + 0.15)) group[of(i)] = of(j); }));
  const groupsAt = at => new Set(town.roads.flatMap((r, i) => (offLine(r.pts, ...at) < r.w / 2 + 0.05 ? [of(i)] : [])));
  for (let i = 0; i < spots.length; i++) for (const j of [(i + 1) % spots.length, (i + 5) % spots.length]) {
    const way = graph.path(spots[i], spots[j]);
    const close = (q, at) => Math.hypot(q[0] - at[0], q[1] - at[1]) < 6;
    if (!(way.length > 1 && close(way[0], spots[i]) && close(way[way.length - 1], spots[j]))) short.push([i, j]);
    for (const q of way) off = Math.max(off, Math.min(...town.roads.map(r => offLine(r.pts, ...q) - r.w / 2)));
    way.slice(1).forEach((q, k) => {
      const run = Math.hypot(q[0] - way[k][0], q[1] - way[k][1]);
      const paved = Array.from({ length: 9 }, (_, u) => [0, 1].map(c => way[k][c] + ((q[c] - way[k][c]) * u) / 8)).every(at => groupsAt(at).size);   // across a wide square
      if (run > 2.5 && !paved && [...groupsAt(way[k])].some(g => groupsAt(q).has(g))) leaps.push(+run.toFixed(1));
    });
  }
  same(`${p.name}: a route runs from one building to the other`, short, []);
  ok(off < 0.05, `${p.name}: every point of it is on a street (${off.toFixed(2)} off)`);
  same(`${p.name}: it leaps only where no street leads`, leaps.slice(0, 3), []);
}
same("a town with no streets has no routes", streetGraph([]).path([0, 0], [1, 1]), []);
done();
