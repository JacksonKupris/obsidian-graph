// Slime mould network, the maths: known answers for the Physarum solver (two routes, a bridge, symmetry, Kirchhoff), and the vault.
//   node tests/test_physarum.js
import { checks } from "./kit.js";
import { pressures, flows, grow, backbone, vaultSlime, DISH } from "../src/physarum.js";

const { ok, same, done } = checks("physarum"), near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Kirchhoff on a square 0-1-2-3-0 with equal tubes, one unit from 0 to 2: half goes each way round, and a note's inflow equals its outflow
const sq = [[0, 1], [1, 2], [2, 3], [3, 0]], Q = flows(4, sq, [1, 1, 1, 1], [1, 1, 1, 1], 0, 2);
ok(near(Q[0], 0.5) && near(Q[1], 0.5) && near(Q[2], -0.5) && near(Q[3], -0.5), `a square splits the unit evenly (got ${Q.map(q => q.toFixed(3))})`);
const net = (n, bars, q) => Array.from({ length: n }, (_, i) => bars.reduce((s, [a, b], e) => s + (a === i ? q[e] : 0) - (b === i ? q[e] : 0), 0));
ok(net(4, sq, Q).every((x, i) => near(x, i === 0 ? 1 : i === 2 ? -1 : 0)), "what comes into a note goes out, except at the two hubs");
// a thicker tube takes more: widths 3 and 1 on two parallel routes of equal length split the unit 3 to 1
const par = [[0, 1], [0, 1]], P = flows(2, par, [3, 1], [1, 1], 0, 1);
ok(near(P[0], 0.75) && near(P[1], 0.25), `flow follows width (got ${P.map(q => q.toFixed(3))})`);
// ... and a longer tube takes less
const Lg = flows(2, par, [1, 1], [1, 3], 0, 1);
ok(near(Lg[0], 0.75) && near(Lg[1], 0.25), "and flow falls with length");
ok(pressures(3, [[0, 1]], [1], 0, 1)[2] === 0, "a note no tube reaches stays at 0 and breaks nothing");

// two routes from 0 to 3, one through 1 (two tubes of length 1) and one through 2 (lengths 1 and 2): the shorter survives
const bars = [[0, 1], [1, 3], [0, 2], [2, 3]], G = grow(4, bars, { lengths: [1, 1, 1, 2], pairs: [[0, 3]], steps: 400 });
ok(G.D[0] > 0.99 && G.D[1] > 0.99, `the short route stays at full width (${G.D[0].toFixed(3)}, ${G.D[1].toFixed(3)})`);
ok(G.D[2] < 0.01 && G.D[3] < 0.01, `the long route thins away (${G.D[2].toFixed(4)}, ${G.D[3].toFixed(4)})`);
// two routes of the same length: neither is better, both keep the same width
const E = grow(4, bars, { lengths: [1, 1, 1, 1], pairs: [[0, 3]], steps: 200 });
ok(near(E.D[0], E.D[2], 1e-9) && near(E.D[1], E.D[3], 1e-9) && E.D[0] > 0.4, `equal routes keep equal widths (${E.D.map(d => d.toFixed(3))})`);
// a bridge is the only way across, so it carries everything and stays; a dead-end tube beside the path carries nothing and goes
const chain = [[0, 1], [1, 2], [1, 3]], C = grow(4, chain, { pairs: [[0, 2]], steps: 200 });
ok(C.D[0] > 0.99 && C.D[1] > 0.99 && C.D[2] < 0.01, `a bridge stays, a dead end goes (${C.D.map(d => d.toFixed(3))})`);
// the history: the first frame is the start (every tube 1), the last is the end
same("the first frame is every tube at width 1", Array.from(G.frames[0]), [1, 1, 1, 1]);
same("and the last is where it ended", Array.from(G.frames[G.frames.length - 1]).map(x => +x.toFixed(4)), Array.from(G.D).map(x => +x.toFixed(4)));
ok(G.frames.length === 40 && G.frames.every(f => f.length === 4), "forty frames");
same("no pairs: nothing happens and nothing fails", Array.from(grow(4, bars, { pairs: [] }).D), [1, 1, 1, 1]);
const B = backbone([2, 1, 0.4, 0.01]);
same("the backbone is the tubes above a tenth of the widest", [B.kept, B.share[0]], [[true, true, true, false], 1]);

