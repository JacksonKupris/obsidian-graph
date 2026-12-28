// The numbers behind the models, with no browser: the Cas9 atoms' tables add up (the benchmark draws them); every day of
// Genome fold is a bead with depth, and a note sits among the days that name it.
import fs from "node:fs";
import { cas9Parts } from "../src/models/cas9.js";
import { SIZE, genomeLayout } from "../src/scenes/genome.js";
import { fan, fanVeins } from "../src/models/mould.js";
import { DENDRITES, DENDRITE_CREDIT } from "../src/models/dendrite-model.js";
import { solarWing, radiator } from "../src/models/orbital.js";
import { checks } from "./kit.js";

const { ok, same, done } = checks("models");
const read = name => JSON.parse(fs.readFileSync(new URL("../fixtures/" + name, import.meta.url), "utf8"));
const data = read("sample-graph.json"), fold = read("sample-fold.json");
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---- the arms of Neural's notes: real dendrites, whole trees that fork
const key = p => p.join(), last = p => p.points[p.points.length - 1];
same("twelve dendrites, no two alike", [DENDRITES.length, new Set(DENDRITES.map(d => JSON.stringify(d))).size], [12, 12]);
ok(DENDRITES.every(d => { const ends = new Set([key([0, 0, 0]), ...d.map(p => key(last(p)))]); return key(d[0].points[0]) === "0,0,0" && d.every(p => ends.has(key(p.points[0]))); }), "every piece starts at the note or where another piece ends");
ok(DENDRITES.every(d => { const forks = new Set(d.slice(1).map(p => key(p.points[0]))).size; return forks >= 2 && forks <= 5; }), "each forks two to five times");
ok(DENDRITES.every(d => { const from = new Set(d.map(p => key(p.points[0]))); return d.every(p => (p.width[1] === 0) === !from.has(key(last(p)))); }), "only a tip ends in a point");
ok(DENDRITES.every(d => Math.abs(Math.max(...d.flatMap(p => p.points.map(q => Math.hypot(...q)))) - 1) < 0.01), "each reaches as far as the others");
ok(["NeuroMorpho.Org", "RRID:SCR_002145", "10.1101/2020.03.31.018820", "CC BY 4.0", "simplified"].every(w => DENDRITE_CREDIT.includes(w)), "the credit names the source, the paper, the licence and the change");

// ---- the Station's wings and radiators, laid out as on the real one
const wing = solarWing(), [up, down] = wing.blankets;
same("a solar wing is two blankets", wing.blankets.length, 2);
ok(up.w > 4 * up.h && down.w === up.w, "each long and thin");
ok(up.y - up.h / 2 > wing.mast.h / 2 && down.y + down.h / 2 < -wing.mast.h / 2, "the mast runs between them and touches neither");
ok(wing.boxes.every(b => b.h >= up.y + up.h / 2 - (down.y - down.h / 2)), "the box at each end spans both");
const fins = radiator(7);
ok(fins.length === 7 && fins.every((f, i) => !i || key(f.from) === key(fins[i - 1].to)), "a radiator's panels are hinged end to end");
ok(fins.every((f, i) => Math.abs(Math.hypot(f.to[0] - f.from[0], f.to[1] - f.from[1]) - 0.62) < 1e-9 && Math.sign(f.to[1] - f.from[1]) === (i % 2 ? -1 : 1)), "all one length, folding one way and then the other");

// ---- the Cas9 model
const A = cas9Parts(), M = A.M, sum = t => t.reduce((s, r) => s + r[1], 0);
ok(A.n > 5000, `the model holds ${A.n} atoms`);
same("the model's tables add up to its atoms", M.protein + sum(M.rna) + sum(M.target) + sum(M.other), A.n);
const kinds = [0, 0, 0, 0]; for (let i = 0; i < A.n; i++) kinds[A.kind[i]]++;
same("every atom is protein, RNA or one of the two strands", kinds, [M.protein, sum(M.rna), sum(M.target), sum(M.other)]);
ok(A.shade.every(s => s >= 0.27 && s <= 1), "every atom's shade is between deep in a cleft and fully lit");
ok(cas9Parts() === A, "the parts are unpacked once");

