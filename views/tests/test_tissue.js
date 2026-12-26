// The glowing tissue's sums (src/models/tissue-field.js): points are spread by area, each belongs to the nearest note, and a
// note that fires lights its own patch and fades.
//   node tests/test_tissue.js
import { checks } from "./kit.js";
import { sheet, owners, levels, faint, random } from "../src/models/tissue-field.js";

const { ok, same, done } = checks("tissue");

// two triangles, one three times the area of the other, well apart
const grid = { p: [0, 0, 0, 3, 0, 0, 0, 2, 0, 10, 0, 0, 11, 0, 0, 10, 2, 0], f: [1, 1, 1, 0, 0, 0], index: [0, 1, 2, 3, 4, 5] };
const s = sheet([grid], 4000, 7, 0);
same("as many points as asked for", [s.p.length, s.f.length], [12000, 4000]);
const big = [...s.f].filter(f => f > 0.5).length;
ok(big > 2800 && big < 3200, `three quarters on the triangle three times the size (${big} of 4000)`);
ok([...s.p].every((v, i) => (i % 3 === 1 ? v <= 0 && v >= -2 : i % 3 === 2 ? v === 0 : v >= 0 && v <= 11)), "on the surface, turned y upward");
same("the same surface gives the same points on every computer", [...sheet([grid], 20).p], [...sheet([grid], 20).p]);
same("no surface, no points", sheet([], 100).p.length, 0);

// each point belongs to the nearest note: checked against looking at every one, with cells bunched and far off
const rnd = random(3), cells = Array.from({ length: 300 }, (_, i) => (i < 250 ? [rnd() * 4, rnd() * 4, rnd() * 4] : [30 + rnd(), -20 + rnd() * 40, rnd()]));
const pts = new Float32Array(1500 * 3).map(() => rnd() * 60 - 20), got = owners(pts, cells);
const nearest = i => { const q = [pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]], d = c => Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]); return cells.reduce((b, c, j) => (d(c) < d(cells[b]) ? j : b), 0); };
same("every point's note is the nearest one", [...got].filter((o, i) => o !== nearest(i)).length, 0);
same("with no notes, none", [...owners(pts.subarray(0, 6), [])], [-1, -1]);

// a note lights as it fires, fades, and goes out; the others stay dark
const shots = [{ a: 1, t0: 100 }, { a: 2, t0: 130 }];
same("as it fires", [...levels(shots, 100, 40, 3)], [0, 1, 0]);
same("half way through fading", [...levels(shots, 120, 40, 3)], [0, 0.5, 0]);
same("gone after its time, the next one lit", [...levels(shots, 150, 40, 3)], [0, 0, 0.5]);
// many glowing things are each drawn fainter
same("few shine fully, four times as many at half", [faint(10, 100), faint(400, 100), faint(0, 100)], [1, 0.5, 1]);
done();
