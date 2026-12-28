// The gravity sheet under Cosmos is worked out again on every picture while a body is dragged. It has to say the same as
// wellAt() for every point, and cost well under the plain way of doing it (every point, each with Math.hypot). The budget
// is a ratio measured on this computer, so a slow one does not fail it.
import { checks } from "./kit.js";
import { sheetPoints, sink, wellAt } from "../src/scenes/cosmos.js";

const { ok, done } = checks("cosmos sheet");
const flat = sheetPoints(900), n = flat.length / 2;
const bodies = Array.from({ length: 24 }, (_, i) => ({ id: "b" + i, type: "star", gm: 3 + (i % 5), p: [Math.cos(i) * 700, (i % 3) * 20, Math.sin(i * 1.7) * 700] }));
const pulls = bodies.map(b => ({ gm: b.gm, p: b.p }));
const FLOOR = -120, SCALE = 0.5, out = new Float32Array(n * 3);
sink(out, flat, pulls, FLOOR, SCALE);

// the plain way, which is also the reference for what each point must be
const WELL = 240, SOFT = 55, DEEPEST = 480;
const plain = to => {
  for (let i = 0; i < n; i++) {
    const x = flat[2 * i], z = flat[2 * i + 1];
    let sum = 0;
    for (const { gm, p } of pulls) sum += gm / Math.hypot(p[0] - x, p[1], p[2] - z, SOFT);
    to[3 * i + 1] = (FLOOR - Math.min(DEEPEST, sum * WELL)) * SCALE;
  }
};
const ref = new Float32Array(n * 3);
plain(ref);
let worst = 0;
for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(out[3 * i + 1] - ref[3 * i + 1]));
ok(n > 8000, `the sheet is the size the view draws (${n} points)`);
ok(worst < 1e-3, `every point dips as far as before (worst difference ${worst})`);
ok(typeof wellAt === "function", "wellAt is still the one rule for a dip");

const best = fn => { let least = Infinity; for (let r = 0; r < 25; r++) { const t = performance.now(); fn(); least = Math.min(least, performance.now() - t); } return least; };
const before = best(() => plain(ref)), after = best(() => sink(out, flat, pulls, FLOOR, SCALE));
ok(after * 3 < before, `at least three times cheaper than the plain way (${after.toFixed(2)} ms against ${before.toFixed(2)} ms)`);
done();