// ---- the fold
const G = genomeLayout(data.strand, fold), n = data.strand.days.length;
same("a bead a day", [G.beads.length, G.domainOf.length], [n, n]);
ok(G.beads.every(b => b.length === 3 && b.every(Number.isFinite)), "every bead is a point in space");
const deep = G.beads.filter(b => Math.abs(b[2]) > 0.2 * SIZE).length;
ok(deep > n / 4, `the fold has depth (${deep} of ${n} days are well off the page)`);
same("every day is in the domain that covers it", fold.domains.every(([a, b], d) => G.domainOf.slice(a, b + 1).every(x => x === d)), true);
const named = new Set(data.strand.rows.flat().map(j => data.strand.ids[j]));
same("every note a day names is placed", [...G.notes.keys()].sort(), [...named].sort());
ok(named.size >= 10, `the sample's journals name notes (${named.size})`);
let wrongDays = 0, far = 0;
for (const [id, days] of G.daysOf) {
  const j = data.strand.ids.indexOf(id);
  if (JSON.stringify(days) !== JSON.stringify(data.strand.rows.map((row, i) => (row.includes(j) ? i : -1)).filter(i => i >= 0))) wrongDays++;
  const counts = new Map(); for (const i of days) counts.set(G.domainOf[i], (counts.get(G.domainOf[i]) || 0) + 1);
  const home = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0], there = days.filter(i => G.domainOf[i] === home);
  const c = [0, 1, 2].map(k => there.reduce((s, i) => s + G.beads[i][k], 0) / there.length);
  if (dist(c, G.notes.get(id)) > SIZE * 0.07 + 1e-9) far++;
}
same("a note's days are the days that name it, each once", wrongDays, 0);
same("a note sits at the middle of its days in the stretch that names it most (within its own small nudge)", far, 0);
ok(new Set([...G.notes.values()].map(p => p.map(v => v.toFixed(4)).join())).size === G.notes.size, "no two notes share a place");
same("no journals: nothing to place", genomeLayout({ days: [], paths: [], ids: [], rows: [] }, { n: 0, X: [], stress: 0, grade: "", domains: [], loops: [] }), { beads: [], domainOf: [], daysOf: {}, notes: {}, knots: [], arcs: [] });

// the Slime mould's fan: its veins fork as real ones do (Murray's law: the cubes of the widths add up through every fork)
{
  const flow = out => fanVeins(out).reduce((sum, v) => sum + v.width ** 3, 0), counts = [0.1, 0.5, 1].map(out => fanVeins(out).length);
  ok(counts[1] === counts[0] * 2 && counts[2] === counts[0] * 4, `the fan's veins fork twice on the way out (${counts.join(", ")})`);
  ok([0.5, 1].every(out => Math.abs(flow(out) - flow(0.1)) < 1e-9), "and what they carry together stays the same through every fork");
  const at = fan().getAttribute("position"), far = [], tall = [];
  for (let i = 0; i < at.count; i++) { far.push(Math.hypot(at.getX(i), at.getZ(i))); tall.push(at.getY(i)); }
  const rim = far.slice(-168), edge = tall.slice(-168);
  ok(at.count > 1000 && [...far, ...tall].every(Number.isFinite) && Math.max(...far) <= 1.05, `the fan is a sheet of radius about 1 (furthest ${Math.max(...far).toFixed(2)})`);
  ok(edge.every(y => Math.abs(y) < 1e-6) && Math.max(...tall) > 0.4, "it runs out to nothing at its rim, and stands up in the middle");
  ok(Math.max(...rim) - Math.min(...rim) > 0.1, "and its rim is lobed, not a circle");
}

done();
