// Town plans: every plan places every building, none touching another, on its own district, off the streets and the water,
// with clear ground behind each district's name, whatever the sizes (hand-picked ones and random ones). Then each plan's
// own character: rings round a square, water between the rows, a green square in each ward, a winding lane.
//   node tests/test_townplans.js
import { checks } from "./kit.js";
import { PLANS, townPlan, planOf, inPoly, offLine, corners, polyArea, along } from "../src/townplans.js";

const { ok, same, done } = checks("townplans");
const SIDE = 1.8, HALL = 1.4;   // the widest building and a town hall

same("each plan is named after the real place it follows", PLANS.map(p => [p.id, p.name, p.continent, !!p.like]), [["radial", "Paris", "Europe", true], ["canals", "Amsterdam", "Europe", true], ["wards", "Savannah", "North America", true], ["oldtown", "Siena", "Europe", true], ["spiral", "Edo", "Asia", true], ["rings", "Ba-ila", "Africa", true], ["wings", "Brasília", "South America", true]]);
same("an unknown or missing plan is the first", [planOf("nowhere").id, planOf(undefined).id], ["radial", "radial"]);

// do two turned squares overlap? the separating axis test
const apart = (a, b) => [a, b].some(p => [0, 1].some(i => {
  const ax = -(p[i + 1][1] - p[i][1]), az = p[i + 1][0] - p[i][0];
  const span = q => q.map(([x, z]) => x * ax + z * az), s = span(a), t = span(b);
  return Math.max(...s) <= Math.min(...t) + 1e-6 || Math.max(...t) <= Math.min(...s) + 1e-6;
}));

// every rule a town keeps; returns what broke, as short lists
function broken(plan, ask) {
  const town = townPlan(plan, ask), bad = { count: [], touching: [], outside: [], onStreet: [], inWater: [], name: [], nameFar: [], overlap: [], bounds: [] };
  const all = [];
  town.blocks.forEach((b, i) => {
    if (b.lots.length !== ask[i].n || !!b.hall !== ask[i].hall) bad.count.push([i, b.lots.length, ask[i].n]);
    for (const l of b.lots) all.push({ ...l, w: SIDE, d: i });
    if (b.hall) all.push({ ...b.hall, w: HALL, d: i });
  });
  for (const t of all) t.at = corners(t.x, t.z, t.w, t.a);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (Math.abs(a.x - b.x) < 3 && Math.abs(a.z - b.z) < 3 && !apart(a.at, b.at)) bad.touching.push([a.d, b.d, +a.x.toFixed(1), +a.z.toFixed(1)]);
  }
  for (const t of all) {
    if (!t.at.every(p => inPoly(town.blocks[t.d].poly, ...p))) bad.outside.push(t.d);
    for (const r of town.roads) if (offLine(r.pts, t.x, t.z) < r.w / 2 + t.w / 2 - 0.05) bad.onStreet.push([t.d, +t.x.toFixed(1), +t.z.toFixed(1)]);
    if (town.water.some(w => [...t.at, [t.x, t.z]].some(p => inPoly(w.poly, ...p)))) bad.inWater.push(t.d);
  }
  town.blocks.forEach((b, i) => {
    const [x, , z] = b.nameAt;
    if (all.some(t => t.d === i && Math.hypot(t.x - x, t.z - z) < t.w / 2 + 1.4)) bad.name.push(i);
    // a name reads as its district's: no other district's building is nearer to it than its own
    const nearest = own => all.filter(t => (t.d === i) === own).reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.z - z)), Infinity);
    if (nearest(true) > nearest(false)) bad.nameFar.push([i, +nearest(true).toFixed(1), +nearest(false).toFixed(1)]);
    // a district's ground is its own: no other district's building stands on it
    if (all.some(t => t.d !== i && inPoly(b.poly, t.x, t.z))) bad.overlap.push(i);
  });
  // the ground covers everything drawn, so nothing (a market, the countryside) is laid on top of it
  const drawn = [...town.blocks.map(b => b.poly), ...town.roads.map(r => r.pts), ...town.water.map(w => w.poly), ...town.greens.map(g => g.poly), ...town.monument.map(([x, , z, sx, , sz]) => [[x - sx / 2, z - sz / 2], [x + sx / 2, z + sz / 2]])];
  drawn.forEach((pts, i) => { if (pts.some(([px, pz]) => !(px >= town.bounds.x[0] - 1e-6 && px <= town.bounds.x[1] + 1e-6 && pz >= town.bounds.z[0] - 1e-6 && pz <= town.bounds.z[1] + 1e-6))) bad.bounds.push(i); });
  return Object.fromEntries(Object.entries(bad).filter(([, v]) => v.length).map(([k, v]) => [k, v.slice(0, 4)]));
}
const asks = counts => counts.map((n, i) => ({ n, hall: i % 3 !== 2 }));
const VAULT = [95, 68, 60, 48, 40, 36, 32, 30, 28, 22, 20, 18, 16, 12, 10, 6, 3];
let seed = 7; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const randoms = Array.from({ length: 25 }, () => Array.from({ length: 1 + Math.floor(random() * 14) }, () => 1 + Math.floor(random() ** 2 * 90)).sort((a, b) => b - a));
const CASES = [VAULT, [], [1], [3, 1], [200, 1, 1, 1], [12, 12, 12, 12, 12, 12, 12, 12], ...randoms];

