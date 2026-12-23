#!/usr/bin/env node
// Writes src/models/dendrite-model.js: the shapes of the arms a note grows in the Neural view up close (src/scenes/neural.js).
// Each one is a real dendrite, traced from a pyramidal cell of the human cortex: NeuroMorpho.Org cells 162100 to 162119, CC BY 4.0,
// from the Allen Cell Types archive (paper: doi 10.1101/2020.03.31.018820). The credit is written into the model, so it ships in the bundle.
// Run it again only to change the shapes; the output is committed.
//   node scripts/dendrite_model.cjs            downloads the cells to .out/swc/ if they aren't there, then writes the model
//   node scripts/dendrite_model.cjs --print    the numbers only, nothing written
// Offline: save each cell from https://neuromorpho.org (its page, "Standardized file") as .out/swc/<name>.swc yourself.
// What it does: takes the dendrites that leave a cell body and fork two to five times (type 3 in the file: the basal ones), turns each to
// point along z with a reach of 1, and cuts it into its pieces between forks, each a few points long. It stops, saying why, if a file isn't
// what it expects.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "src", "models", "dendrite-model.js"), CACHE = path.join(ROOT, ".out", "swc");
const CELLS = [689306818, 770658546, 770268817, 767433014, 689312221, 595572609, 737988336, 653040833];
const POINTS = 8, KEEP = 12, FORKS = [2, 5];
const stop = msg => { console.error("dendrite_model: " + msg); process.exit(1); };
const need = (ok, msg) => { if (!ok) stop(msg); };
const sub = (a, b) => a.map((x, k) => x - b[k]), len = a => Math.hypot(...a), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => a.map(x => x / (len(a) || 1));

async function cell(name) {
  const file = path.join(CACHE, name + ".swc"), url = `https://neuromorpho.org/dableFiles/allen%20cell%20types/CNG%20version/${name}_transformed.CNG.swc`;
  if (!fs.existsSync(file)) {
    let res; try { res = await fetch(url); } catch (e) { stop(`couldn't reach ${url} (${e.message}). Save it by hand as ${file} and run this again.`); }
    if (!res.ok) stop(`${url} answered ${res.status}. Save it by hand as ${file} and run this again.`);
    fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(file, await res.text());
  }
  // a line: number, kind (1 body, 2 axon, 3 basal dendrite, 4 apical), x, y, z, radius, the number of the point it grows from
  const at = new Map();
  for (const l of fs.readFileSync(file, "utf8").split("\n")) {
    if (!l.trim() || l.trim()[0] === "#") continue;
    const f = l.trim().split(" ").filter(Boolean).map(Number);
    need(f.length === 7 && f.every(Number.isFinite), `${file} has a line that isn't seven numbers: delete it and run this again`);
    at.set(f[0], { kind: f[1], p: f.slice(2, 5), r: f[5], from: f[6], next: [] });
  }
  for (const n of at.values()) if (at.has(n.from)) at.get(n.from).next.push(n);
  const stems = [...at.values()].filter(n => n.kind === 3 && at.has(n.from) && at.get(n.from).kind === 1);
  need(stems.length, `${file} has no dendrite leaving its body: delete it and run this again`);
  return stems;
}

// the pieces between forks: lists of points, each starting where the one before it ended
function pieces(stem) {
  const out = [], todo = [[stem]];
  while (todo.length) {
    const run = todo.pop();
    let n = run[run.length - 1]; while (n.next.length === 1) { n = n.next[0]; run.push(n); }
    if (run.length > 1) out.push(run);
    for (const k of n.next) todo.push([n, k]);
  }
  return out;
}
// the same number of points along every piece, evenly by length
function even(run) {
  const d = [0]; for (let i = 1; i < run.length; i++) d.push(d[i - 1] + len(sub(run[i].p, run[i - 1].p)));
  return Array.from({ length: POINTS }, (_, k) => {
    const want = (d[d.length - 1] * k) / (POINTS - 1); let i = 1; while (i < run.length - 1 && d[i] < want) i++;
    const t = d[i] > d[i - 1] ? Math.min(1, (want - d[i - 1]) / (d[i] - d[i - 1])) : 0;
    return run[i - 1].p.map((x, q) => x + (run[i].p[q] - x) * t);
  });
}

(async () => {
  const found = [];
  for (const name of CELLS) for (const stem of await cell(name)) {
    const runs = pieces(stem), forks = runs.filter(r => r[r.length - 1].next.length > 1).length;
    if (forks < FORKS[0] || forks > FORKS[1]) continue;
    const lines = runs.map(even), all = lines.flat().map(p => sub(p, stem.p)), reach = Math.max(...all.map(len));
    // the way it grows: the middle of its tips. One that spreads every way at once points nowhere, and would not read as an arm toward a note
    const tips = lines.filter((l, i) => !runs[i][runs[i].length - 1].next.length).map(l => sub(l[POINTS - 1], stem.p));
    const mean = [0, 1, 2].map(k => tips.reduce((s, p) => s + p[k], 0) / tips.length); if (len(mean) < reach * 0.35) continue;
    const z = unit(mean), x = unit(cross(Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], z)), y = cross(z, x), thick = Math.max(...runs.map(r => r[0].r));
    const turn = p => { const q = sub(p, stem.p); return [x, y, z].map(a => Math.round((dot(q, a) / reach) * 1000) / 1000); };
    found.push({ name, forks, reach, wide: Math.max(...all.map(p => len(cross(p, z)))) / reach,
      arm: lines.map((l, i) => ({ points: l.map(turn), width: [runs[i][0].r, runs[i][runs[i].length - 1].next.length ? runs[i][runs[i].length - 1].r : 0].map(r => Math.round((r / thick) * 100) / 100) })) });
  }
  need(found.length >= KEEP, `only ${found.length} dendrites fit, ${KEEP} are needed`);
  // one from each cell in turn, so the shapes differ
  const turnOf = new Map(), order = found.map(f => { const n = turnOf.get(f.name) || 0; turnOf.set(f.name, n + 1); return { f, n }; }).sort((a, b) => a.n - b.n).slice(0, KEEP).map(o => o.f);
  for (const f of order) console.log(`${f.name}: ${f.forks} forks, ${f.arm.length} pieces, ${Math.round(f.reach)} micrometres, spread ${f.wide.toFixed(2)}`);
  if (process.argv.includes("--print")) return;
  const text = `// Written by scripts/dendrite_model.cjs: don't edit by hand.
// Real dendrites of human cortex cells (${[...new Set(order.map(f => f.name))].join(", ")}), each pointing along z with a reach of 1, cut into its pieces between forks.
// width: at each end of a piece, as a share of the dendrite's thickest; a tip is drawn down to a point.
// The credit is text, not a comment: the build drops comments, and the licence asks for the credit wherever the shapes go.
export const DENDRITE_CREDIT = "real nerve cells of the human cortex (Berg and others, 2020, doi 10.1101/2020.03.31.018820, Allen Cell Types), from NeuroMorpho.Org (RRID:SCR_002145; Tecuatl and others, 2024, doi 10.1096/fba.2024-00048), CC BY 4.0 (creativecommons.org/licenses/by/4.0), turned, scaled and simplified";
export const DENDRITES = ${JSON.stringify(order.map(f => f.arm))};
`;
  fs.writeFileSync(OUT, text); console.log(`${path.relative(ROOT, OUT)}: ${KEEP} dendrites, ${Math.round(text.length / 1024)} KB`);
})();
