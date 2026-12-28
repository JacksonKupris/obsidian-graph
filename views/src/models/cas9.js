// The Cas9 crystal structure's atoms, unpacked: what the benchmark (bench.js) draws, the heaviest thing on the
// shared stage. No drawing in here, so tests check the numbers without a GPU. Lengths are in Å.
// The data is cas9-model.js (made by scripts/cas9_model.cjs from PDB 5F9R and 1BNA). Its axes: x along the DNA, y down,
// z away from the viewer.
import { CAS9_MODEL } from "./cas9-model.js";

export const C9 = {
  ATOM: 1.8,
  SCALE: 0.16,   // stage units an Å
  PROTEIN: [0.93, 0.93, 0.9], RNA: [0.94, 0.34, 0.15], TARGET: [0.13, 0.31, 0.8], OTHER: [0.38, 0.64, 0.97],
};

// ---- the model, unpacked once: positions, what each atom belongs to, and how deep in a crevice it sits
let made = null;
export function cas9Parts() {
  if (made) return made;
  const M = CAS9_MODEL, raw = atob(M.atoms), n = raw.length / 3, xyz = new Float32Array(n * 3), kind = new Uint8Array(n), res = new Int16Array(n), flank = new Int8Array(n).fill(-1), shade = new Float32Array(n);
  for (let i = 0; i < n * 3; i++) xyz[i] = raw.charCodeAt(i) * M.q + M.lo[i % 3];
  let at = M.protein;   // kind: 0 protein, 1 RNA, 2 the target strand, 3 the other strand
  [M.rna, M.target, M.other].forEach((table, t) => table.forEach(([seq, count]) => { for (let c = 0; c < count; c++, at++) { kind[at] = t + 1; res[at] = seq; } }));
  if (at !== n) throw new Error("the Cas9 model's tables don't add up to its atoms: run scripts/cas9_model.cjs again");
  for (let i = 0; i < n; i++) M.flank.forEach(([t, o], f) => { if ((kind[i] === 2 && res[i] === t) || (kind[i] === 3 && res[i] === o)) flank[i] = f; });
  // shading: an atom with many neighbours sits in a groove or a cleft and gets less light (what makes a printed model read as solid)
  const CELL = 12, cells = new Map(), cellOf = i => `${Math.floor(xyz[i * 3] / CELL)},${Math.floor(xyz[i * 3 + 1] / CELL)},${Math.floor(xyz[i * 3 + 2] / CELL)}`, count = new Uint16Array(n);
  for (let i = 0; i < n; i++) { const k = cellOf(i); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  for (let i = 0; i < n; i++) {
    const x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2], cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL); let c = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) for (const j of cells.get(`${cx + a},${cy + b},${cz + d}`) || []) { const dx = xyz[j * 3] - x, dy = xyz[j * 3 + 1] - y, dz = xyz[j * 3 + 2] - z; if (dx * dx + dy * dy + dz * dz < CELL * CELL) c++; }
    count[i] = c;
  }
  const sorted = Array.from(count).sort((p, q) => p - q), lo = sorted[Math.floor(n * 0.08)], hi = sorted[Math.floor(n * 0.97)];
  for (let i = 0; i < n; i++) shade[i] = 1 - 0.72 * Math.max(0, Math.min(1, (count[i] - lo) / Math.max(1, hi - lo)));
  const mid = pick => { const c = [0, 0, 0]; let m = 0; for (let i = 0; i < n; i++) if (pick(i)) { c[0] += xyz[i * 3]; c[1] += xyz[i * 3 + 1]; c[2] += xyz[i * 3 + 2]; m++; } return c.map(v => v / (m || 1)); };
  const farthest = (pick, score) => { let best = -1, bs = -Infinity; for (let i = 0; i < n; i++) if (pick(i)) { const s = score(i); if (s > bs) { bs = s; best = i; } } return [xyz[best * 3], xyz[best * 3 + 1], xyz[best * 3 + 2]]; };
  // one base pair of the arms: every atom, and four beads for the pairs too far along to tell atoms apart
  const pair = M.pair.map(([x, y, z, strand, base]) => ({ x, y, z, strand, base, r: C9.ATOM })), beads = [];
  for (const strand of [0, 1]) for (const base of [0, 1]) { const set = pair.filter(a => a.strand === strand && a.base === base), c = k => set.reduce((s, a) => s + a[k], 0) / set.length; beads.push({ x: c("x"), y: c("y"), z: c("z"), strand, base, r: base ? 3.3 : 3.6 }); }
  return (made = {
    M, n, xyz, kind, res, flank, shade, pair, beads,
    base: [C9.PROTEIN, C9.RNA, C9.TARGET, C9.OTHER],
    flankAt: M.flank.map((_, f) => mid(i => flank[i] === f)),
    held: mid(i => (kind[i] === 1 && res[i] <= M.spacer + 1) || (kind[i] === 2 && res[i] > 30 - M.spacer)),   // where the guide lies on the target strand
    labels: { protein: farthest(i => kind[i] === 0, i => -xyz[i * 3 + 1]), rna: farthest(i => kind[i] === 1, i => Math.hypot(xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2])) },
  });
}