for (const p of PLANS) {
  const failures = CASES.map(c => [c.join(" "), broken(p.id, asks(c))]).filter(([, b]) => Object.keys(b).length);
  same(`${p.name}: every building placed clear of the others, the streets, the water and the names, for ${CASES.length} towns`, failures.slice(0, 2), []);
  const town = townPlan(p.id, asks(VAULT));
  same(`${p.name}: laid out the same each time`, JSON.stringify(townPlan(p.id, asks(VAULT))) === JSON.stringify(town), true);
  const [w, d] = [town.bounds.x[1] - town.bounds.x[0], town.bounds.z[1] - town.bounds.z[0]];
  const built = VAULT.reduce((s, n) => s + n, 0) * 2.4 * 2.4 / (w * d);
  ok(built > 0.16, `${p.name}: the town is compact (${(built * 100).toFixed(0)}% of its extent is building lots; ${w.toFixed(0)} by ${d.toFixed(0)})`);
  ok(polyArea(town.blocks[VAULT.length - 1].poly) < polyArea(town.blocks[0].poly) / 3, `${p.name}: a small topic's district is far smaller than a big one's`);
  ok(town.roads.length >= VAULT.length, `${p.name}: it has streets (${town.roads.length})`);
}

// each plan's own character
const angles = town => new Set(town.blocks.flatMap(b => b.lots.map(l => Math.round((((l.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 12)))).size;
const [radial, canals, wards, old, edo, baila, brasilia] = PLANS.map(p => townPlan(p.id, asks(VAULT)));
for (const [name, town] of [["Paris", radial], ["Amsterdam", canals], ["Siena", old], ["Edo", edo], ["Ba-ila", baila], ["Brasília", brasilia]]) ok(angles(town) > 12, `${name}: buildings turn with their streets, not one grid (${angles(town)} headings)`);
const bends = r => r.pts.slice(2).filter((p, i) => { const [a, b] = [r.pts[i], r.pts[i + 1]]; return Math.abs((b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0])) > 1e-3; }).length;
ok(radial.roads.filter(r => bends(r) > 3).length >= VAULT.length && radial.roads.filter(r => r.pts.length === 2).length >= VAULT.length / 2, "Radial: ring streets and straight avenues");
const mid = radial.centre;
ok(radial.greens.some(g => inPoly(g.poly, ...mid)) && radial.blocks.every(b => b.lots.every(l => Math.hypot(l.x - mid[0], l.z - mid[1]) > 4)), "Radial: they meet at an open central square");
ok(canals.water.length >= 6, `Canals: water runs between the rows (${canals.water.length} stretches)`);
same("only Amsterdam and Edo have water", [radial, wards, old, baila, brasilia].map(t => t.water.length), [0, 0, 0, 0, 0]);
// Edo: districts follow one another outwards along a spiral, the biggest by the castle, a moat beside them
const out = t => t.blocks.map(b => Math.hypot(b.centre[0] - t.centre[0], b.centre[1] - t.centre[1]));
ok(out(edo)[0] < out(edo)[VAULT.length - 1] * 0.75, "Edo: the biggest district is by the castle, the smallest far out along the spiral");
ok(edo.water.length >= VAULT.length && edo.monument.length > 3, `Edo: a moat runs beside the districts, round a castle (${edo.water.length} stretches)`);
// Ba-ila: every district is a ring about its own middle; the biggest stand inside the great ring the others make
same("Ba-ila: no house stands in the middle of its ring", baila.blocks.filter(b => b.lots.some(l => Math.hypot(l.x - b.centre[0], l.z - b.centre[1]) < 3)).length, 0);
const dist = out(baila), great = Math.max(...dist), onRing = dist.map((d, i) => [d, i]).filter(([d]) => great - d < 1), within = dist.map((d, i) => [d, i]).filter(([d]) => great - d >= 1);
ok(onRing.length >= VAULT.length / 2 && great > 10, `Ba-ila: most districts stand round one great ring (${onRing.length} of ${VAULT.length}, ${great.toFixed(1)} from its middle)`);
ok(within.some(([, i]) => i === 0) && within.every(([d]) => d < great * 0.75), `Ba-ila: the chief's ring, the biggest district, stands inside it (${within.length} inside)`);
// Brasília: two wings, one each side of the middle avenue, far wider than they are deep
const left = brasilia.blocks.filter(b => b.centre[0] < brasilia.centre[0]).length;
ok(Math.abs(left * 2 - VAULT.length) <= 3, `Brasília: the districts share two wings (${left} and ${VAULT.length - left})`);
ok(brasilia.bounds.x[1] - brasilia.bounds.x[0] > (brasilia.bounds.z[1] - brasilia.bounds.z[0]) * 1.6, "Brasília: the wings spread wide");
same("Brasília: nothing stands on the middle avenue", brasilia.blocks.flatMap(b => b.lots).filter(l => Math.abs(l.x - brasilia.centre[0]) < 2.5).length, 0);
const byAvenue = Math.max(...brasilia.blocks.flatMap(b => b.lots).filter(l => Math.abs(l.x - brasilia.centre[0]) < 14).map(l => l.z));
const avenueEnd = Math.max(...brasilia.roads.filter(r => r.d === -1 && r.pts.length === 2).flatMap(r => r.pts.map(p => p[1])));
ok(avenueEnd <= byAvenue + 4, `Brasília: the avenue stops with the town, no long empty run in front (${avenueEnd.toFixed(1)}, buildings to ${byAvenue.toFixed(1)})`);
ok(old.monument.length >= 2, "Siena: its tall tower stands on the square");
ok(brasilia.monument.length >= 3, "Brasília: its twin towers stand at the end of the avenue");
// whatever a plan builds as a landmark stands clear of every building
for (const [p, t] of [["Paris", radial], ["Siena", old], ["Edo", edo], ["Brasília", brasilia]]) same(`${p}: the landmark touches no building`, t.monument.filter(([x, , z, sx, , sz]) => t.blocks.some(b => [...b.lots, b.hall].some(l => l && Math.abs(l.x - x) < (sx + 1.4) / 2 && Math.abs(l.z - z) < (sz + 1.4) / 2))).length, 0);
same("Wards: each ward has its own green square with its hall in it", wards.blocks.filter(b => b.hall && !wards.greens.some(g => inPoly(g.poly, b.hall.x, b.hall.z))).length, 0);
ok(wards.greens.length >= VAULT.length, `Wards: ${wards.greens.length} squares for ${VAULT.length} wards`);
// Siena: three long streets leave the main square and wind outwards, the districts strung along them, a tower on the square
const ridges = old.roads.filter(r => r.d === -1 && along(r.pts).length > 20 && String(r.pts[0]) !== String(r.pts[r.pts.length - 1]) && Math.hypot(r.pts[0][0] - old.centre[0], r.pts[0][1] - old.centre[1]) < 6);
same("Siena: three main streets meet at the square", ridges.length, 3);
const turns = r => new Set(r.pts.slice(2).map((p, i) => { const [a, b] = [r.pts[i], r.pts[i + 1]]; return Math.sign(Math.round(((b[0] - a[0]) * (p[1] - b[1]) - (b[1] - a[1]) * (p[0] - b[0])) * 1000)); }).filter(Boolean)).size;
same("Siena: each winds both ways", ridges.map(turns), [2, 2, 2]);
same("Siena: every district lies along one of them", old.blocks.filter(b => !b.lots.length || Math.min(...ridges.map(r => offLine(r.pts, ...b.centre))) > 3).length, 0);
same("Siena: the square is open", old.blocks.flatMap(b => [...b.lots, b.hall]).filter(l => l && Math.hypot(l.x - old.centre[0], l.z - old.centre[1]) < 6).length, 0);
// walking a street: its length, and where a distance along it falls and which way it heads there
const way = along([[0, 0], [3, 0], [3, 4]]);
same("a street's length is the sum of its stretches", way.length, 7);
same("a point part way along, and its heading", [way.at(1), way.at(5)].map(p => [p.x, p.z, p.dx, p.dz]), [[1, 0, 1, 0], [3, 2, 0, 1]]);
same("distances past either end stop at the end", [way.at(-2), way.at(99)].map(p => [p.x, p.z]), [[0, 0], [3, 4]]);
done();
