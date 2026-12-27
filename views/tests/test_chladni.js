// Sand on a vibrating plate, the maths: a grain hops as far as the plate shakes under it, so it ends where the plate is still.
// Known answers: a plate shaking more the farther from a line, two notes swinging opposite ways, a plate that does not shake.
//   node tests/test_chladni.js
import { checks } from "./kit.js";
import { blend, shaker, plateSand } from "../src/models/chladni.js";

const { ok, same, done } = checks("chladni");

// the field of two notes swinging opposite ways: up by one, down by the other, still on the line half way between
const two = blend([[-6, 0], [6, 0]], [1, -1], 16);
ok(two(-6, 0) > 0.3 && two(6, 0) < -0.3, `each note moves its own side (${two(-6, 0).toFixed(2)}, ${two(6, 0).toFixed(2)})`);
ok([-12, -3, 0, 7, 12].every(z => Math.abs(two(0, z)) < 0.02), "the line half way between them does not move");

// how hard a place shakes: none on the line, never more than 1
const S = shaker(two, 16);
ok(S(0, 4) < 0.02 && S(-6, 0) === 1, `still on the line, shaken hardest at a note (${S(0, 4).toFixed(3)}, ${S(-6, 0)})`);

const share = (sand, test) => { let n = 0; for (let i = 0; i < sand.count; i++) if (test(sand.at[2 * i], sand.at[2 * i + 1])) n++; return n / sand.count; };
const sand = plateSand(S, 16, { count: 4000 });
ok(share(sand, x => Math.abs(x) < 1.5) < 0.15, "thrown anywhere, little of it starts near the line");
sand.settle(6);
const on = share(sand, x => Math.abs(x) < 1.5);
ok(on > 0.75, `shaken, most of it is on the still line (${Math.round(on * 100)}%)`);
ok(share(sand, (x, z) => Math.abs(x) <= 16 && Math.abs(z) <= 16) === 1, "and none has left the plate");

const again = plateSand(S, 16, { count: 4000 }); again.settle(6);
same("the same plate, the same sand", Array.from(again.at.slice(0, 40)), Array.from(sand.at.slice(0, 40)));

const calm = plateSand(() => 0, 16, { count: 500 }), before = Array.from(calm.at);
calm.settle(2);
same("on a plate that does not shake, nothing moves", Array.from(calm.at), before);

// new sand sifts on: a few grains a second land anywhere, and find the line in their turn
const unsifted = Float32Array.from(sand.at), some = sand.sift(1, 0.05);
const landed = sand.at.reduce((n, v, i) => n + (i % 2 === 0 && v !== unsifted[i] ? 1 : 0), 0);
ok(landed > 150, `and they land somewhere new (${landed})`);
ok(some > 150 && some < 250, `a twentieth of the grains is dropped again in a second (${some})`);
sand.settle(4);
ok(share(sand, x => Math.abs(x) < 1.5) > 0.75, "and settles back on the line");

// a step is as long as the plate shakes: compare two plates shaking evenly, one three times as hard
const spread = k => { const s = plateSand(() => k, 1000, { count: 3000 }), from = Array.from(s.at); s.step(0.2); let sum = 0; for (let i = 0; i < 3000; i++) sum += Math.hypot(s.at[2 * i] - from[2 * i], s.at[2 * i + 1] - from[2 * i + 1]); return sum / 3000; };
const ratio = spread(0.9) / spread(0.3);
ok(ratio > 2.6 && ratio < 3.4, `three times the shake, three times the hop (${ratio.toFixed(2)})`);
done();