// the vault: a ring of ten notes with a chord, hubs at the first notes
const N = (id, extra) => ({ id, name: id, cluster: 0, inlinks: 2, mentions: 1, tasks: 0, ...extra });
const nodes = Array.from({ length: 10 }, (_, i) => N("n" + i, { inlinks: 20 - i })).concat([N("p", { person: true }), N("lone")]);
const link = (source, target, kind = "link") => ({ source, target, kind });
const links = [...Array.from({ length: 9 }, (_, i) => link("n" + i, "n" + (i + 1))), link("n9", "n0"), link("n0", "n5"), link("n0", "p"), link("n2", "lone", "similar")];
const V = vaultSlime(nodes, links, { hubs: 3 });
same("the vault's mould is over the notes the written links join", V.ids.length, 10);
ok(V.bars.length === 11 && V.D.length === 11 && V.share.length === 11 && V.pos.length === 10, "a width for every link, a place for every note");
ok(V.kept.some(k => k) && V.kept.some(k => !k), `some links carry on and some fade (${V.kept.filter(Boolean).length} of ${V.kept.length})`);
same("with no hub notes the mould is fed at the most important notes", [V.hubs, V.fed], [[0, 1, 2], "top"]);
// the vault's hub notes are the food: each joins through the links to its members, and a new hub is one more
{ const hubN = (id, members) => [N(id, { moc: true, inlinks: 0 }), ...members.map(m => link(id, m, "moc"))], withHubs = hs => { const add = hs.map(([id, ms]) => hubN(id, ms)); return vaultSlime(nodes.concat(add.map(a => a[0])), links.concat(add.flatMap(a => a.slice(1)))); };
  const two = withHubs([["Hub A", ["n0", "n1", "n2"]], ["Hub B", ["n6", "n7"]]]), three = withHubs([["Hub A", ["n0", "n1", "n2"]], ["Hub B", ["n6", "n7"]], ["Hub C", ["n4"]]]);
  same("two hub notes are the two hubs, the one with most members first", [two.fed, two.hubs.map(i => two.ids[i])], ["hubs", ["Hub A", "Hub B"]]);
  same("a new hub note is a third hub", three.hubs.map(i => three.ids[i]), ["Hub A", "Hub B", "Hub C"]);
  ok(two.bars.length === 11 + 5 && two.ids.length === 12, `a hub's links to its members are tubes (${two.bars.length} tubes, ${two.ids.length} notes)`);
  same("one hub note alone is not food: the most important notes are", withHubs([["Hub A", ["n0", "n1"]]]).fed, "top");
  const many = withHubs(Array.from({ length: 30 }, (_, i) => ["H" + String(i).padStart(2, "0"), ["n" + (i % 10), "n" + ((i + 1) % 10)]]));
  ok(many.hubs.length === 24 && many.frames.length > 1, `at most 24 hubs feed the mould (${many.hubs.length})`); }
ok(JSON.stringify(vaultSlime(nodes, links, { hubs: 3 }).D) === JSON.stringify(V.D), "the same vault grows the same way");
const big = vaultSlime(Array.from({ length: 300 }, (_, i) => N("m" + i, { inlinks: i % 9 })), Array.from({ length: 299 }, (_, i) => link("m" + i, "m" + (i + 1))), { max: 60 });
// the limit on notes never leaves a hub alone: the notes that join it to the rest are kept before more important ones
{ const crowd = Array.from({ length: 40 }, (_, i) => N("c" + String(i).padStart(2, "0"), { inlinks: 50 })), ring = crowd.map((c, i) => link(c.id, crowd[(i + 1) % 40].id));
  const far = [N("Hub A", { moc: true }), N("Hub B", { moc: true }), N("only", { inlinks: 1 })], ties = [link("Hub A", "c00", "moc"), link("Hub B", "only", "moc"), link("only", "c30")];
  const D = vaultSlime(crowd.concat(far), ring.concat(ties), { max: 20 }), next = D.ids.map(() => []); D.bars.forEach(([i, j]) => { next[i].push(j); next[j].push(i); });
  const seen = new Set([D.hubs[0]]); for (const i of seen) next[i].forEach(j => seen.add(j));
  ok(D.hubs.length === 2 && D.hubs.every(h => seen.has(h)) && D.ids.length <= 20, `both hubs are joined, within the limit (${D.ids.length} notes, ${seen.size} reached)`);
  ok(D.ids.includes("only"), "through the one note that joins the second hub, though 40 others are more important"); }
{ const r = big.pos.map(p => Math.hypot(...p)), near = big.pos.map((p, i) => Math.min(...big.pos.map((q, j) => (i === j ? 99 : Math.hypot(p[0] - q[0], p[1] - q[1])))));
  ok(Math.max(...r) <= DISH + 1e-6 && r.filter(x => x > DISH * 0.7).length >= big.pos.length * 0.35, `the notes fill the dish to its edge (farthest ${Math.max(...r).toFixed(1)} of ${DISH})`);
  ok(Math.min(...near) > DISH * 0.12, `and none sits on another (closest ${Math.min(...near).toFixed(1)})`); }
same("at most `max` notes", big.ids.length, 60);
same("fewer than two notes: no tubes", vaultSlime([N("a")], []).bars.length, 0);
done();
