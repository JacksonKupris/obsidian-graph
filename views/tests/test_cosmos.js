// Cosmos: the layout and its motion on a hand-built vault (a known answer), then the real dev page in headless Chrome: the sky
// is drawn, a real click on a held note opens it where it is drawn, a body shows only its notes and the chip clears it, and the
// orbits move when motion is on.
//   node tests/test_cosmos.js [--shots dir]
import { checks, openDev, skip } from "./kit.js";
import { cosmosLayout, step, bodyAt, noteAt, pairAt, wellAt, tailsOf, wormPath, trailsOf, moveBody, addBody, reshape, moonsOf, SIZE } from "../src/scenes/cosmos.js";
import { offers, healthOf } from "../src/sky.js";
import { checkInputs } from "../src/contract.js";

const NAME = "cosmos", { ok, same, done } = checks(NAME);
const note = (id, extra) => ({ id, name: id, cluster: 0, folder: "", tags: [], age: 1, recent: 0, ...extra });
const link = (source, target, kind = "link") => ({ source, target, kind });
const data = {
  nodes: [note("map", { moc: true }), note("a"), note("b"), note("old", { age: 900 }), note("loose"), note("ghost", { ghost: true })],
  links: [link("map", "a", "moc"), link("a", "b")], clusters: [], quality: { stale_days: 180 },
};
const L = cosmosLayout(data);
same("the vault's first sky: its map's star and a black hole", L.bodies.map(b => b.type).sort(), ["blackhole", "star"]);
same("held notes and the body that holds each", L.notes.map(n => [n.id, L.bodies.find(b => b.id === n.body).type]), [["a", "star"], ["b", "star"], ["old", "blackhole"]]);
same("a note nothing holds drifts free; the star's own note and unwritten ones are not listed", L.field.map(n => n.id), ["loose"]);
const dist = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
const a = L.notes[0], star = L.bodies.find(b => b.type === "star");
ok(Math.abs(dist(noteAt(L, a), bodyAt(L, star.id)) - 85) < 1e-6, "a note starts on its orbit round where its star is");
const before = [bodyAt(L, star.id), a.p.slice()];
step(L, 300);
ok(dist(bodyAt(L, star.id), before[0]) > 5, "bodies move");
ok(dist(a.p, before[1]) > 5, "and notes move round them");
let far = 0;
for (let i = 0; i < 200; i++) { step(L, 60); far = Math.max(far, dist(noteAt(L, a), bodyAt(L, star.id))); }
ok(far < 110, "and a note stays with its star: " + far.toFixed(0));
// the grid under the sky: it dips under each body, deeper under the heavier one, and the dip goes where the body goes
// the black hole of stale notes is the middle of the sky: everything goes round it and it stays put
{
  const bodies = [{ id: "s", type: "star", target: "map" }, { id: "h", type: "blackhole", target: "stale", matches: ["old"], orbit: { parent: null, p: [200, 0, 0], v: [0, 0, 1] } },
    { id: "t", type: "blackhole", target: "tasks", matches: [] }];
  const C = cosmosLayout(data, { bodies }), at = id => bodyAt(C, id);
  step(C, 600);
  same("the stale black hole stands in the middle, whatever orbit was saved for it", at("h"), [0, 0, 0]);
  ok(Math.hypot(...at("s")) > 100 && Math.hypot(...at("t")) > 100, "the star and a filter's black hole go round it");
  same("and it stays when something tries to move it", [moveBody(C, "h", [300, 0, 0]).p, at("h")], [[0, 0, 0], [0, 0, 0]]);
  ok(C.notes.filter(n => n.body === "h").every(n => n.p.every(Number.isFinite) && Math.hypot(...n.p) > 60), "its notes circle outside its dark middle");
  ok(trailsOf(C).every(t => t.id !== "h" && t.points.flat().every(Number.isFinite)), "it leaves no trail");
}
// bodies that pass close bend each other's course, up and down as well as round
{
  // two stars going opposite ways, missing each other by 60 in height
  const one = { id: "s1", type: "star", target: "map", orbit: { parent: null, p: [400, 30, -80], v: [0, 0, 0.806] } };
  const two = { id: "s2", type: "star", target: "a", orbit: { parent: null, p: [400, -30, 80], v: [0, 0, -0.806] } };
  const pair = cosmosLayout(data, { bodies: [one, two] }), alone = cosmosLayout(data, { bodies: [one] });
  for (let i = 0; i < 300; i++) { step(pair, 1); step(alone, 1); }
  const at = (C, id) => bodyAt(C, id);
  same("one close pass is counted", pair.passes, 1);
  ok(at(pair, "s1")[1] < at(alone, "s1")[1] - 20, "and pulls the upper one down toward the other: " + (at(pair, "s1")[1] - at(alone, "s1")[1]).toFixed(0));
  ok(trailsOf(pair).find(t => t.id === "s1").span < 300, "whose trail starts again from the pass");
  let out = 0;
  for (let i = 0; i < 3000; i++) { step(pair, 60); out = Math.max(out, Math.hypot(...at(pair, "s1")), Math.hypot(...at(pair, "s2"))); }
  ok(out < 2600, "and no pass throws a body out of the sky: " + out.toFixed(0));
}
// the black hole in the middle is not pushed by what passes it
{
  const C = cosmosLayout(data);
  for (let i = 0; i < 2000; i++) step(C, 5);
  same("the middle stays the middle", bodyAt(C, "hole"), [0, 0, 0]);
}
// the grid is under the sky: a body high over it dips it less
{
  const high = y => wellAt(cosmosLayout(data, { bodies: [{ id: "s", type: "star", target: "map", orbit: { parent: null, p: [400, y, 0], v: [0, 0, 0.8] } }] }), 400, 0);
  ok(high(200) < high(0) - 10, "height counts in the dip: " + high(0).toFixed(0) + " and " + high(200).toFixed(0));
}
{
  const G = cosmosLayout(data), s = G.bodies.find(b => b.type === "star"), h = G.bodies.find(b => b.type === "blackhole");
  const dip = id => { const p = bodyAt(G, id); return wellAt(G, p[0], p[2]); };
  ok(dip(s.id) > wellAt(G, 3000, 3000) + 30, "the grid dips under a star: " + dip(s.id).toFixed(0));
  ok(dip(h.id) > dip(s.id), "further under a black hole: " + dip(h.id).toFixed(0));
  ok(G.bodies.every(b => bodyAt(G, b.id)[1] > G.floor), "the grid lies below every body");
  const was = bodyAt(G, s.id), before = dip(s.id);
  step(G, 600);
  ok(wellAt(G, was[0], was[2]) < before - 5 && dip(s.id) > 30, "and the dip moves with the body");
}
same("a host's own bodies replace the first sky", cosmosLayout(data, { bodies: [{ id: "p", type: "planet", target: "loose" }] }).notes.map(n => n.id), ["loose"]);
// the nebula: the notes with no links at all drift inside one slow cloud
{
  const N = cosmosLayout({ ...data, nodes: [...data.nodes, note("x"), note("y")], links: [...data.links, link("x", "y")] });
  const inside = () => N.field.filter(f => f.neb).every(f => dist(f.p, N.cloud.p) <= N.cloud.r);
  same("only the notes with no links are in the cloud", N.field.filter(f => f.neb).map(f => f.id), ["loose"]);
  ok(inside(), "and start inside it");
  const was = N.cloud.p.slice(), at = N.field.find(f => f.neb).p.slice();
  step(N, 900);
  ok(dist(N.cloud.p, was) > 5 && dist(N.field.find(f => f.neb).p, at) > 5 && inside(), "the cloud goes round, its notes with it");
  ok(cosmosLayout({ ...data, links: [...data.links, link("loose", "ghost")] }).cloud === null, "no unlinked note, no cloud");
}
// the asteroid belt: a rock for every note that is linked to and not written, further out than any orbit's body
{
  const wanted = Array.from({ length: 9 }, (_, i) => ({ id: "wanted:w" + i, name: "W" + i, refs: Array.from({ length: i + 1 }, () => "a"), creatable: true }));
  const B = cosmosLayout({ ...data, wanted });
  same("a rock for each unwritten note, and no other", B.belt.map(k => k.id).sort(), wanted.map(w => w.id));
  const bySize = B.belt.slice().sort((p, q) => p.refs - q.refs);
  ok(bySize.every((k, i) => !i || k.size >= bySize[i - 1].size) && bySize.at(-1).size > bySize[0].size * 1.8, "bigger the more notes link to it");
  const flat = k => Math.hypot(k.p[0], k.p[2]);
  ok(B.belt.every(k => flat(k) > B.span * 0.8 && flat(k) < B.span) && new Set(B.belt.map(k => Math.round(k.p[1]))).size > 3, "in a thick ring out at the edge");
  const bearing = () => B.belt.map(k => Math.atan2(k.p[2], k.p[0])), was = bearing();
  step(B, 2000);
  const gone = bearing().map((a, i) => ({ r: flat(B.belt[i]), turn: (a - was[i] + 2 * Math.PI) % (2 * Math.PI) })).sort((p, q) => p.r - q.r);
  ok(gone.every(g => g.turn > 0.01) && gone[0].turn > gone.at(-1).turn, "the inner rocks overtake the outer ones");
}
// comets: a held note that recent daily notes name has two tails, gas straight away from what it circles, dust curving back
{
  const C = cosmosLayout({ ...data, nodes: [note("map", { moc: true }), note("a", { recent: 2 }), note("b", { recent: 9 }), note("quiet"), note("old", { age: 900, recent: 5 }), note("loose", { recent: 3 })],
    links: [link("map", "a", "moc"), link("map", "b", "moc"), link("map", "quiet", "moc")] });
  same("only held notes named lately, none falling into the black hole, the most named first", C.comets.map(c => c.id), ["b", "a"]);
  ok(C.comets[0].len > C.comets[1].len, "the more often named, the longer its tails");
  step(C, 200);
  for (const c of C.comets) {
    const n = C.notes.find(x => x.id === c.id), T = tailsOf(C, c), from = noteAt(C, n);
    const out = p => p.map((v, i) => v - from[i]), dot = (p, q) => p.reduce((s, v, i) => s + v * q[i], 0), size = p => Math.sqrt(dot(p, p));
    const cos = (p, q) => dot(p, q) / size(p) / size(q), end = out(T.gas.at(-1)), mid = out(T.gas[Math.floor(T.gas.length / 2)]);
    ok(size(out(T.gas[0])) < 1e-6 && size(out(T.dust[0])) < 1e-6, "both tails start at the note");
    ok(cos(end, n.p) > 0.999 && cos(mid, end) > 0.999, "the gas tail is straight and points away from what it circles");
    const tip = out(T.dust.at(-1)), along = n.p.map(v => v / size(n.p)), aside = tip.map((v, i) => v - along[i] * dot(tip, along));
    ok(dot(tip, along) > 0 && size(aside) > size(tip) * 0.2 && dot(aside, n.v) < 0, "the dust tail leans away too, bent back from the way it travels");
    ok(size(tip) < size(end), "and is the shorter");
  }
  const held = Array.from({ length: 40 }, (_, i) => note("n" + String(i).padStart(2, "0"), { recent: i + 1 }));
  const M = cosmosLayout({ ...data, nodes: [note("map", { moc: true }), ...held], links: held.map(h => link("map", h.id, "moc")) });
  same("no more than the 24 most named have tails", M.comets.map(c => c.id), held.slice(16).reverse().map(h => h.id));
}
// the same vault gives the same sky, in whatever order a computer lists its notes and links
{
  const nodes = [note("map", { moc: true }), note("one", { moc: true }), note("two", { moc: true }), note("a", { recent: 3 }), note("b"), note("c", { recent: 3 }), note("old", { age: 900 }), note("loose"), note("alone")];
  const links = [link("map", "a", "moc"), link("map", "b", "moc"), link("one", "c", "moc"), link("two", "b", "moc"), link("a", "c", "gap"), link("b", "c", "similar")];
  const wanted = [{ id: "wanted:x", name: "x", refs: ["a"] }, { id: "wanted:y", name: "y", refs: ["b", "c"] }];
  const sky = d => {
    const S = cosmosLayout({ ...data, ...d });
    step(S, 500);
    const by = list => list.slice().sort((p, q) => (p.id < q.id ? -1 : 1));
    return JSON.stringify({
      bodies: by(S.bodies).map(b => [b.id, bodyAt(S, b.id)]), notes: by(S.notes).map(n => [n.id, n.body, noteAt(S, n)]), field: by(S.field).map(f => [f.id, f.p]),
      belt: by(S.belt).map(k => [k.id, k.p]), comets: by(S.comets).map(c => [c.id, c.len]), worms: by(S.worms).map(w => [w.id, wormPath(S, w)]), trails: by(trailsOf(S)).map(t => [t.id, t.points]),
    }, (k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
  };
  const first = sky({ nodes, links, wanted });
  for (const [turn, said] of [[l => l.slice().reverse(), "back to front"], [l => [...l.slice(3), ...l.slice(0, 3)], "from another start"]])
    same("the same sky with everything listed " + said, sky({ nodes: turn(nodes), links: turn(links), wanted: turn(wanted) }), first);
}
// moving a body: it takes a new orbit from where it is let go, and the host's saved orbit puts it there again
{
  const nodes = [note("map", { moc: true }), note("a"), note("b"), note("old", { age: 900 })];
  const bodies = [{ id: "s", type: "star", target: "map" }, { id: "p", type: "planet", target: "a" }, { id: "h", type: "blackhole", target: "tasks", matches: ["old"] }];
  const make = list => cosmosLayout({ ...data, nodes }, { bodies: list }), off = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
  const W = make(bodies);
  step(W, 600);
  const to = [120, bodyAt(W, "h")[1], -340], before = bodyAt(W, "s");
  const orbit = moveBody(W, "h", to);
  ok(off(bodyAt(W, "h"), to) < 1e-6, "a moved body is where it was let go");
  same("the others stay", bodyAt(W, "s"), before);
  same("it gives the orbit to save", [orbit.parent, orbit.p.length, orbit.v.length], [null, 3, 3]);
  const saved = make(bodies.map(b => (b.id === "h" ? { ...b, orbit } : b)));
  ok(off(bodyAt(saved, "h"), to) < 1e-6, "and a saved orbit starts it there");
  ok(trailsOf(W).find(t => t.id === "h").span === 0, "it has no trail from before the move");
  step(W, 100);
  const t = trailsOf(W).find(x => x.id === "h");
  ok(t.span > 0 && t.span <= 100 && off(t.points.at(-1), to) < 1, "its trail grows from where it was let go");
  const star = bodyAt(W, "s"), near = [star[0] + 90, star[1], star[2] + 40];
  const held = moveBody(W, "p", near);
  same("a planet let go near a star is captured by it", held.parent, "s");
  ok(off(bodyAt(W, "p"), near) < 1e-6, "from where it was let go");
  step(W, 400);
  ok(Math.abs(off(bodyAt(W, "p"), bodyAt(W, "s")) - off(near, star)) < off(near, star) * 0.05, "and circles it");
  const free = moveBody(W, "p", [4000, 0, 0]);
  same("let go far from every star it circles the core", free.parent, null);
  const on = moveBody(W, "p", bodyAt(W, "s"));
  ok(off(bodyAt(W, "p"), bodyAt(W, "s")) >= 20 && on.v.every(Number.isFinite), "let go on a star it sits beside it");
}
// adding and removing bodies: the rest of the sky carries on from where it is
{
  const nodes = [note("map", { moc: true }), note("two", { moc: true }), note("a", { tags: ["project/x"] }), note("b", { tags: ["project/x"] }), note("old", { age: 900 })];
  const links = [link("map", "a", "moc"), link("two", "b", "moc")], d = { ...data, nodes, links }, off = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
  const bodies = [{ id: "s", type: "star", target: "map" }];
  const offered = offers(d, bodies);
  same("it offers what the sky has not got", offered.map(b => [b.type, b.target]), [["star", "two"], ["planet", "tag:project/x"], ["blackhole", "stale"]]);
  same("a black hole comes with the notes it takes", offered[2].matches, ["old"]);
  same("two free maps can make a pair", offers(d, []).map(b => b.type), ["star", "planet", "binary", "blackhole"]);
  same("nothing it has already", offers(d, [...bodies, ...offered]).length, 0);
  const other = offers(d, [{ id: offered[1].id, type: "planet", target: "words" }]).find(b => b.type === "planet");
  ok(other && other.id !== offered[1].id, "an offered body has an id of its own");
  const W = cosmosLayout(d, { bodies });
  step(W, 500);
  const star = bodyAt(W, "s"), to = [-500, 0, 260];
  const { L: grown, body } = addBody(W, d, { bodies }, offered[0], to);
  ok(off(bodyAt(grown, body.id), to) < 1e-6, "an added body is where it was placed");
  ok(off(bodyAt(grown, "s"), star) < 1e-6 && grown.t === W.t, "the others carry on from where they were");
  same("it is saved with its orbit", [grown.asked.length, !!body.orbit.p, trailsOf(grown).find(t => t.id === body.id).span], [2, true, 0]);
  same("and takes its notes", grown.notes.filter(n => n.body === body.id).map(n => n.id), ["b"]);
  const less = reshape(grown, d, { bodies: grown.asked.filter(b => b.id !== body.id) });
  ok(off(bodyAt(less, "s"), star) < 1e-6 && !less.byBody.has(body.id), "removing one leaves the rest in place");
  ok(cosmosLayout(d, { bodies: [] }).bodies.length === 0, "a sky can be emptied");
}
// trails: where each body has just been
{
  const nodes = [note("map", { moc: true }), note("a"), note("b"), note("old", { age: 900 }), note("one", { moc: true }), note("two", { moc: true })];
  const bodies = [{ id: "s", type: "star", target: "map" }, { id: "h", type: "blackhole" }, { id: "p", type: "binary", target: ["one", "two"] }];
  const W = cosmosLayout({ ...data, nodes }, { bodies }), off = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
  const where = t => t.star === undefined ? bodyAt(W, t.body) : bodyAt(W, t.body).map((v, i) => v + pairAt(W, W.byBody.get(t.body), t.star)[i]);
  step(W, 2000);
  const was = trailsOf(W);
  same("one trail for each body, and one for each star of a pair", was.map(t => t.id).sort(), ["p:0", "p:1", "s"]);
  ok(was.every(t => off(t.points[0], where(t)) < 1e-6), "each starts where its body is");
  ok(was.every(t => t.span > 0 && t.span <= 900 && t.points.length === was[0].points.length), "and covers the last stretch of time, no more than 900 frames");
  const long = Object.fromEntries(was.map(t => [t.id, t.points.slice(1).reduce((s, p, i) => s + off(p, t.points[i]), 0)]));
  for (const t of was) {
    const then = cosmosLayout({ ...data, nodes }, { bodies });
    step(then, 2000 - t.span);
    const at = t.star === undefined ? bodyAt(then, t.body) : bodyAt(then, t.body).map((v, i) => v + pairAt(then, then.byBody.get(t.body), t.star)[i]);
    ok(off(t.points.at(-1), at) < Math.max(1, long[t.id] * 0.02), `it ends where the body was then (${t.id}: ${off(t.points.at(-1), at).toFixed(2)} off along ${long[t.id].toFixed(0)})`);
  }
}
// wormholes: a suggested link between two notes in the sky, written links and declined ones left out
{
  const nodes = [note("map", { moc: true }), note("a"), note("b"), note("c"), note("loose")];
  const links = [link("map", "a", "moc"), link("map", "b", "moc"), link("map", "c", "moc"), link("a", "c"),
    link("a", "b", "similar"), link("b", "a", "similar"), link("a", "c", "gap"), link("a", "gone", "gap"),
    { ...link("b", "c", "similar"), w: 3 }, { ...link("loose", "a", "gap"), why: "2x together" }, link("map", "loose", "shared")];
  const ends = L => L.worms.map(w => [w.from, w.to].sort().join("+"));
  const W = cosmosLayout({ ...data, nodes, links });
  same("one per unlinked pair of notes in the sky: seen together first, then the strongest", ends(W), ["a+loose", "b+c", "a+b", "loose+map"]);
  same("and why it is suggested", W.worms[0].why, "2x together");
  same("a declined one stays out, whichever way round", ends(cosmosLayout({ ...data, nodes, links }, { declined: [{ from: "b", to: "a" }] })), ["a+loose", "b+c", "loose+map"]);
  step(W, 150);
  for (const w of W.worms) {
    const path = wormPath(W, w), at = id => { const n = W.notes.find(x => x.id === id), f = W.field.find(x => x.id === id); return n ? noteAt(W, n) : f ? f.p : bodyAt(W, W.bodies.find(x => x.target === id).id); };
    const off = (p, q) => Math.hypot(...p.map((v, i) => v - q[i]));
    ok(off(path[0], at(w.from)) < 1e-6 && off(path.at(-1), at(w.to)) < 1e-6, "its two mouths are on its two notes, wherever they have got to");
    const mid = path[Math.floor(path.length / 2)];
    ok(mid[1] - (path[0][1] + path.at(-1)[1]) / 2 > off(path[0], path.at(-1)) * 0.1, "and it arches up between them");
  }
  const many = Array.from({ length: 20 }, (_, i) => note("m" + String(i).padStart(2, "0")));
  same("no more than 12 are drawn", cosmosLayout({ ...data, nodes: [note("map", { moc: true }), ...many], links: [...many.map(n => link("map", n.id, "moc")), ...many.slice(1).map(n => link("m00", n.id, "gap"))] }).worms.length, 12);
}
same("good inputs", checkInputs("cosmos", data, { bodies: [{ id: "p", type: "planet", target: "x" }], kept: ["a"] }), []);
ok(checkInputs("cosmos", data, { bodies: "star" }).length === 1 && checkInputs("cosmos", data, { bodies: [{ id: "p", type: "moon" }] }).length === 1 && checkInputs("cosmos", data, { kept: "a" }).length === 1, "bad inputs are named");

const page = await openDev();
// health: how many of a body's notes are on their topic's map, linked to two others, and current (a third each)
{
  const H = {
    nodes: [note("map", { moc: true }), note("a"), note("b", { age: 900 }), note("c", { cluster: 1 })],
    links: [link("map", "a", "moc"), link("a", "b")], clusters: [], quality: { stale_days: 180 },
  };
  // a: on the map, next to the map and b, current. b: not on the map, one neighbour, stale.
  same("a note that is mapped, linked and current is healthy", healthOf(H, ["a"]), 100);
  same("one that is none of the three is not", healthOf(H, ["b"]), 0);
  same("a body's health is its notes' share", healthOf(H, ["a", "b"]), 50);
  same("a topic with no map counts that third half", healthOf(H, ["c"]), 50);
  same("no notes, no health", healthOf(H, []), null);
}
// task moons: a moon for each open task of a note, six at most, circling it
{
  const T = cosmosLayout({ ...data, nodes: data.nodes.map(n => (n.id === "a" ? { ...n, tasks: 2 } : n.id === "loose" ? { ...n, tasks: 40 } : n.id === "map" ? { ...n, tasks: 3 } : n)) });
  const moons = () => moonsOf(T);
  same("a moon for each open task, six at most, none for the rest", ["a", "loose", "b", "map"].map(id => moons().filter(m => m.id === id).length), [2, 6, 0, 0]);
  const held = T.notes.find(n => n.id === "a"), off = () => moons().filter(m => m.id === "a").map(m => dist(m.p, noteAt(T, held)));
  ok(off().every(d => d > SIZE.note && d < SIZE.note * 4), "close round its note: " + off().map(d => d.toFixed(1)));
  ok(dist(moons()[0].p, moons()[1].p) > SIZE.note, "apart from each other");
  const was = moons().find(m => m.id === "a").p, from = was.map((v, i) => v - noteAt(T, held)[i]);
  step(T, 60);
  const now = moons().find(m => m.id === "a").p.map((v, i) => v - noteAt(T, held)[i]);
  ok(dist(now, from) > 1, "and they go round it");
}
if (!page) { done(); skip(NAME); }
const { ev } = page, V = "window.__views", A = `${V}.api`;
// textContent for the key: its later entries are folded behind its "more" button
const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {})[${JSON.stringify(sel === ".vgv-legend" ? "textContent" : "innerText")}] || ""`);
try {
  same("the Cosmos mounts", await page.mount("cosmos"), null);
  await page.drawn();
  const pic = await page.pixels();
  ok(pic.lit > 20000 && pic.colours > 40, `the sky is drawn (${pic.lit} pixels, ${pic.colours} colour groups)`);
  ok(/^\d+ bod(y|ies) holds? \d+ notes?( · \d+ drift free)?$/.test(await text(".vgv-stat")), `the stat line: ${await text(".vgv-stat")}`);
  ok((await text(".vgv-legend")).includes("black hole = notes not edited in"), "the key explains the black hole");
  await page.shot("cosmos");
  const lay = await ev(`(() => { const l = ${A}.layout(); return { notes: l.notes.map(n => [n.id, n.body]), stars: l.bodies.filter(b => b.type === "star").map(b => [b.id, b.target]) }; })()`);
  let hit = null;
  for (const [id] of lay.notes) { hit = await page.find("note", id); if (hit) break; }
  ok(!!hit, "a held note is on screen to press");
  if (hit) { await page.click(hit); same("a click opens it", await ev("window.__opened"), hit.id); }
  let body = null;
  for (const [id] of lay.stars) { body = await page.find("body", id); if (body) break; }
  ok(!!body, "a star is on screen to press");
  if (body) {
    await page.click(body);
    same("pressing a star shows only its notes", await ev(`${A}.focus()`), body.id);
    await ev("window.__opened = null");
    const open = await ev(`(() => { const b = [...document.querySelectorAll(".vgv-controls button")].find(x => x.textContent.startsWith("Open ")); if (!b) return false; b.click(); return true; })()`);
    ok(open, "and offers to open its map");
    same("which opens it", await ev("window.__opened"), lay.stars.find(s => s[0] === body.id)[1]);
    await ev(`document.querySelector(".vgv-chip button").click()`);
    same("the chip clears it", await ev(`${A}.focus()`), null);
  }
  ok((await text(".vgv-legend")).includes("grid = gravity"), "the key explains the grid");
  const g1 = await ev(`${A}.dip()`);
  ok(g1.drop > 30 * 0.06, "the grid on screen dips: " + g1.drop.toFixed(1));
  await ev(`${A}.step(900)`); await page.drawn();
  const g2 = await ev(`${A}.dip()`);
  ok(Math.hypot(g2.x - g1.x, g2.z - g1.z) > 0.5, "and its deepest point moves as the sky does");
  await ev(`${A}.step(-900)`);
  // stars: the surface turns and a corona faces the viewer; the two stars of a pair light the sides they turn to each other
  await page.mount("cosmos"); await page.drawn();   // afresh: the sky holds still under a pointer that rests on it
  const suns = () => ev(`${A}.suns()`);
  const s1 = await suns();
  ok(s1.length > 0 && s1.every(s => s.corona > 0.99), "every star has a corona that faces the viewer");
  // with motion on (the dev page mounts without it), in a view of its own
  await ev(`(() => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:500px;height:400px"; document.body.appendChild(el);
    window.__m = VaultGraphViews.mountViews(el, { view: "cosmos", data: window.__DATA, motion: true, onOpen() {}, onAction() {} }); window.__el = el; })()`);
  const turns = async () => { await ev("new Promise(r => setTimeout(r, 700))"); return ev("window.__m.api.suns()"); };
  const m1 = await turns(), m2 = await turns();
  ok(m1.length > 0 && m2.every((s, i) => s.turned - m1[i].turned > 0.02 && s.swirl - m1[i].swirl > 0.005), "its surface and corona move");
  ok(m2.every(s => s.corona > 0.99), "the corona still facing the viewer");
  await ev("window.__m.dispose(); window.__el.remove()");
  ok(s1.every(s => s.lit === null), "a lone star has no lit side");
  const two = await ev("window.__DATA.nodes.slice(0, 2).map(n => n.id)");
  await ev(`${V}.update({ bodies: [{ id: "pair", type: "binary", target: ${JSON.stringify(two)} }] })`); await page.drawn();
  const pair = await suns();
  ok(pair.length === 2 && pair.every(s => s.lit > 0.99), `each star of a pair is lit on the side facing the other (${pair.map(s => s.lit && s.lit.toFixed(2))})`);
  await ev(`${A}.step(400)`); await page.drawn();
  ok((await suns()).every(s => s.lit > 0.99), "and stays so as the two circle");
  await page.shot("cosmos-pair");
  // planets: the day side faces the star the planet circles (the nearest star when it circles none), the far side is dark
  const sky = await ev(`(() => { const maps = window.__DATA.nodes.filter(n => n.moc); return { map: maps[0].id, word: window.__DATA.nodes.find(n => !n.moc).name.split(" ")[0] }; })()`);
  await ev(`${V}.update({ bodies: [{ id: "s", type: "star", target: ${JSON.stringify(sky.map)} }, { id: "p", type: "planet", target: ${JSON.stringify(sky.word)} }] })`); await page.drawn();
  const worlds = () => ev(`${A}.worlds()`);
  const w = await worlds();
  ok(w.length === 1 && w[0].star === "s" && w[0].day > 0.99, `a planet's day side faces its star (${JSON.stringify(w)})`);
  ok(w.length === 1 && w[0].night > 0.6 && w[0].noon === 0, "its far side is dark and its near side clear");
  await ev(`${A}.step(1500)`); await page.drawn();
  ok((await worlds()).every(x => x.day > 0.99), "and the day side follows as it goes round");
  const key = await ev(`document.querySelector(".vgv-legend").textContent`);
  ok(key.includes("planet =") && !key.includes("black hole ="), `the key names what is in the sky now (${key})`);
  await page.shot("cosmos-planet");
  await ev(`${V}.update({ bodies: [{ id: "p", type: "planet", target: ${JSON.stringify(sky.word)} }] })`); await page.drawn();
  ok((await worlds()).every(x => x.star === null && x.day > 0.99), "with no star in the sky it is lit from the middle");
  // two stars going opposite ways: after they pass, the lines drawn are the new courses
  const meet = [["s1", 30, -80, 0.806], ["s2", -30, 80, -0.806]].map(([id, y, z, v]) => ({ id, type: "star", target: sky.map, orbit: { parent: null, p: [400, y, z], v: [0, 0, v] } }));
  await ev(`${V}.update({ bodies: ${JSON.stringify(meet)} })`); await page.drawn();
  const lines = await ev(`${A}.paths()`);
  await ev(`${A}.step(300)`); await page.drawn();
  same("the two passed close", await ev(`${A}.layout().passes`), 1);
  ok(JSON.stringify(await ev(`${A}.paths()`)) !== JSON.stringify(lines), "and their orbit lines are drawn again");
  await page.mount("cosmos"); await page.drawn();
  // the black hole: light bent over its top and under it, and notes drawn out towards it, the nearer the longer
  // brightness of the picture in squares set out from the middle of the dark circle, in its radii
  const around = () => ev(`(async () => { const V = window.__views, s = V.api.holes()[0].screen, img = new Image(); img.src = V.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const k = img.width / s.width, w = Math.max(2, Math.round(s.r * 0.5 * k));
    const mean = (dx, dy) => { const d = x.getImageData(Math.round((s.x + dx * s.r) * k - w / 2), Math.round((s.y + dy * s.r) * k - w / 2), w, w).data; let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2]; return t / (d.length / 4); };
    const most = (at) => Math.max(...[1.15, 1.35, 1.55, 1.75].map(at));
    return { r: s.r, holes: V.api.holes().length, middle: mean(0, -0.45), over: most(d => mean(0, -d)), left: mean(-1.75, 0), right: mean(1.75, 0) }; })()`);
  const low = await around();
  ok(low.holes === 1 && low.r > 8, `the Cosmos has one black hole, big enough to see (${JSON.stringify(low)})`);
  const middle = await ev(`(() => { const s = window.__views.api.holes()[0].screen; return { x: s.x / s.width, r: s.r }; })()`);
  ok(Math.abs(middle.x - 0.5) < 0.12 && middle.r > 20, `it stands in the middle of the picture (${JSON.stringify(middle)})`);
  ok(low.middle < low.over * 0.35, `dark in the middle, with the far side of the disc bent over the top (${JSON.stringify(low)})`);
  ok(Math.max(low.left, low.right) > Math.min(low.left, low.right) * 1.25, "the side of the disc coming towards the viewer is brighter");
  await page.shot("cosmos-hole");
  const falls = () => ev(`${A}.falls()`);
  const drawnOut = f => f.filter(n => n.falling).every(n => n.stretch > 1.3 && n.toward > 0.99);
  const f = await falls(), going = f.filter(n => n.falling).sort((a, b) => a.far - b.far);
  ok(going.length > 1 && drawnOut(f), `every falling note is drawn out towards the black hole (${going.length}: ${going.slice(0, 3).map(n => n.stretch.toFixed(2))})`);
  ok(going.length > 1 && going[0].far < going.at(-1).far && going[0].stretch > going.at(-1).stretch, "the nearer, the longer");
  ok(f.some(n => !n.falling) && f.filter(n => !n.falling).every(n => Math.abs(n.stretch - 1) < 1e-3), "a note round a star stays round");
  await ev(`${A}.step(700)`); await page.drawn();
  ok(drawnOut(await falls()), "and still points at it further round");
  await ev(`${A}.step(-700)`);
  const gas = () => ev(`${A}.gas()`);
  const g = await gas();
  const alone = await ev(`(() => { const D = window.__DATA, linked = new Set(D.links.filter(l => l.kind === "link" || l.kind === "moc").flatMap(l => [l.source, l.target])); return ${A}.layout().field.filter(f => !linked.has(f.id)).length; })()`);
  ok(alone > 0, "the sample vault has notes with no links");
  ok(!!g && g.layers >= 12 && g.depth > 0.5 * g.radius && g.notes === alone && g.inside === alone,
    `the cloud is layered gas with depth, and its notes are drawn inside it (${JSON.stringify(g)})`);
  await ev(`${A}.step(900)`); await page.drawn();
  const later = await gas();
  ok(later.inside === alone && later.moved > 0.1, `the gas travels with its notes (${JSON.stringify(later)})`);
  await ev(`${A}.step(-900)`); await page.drawn();
  await page.shot("cosmos-cloud");
  ok((await text(".vgv-legend")).includes("cloud = notes with no links"), "the key explains the cloud");
  await ev(`[...document.querySelectorAll(".vgv-labels > *")].find(n => n.textContent === "Unlinked notes").click()`); await page.drawn();
  ok((await ev(`${A}.focus()`)) === "cloud" && /Unlinked notes: \d+ notes?/.test(await ev("document.body.innerText")), "pressing the cloud's name shows only its notes");
  await ev(`${A}.pick("cloud")`); await page.drawn();
  // the first job and what changed since the last visit, handed in by the host
  await ev(`(() => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:900px;height:700px;z-index:9;background:#000"; document.body.appendChild(el); window.__did = [];
    const held = cosmosLayoutIds(); window.__since = held;
    window.__j = VaultGraphViews.mountViews(el, { view: "cosmos", onOpen: id => { window.__jopened = id; }, data: window.__DATA, inputs: { first: { key: "k1", title: "Link A to B", why: "They share three notes" }, since: { day: "2026-07-01", ids: held } }, onAction: (a, d) => window.__did.push([a, d]) }); window.__je = el;
    function cosmosLayoutIds() { return ${A}.layout().notes.slice(0, 2).map(n => n.id); } })()`);
  const press = label => ev(`(() => { const b = [...window.__je.querySelectorAll("button")].find(x => x.textContent === ${JSON.stringify(label)}); if (b) b.click(); return !!b; })()`);
  await press("What is this?");
  const card = () => ev(`window.__je.querySelector(".vgv-insights").innerText`);
  const said = await card();
  ok(said.indexOf("First job: Link A to B. They share three notes") >= 0 && said.indexOf("First job") < said.indexOf("holds the most"), `the first job leads what to do next (${said.slice(0, 200)})`);
  ok(await press("Do it"), "it has a button");
  same("which tells the host", await ev("window.__did"), [["first-job", { key: "k1" }]]);
  ok((await card()).includes("2 notes added or changed since your last visit on Jul 1."), `what changed is said (${(await card()).slice(0, 300)})`);
  await ev(`[...window.__je.querySelectorAll(".vgv-insights div")].find(d => d.textContent.startsWith("2 notes added") && d.querySelector("button")).querySelector("button").click()`);
  same("and narrows the sky to them", await ev("window.__j.api.focus()"), "since");
  ok((await ev("window.__je.innerText")).includes("Since your last visit: 2 notes"), "which the bar says");
  await ev(`window.__j.update({ first: null })`);
  await press("What is this?"); if (!(await ev(`window.__je.querySelector(".vgv-insights").offsetParent !== null`))) await press("What is this?");
  ok(!(await card()).includes("First job"), "a job that is done leaves the card");
  // zoomed in, the notes in the middle say their names
  const zoomed = () => ev(`[...window.__je.querySelectorAll(".vgv-name")].filter(n => n.style.display !== "none").map(n => { const r = n.getBoundingClientRect(); return { text: n.textContent, l: r.left, t: r.top, r: r.right, b: r.bottom }; })`);
  const wheel = by => ev(`{ const c = window.__je.querySelector("canvas"), r = c.getBoundingClientRect(); for (let i = 0; i < 12; i++) c.dispatchEvent(new WheelEvent("wheel", { deltaY: ${by}, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true })) }`);
  same("no note names from the opening distance", (await zoomed()).length, 0);
  await wheel(-120); await page.drawn();
  const near = await zoomed();
  ok(near.length > 0 && near.length <= 12, `zooming in names the notes in the middle (${near.length})`);
  ok(near.every((a, i) => near.every((b, j) => i === j || a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1)), "and no name covers another");
  await ev(`window.__jopened = null; window.__je.querySelector(".vgv-name").click()`);
  ok(await ev(`window.__jopened !== null`), "pressing a name opens that note");
  await wheel(120); await wheel(120); await page.drawn();
  same("and they go when zoomed back out", (await zoomed()).length, 0);
  await ev(`window.__j.dispose(); window.__je.remove()`);
  const rocks = () => ev(`${A}.rocks()`);
  const sample = await ev("window.__DATA"), unwritten = sample.wanted.length + 5;
  same("mounts with more unwritten notes", await page.mount("cosmos", undefined, { ...sample, wanted: [...sample.wanted, ...Array.from({ length: 5 }, (_, i) => ({ id: "wanted:w" + i, name: "Unwritten " + i, refs: sample.nodes.slice(0, 1 + i * 2).map(n => n.id), creatable: true }))] }), null);
  await page.drawn();
  const r0 = await rocks();
  ok(r0.count === unwritten && r0.uneven && r0.sizes > 1, `each is drawn as a lumpy rock of its own size (${JSON.stringify(r0)})`);
  await ev(`${A}.step(300)`); await page.drawn();
  const r1 = await rocks();
  ok(r1.moved > 0.05 && r1.turned > 0.2, `which moves and tumbles (${JSON.stringify(r1)})`);
  await ev(`${A}.step(-300)`); await page.drawn();
  ok((await text(".vgv-legend")).includes("rock = a note linked to but not written"), "the key explains the rocks");
  await page.shot("cosmos-belt");
  ok((await text(".vgv-legend")).includes("bigger the more notes link to it"), "and what their size means");
  const comets = () => ev(`${A}.comets()`);
  const c0 = await comets();
  ok(c0.length > 2 && c0.length <= 24, "comets are drawn: " + c0.length);
  ok(c0.every(c => c.away > 0.99 && c.gas > c.dust && c.bend > 0.1), `each with a straight gas tail pointing away and a shorter, bent dust tail (${JSON.stringify(c0[0])})`);
  await ev(`${A}.step(300)`); await page.drawn();
  const c1 = await comets();
  ok(c1.some((c, i) => Math.hypot(...c.at.map((v, k) => v - c0[i].at[k])) > 0.05) && c1.every(c => c.away > 0.99 && c.off < 0.01), "the tails go with their notes");
  await ev(`${A}.step(-300)`); await page.drawn();
  ok((await text(".vgv-legend")).includes("tail = a note recent daily notes name"), "the key explains the tails");
  await page.shot("cosmos-comets");
  const trails = () => ev(`${A}.trails()`);
  const t0 = await trails();
  ok(t0.length > 2 && t0.every(t => t.off < 0.01 && t.long > 0.1 && t.head > t.end * 4), `each body drags a trail that starts on it and fades out behind (${JSON.stringify(t0[0])})`);
  await ev(`${A}.step(300)`); await page.drawn();
  const t1 = await trails();
  ok(t1.every(t => t.off < 0.01) && t1.some((t, i) => Math.hypot(...t.at.map((v, k) => v - t0[i].at[k])) > 0.05), "the trails follow their bodies");
  await ev(`${A}.step(-300)`); await page.drawn();
  ok((await text(".vgv-legend")).includes("arc = where a body has just been"), "the key explains the trails");
  await page.shot("cosmos-trails");
  // dragging a body moves it; dragging the empty sky still turns the view
  {
    await page.mount("cosmos"); await page.drawn();
    let grip = null;
    for (const [id] of lay.stars) { grip = await page.find("body", id); if (grip) break; }
    const where = () => ev(`${A}.layout().byBody.get(${JSON.stringify(grip.id)}).p.slice()`), turn = () => ev("window.__views.turn()");
    await ev("window.__actions.length = 0; window.__actionDetail = null");
    const was = await where(), view = await turn(), to = { x: grip.x + 70, y: grip.y + 45 };
    await page.drag(grip, to);
    const now = await where();
    ok(Math.hypot(...now.map((v, i) => v - was[i])) > 5, "dragging a body moves it");
    same("without turning the view", await turn(), view);
    same("the dragged body is under the pointer", await ev(`(window.__views.keyAt(${to.x}, ${to.y}) || {}).id`), grip.id);
    const [said, detail] = await ev("[window.__actions.slice(), window.__actionDetail]");
    same("the host is told where it went", [said, detail.id, detail.orbit.p.length], [["move-body"], grip.id, 3]);
    ok((await text(".vgv-controls")).includes("Moved"), "the view says it moved");
    await ev(`${A}.step(100)`);
    const stood = await where();
    await ev(`window.__views.update({ bodies: ${A}.layout().asked })`); await page.drawn();
    same("the host handing back the saved bodies leaves the sky where it was", await where(), stood);
    ok(await page.press("Put it back"), "with a way back");
    const back = await where();
    ok(Math.hypot(...back.map((v, i) => v - was[i])) < 1e-6, "Undo returns it");
    same("and the host is told", await ev("[window.__actions.slice(), window.__actionDetail]"), [["move-body", "move-body"], { id: grip.id, orbit: null }]);
    let empty = (await page.grid()).find(c => !c.key);
    await page.drag(empty, { x: empty.x + 80, y: empty.y });
    ok((await turn()).yaw !== view.yaw, "dragging the empty sky turns the view");
    await page.mount("cosmos"); await page.drawn();
  }
  ok(String(await page.mount("cosmos", { bodies: [{ id: "s", type: "star", target: "x", orbit: { p: [1] } }] })).includes("orbit"), "a saved orbit that is not whole is refused");
  await page.mount("cosmos"); await page.drawn();
  // removing a body, adding one by tapping the sky, and taking either back
  {
    await page.mount("cosmos"); await page.drawn();
    const ids = () => ev(`${A}.layout().bodies.map(b => b.id).sort()`), all = await ids();
    let grip = null;
    for (const [id] of lay.stars) { grip = await page.find("body", id); if (grip) break; }
    await page.click(grip);
    await ev("window.__actions.length = 0");
    ok(await page.press("Remove this body"), "a picked body can be removed");
    same("it goes", await ids(), all.filter(i => i !== grip.id));
    same("the host is told", await ev("[window.__actions.slice(), window.__actionDetail]"), [["remove-body"], { id: grip.id }]);
    ok(await page.press("Put it back"), "removing can be undone");
    same("it is back", await ids(), all);
    same("and the host is told", await ev("[window.__actions.at(-1), window.__actionDetail.body.id]"), ["add-body", grip.id]);
    await page.click(await page.find("body", grip.id));
    await page.press("Remove this body");
    ok(await page.press("Add a body"), "a body can be added");
    ok((await text(".vgv-controls")).includes("Star"), "a star is on offer");
    await ev(`[...document.querySelectorAll(".vgv-controls button")].find(b => b.title.startsWith("Add a star")).click()`);
    ok((await text(".vgv-controls")).includes("Tap the sky"), "it asks where");
    const spot = (await page.grid()).filter(c => !c.key).sort((p, q) => Math.hypot(p.x - grip.x, p.y - grip.y - 40) - Math.hypot(q.x - grip.x, q.y - grip.y - 40))[0];
    const view = await ev("window.__views.turn()");
    await ev("window.__actions.length = 0");
    await page.click(spot); await page.drawn();
    const added = await ev("window.__actionDetail.body");
    same("tapping the sky places it", [await ev("window.__actions.slice()"), (await ids()).length], [["add-body"], all.length]);
    // a note may pass in front of it, so the nearest place it answers at
    const near = Math.min(...(await page.grid(4)).filter(c => c.key && c.key.id === added.id).map(c => Math.hypot(c.x - spot.x, c.y - spot.y)));
    ok(near < 30, `under the finger (${near.toFixed(0)}px away)`);
    same("without turning the view", await ev("window.__views.turn()"), view);
    ok(await page.press("Put it back"), "adding can be undone");
    same("it goes again", [(await ids()).length, await ev("window.__actions.at(-1)")], [all.length - 1, "remove-body"]);
    await page.press("Add a body");
    ok(await page.press("Cancel"), "adding can be called off");
    ok((await text(".vgv-controls")).includes("Pick a note"), "back to the sky");
    await page.mount("cosmos", { bodies: [] }); await page.drawn();
    ok(await page.press("Add a body"), "an emptied sky still offers to add a body");
    await page.mount("cosmos"); await page.drawn();
  }
  // populating the sky from what the host proposes, arranging it, and how fast it moves
  {
    const two = await ev("window.__DATA.nodes.filter(n => n.moc).slice(0, 2).map(n => n.id)");
    const proposals = two.map((target, i) => ({ type: "star", target, name: "Map " + i, kind: "Map", count: 5 }));
    const ids = () => ev(`${A}.layout().bodies.map(b => b.id).sort()`);
    await page.mount("cosmos", { bodies: [], proposals }); await page.drawn();
    same("an emptied sky holds no body", await ids(), []);
    ok(await page.press("Add bodies for the maps and tags that have none"), "Populate is offered");
    const shown = await text(".vgv-controls");
    ok(shown.includes("2 bodies proposed") && shown.includes("Map 0") && shown.includes("Map 1"), "it lists what it would add: " + shown);
    same("and adds nothing yet", await ids(), []);
    ok(await page.press("Cancel"), "it can be called off");
    same("which leaves the sky as it was", await ids(), []);
    await page.press("Add bodies for the maps and tags that have none");
    await ev("window.__actions.length = 0");
    ok(await page.press("Add every proposed body"), "Add all");
    const got = await ids();
    same("both bodies are in the sky", got.length, 2);
    same("the host is told of each", await ev("window.__actions.slice()"), ["add-body", "add-body"]);
    ok(!(await ev(`[...document.querySelectorAll(".vgv-controls button")].some(b => b.title === "Add bodies for the maps and tags that have none")`)), "nothing is left to populate");
    ok(await page.press("Put it back"), "one Undo takes them all back");
    same("the sky is empty again", await ids(), []);
    same("and the host is told of each", await ev("window.__actions.slice(-2)"), ["remove-body", "remove-body"]);
    // Arrange puts moved bodies back on their own orbits
    const orbit = { parent: null, p: [30, 0, 0], v: [0, 0, 1.2] };
    await page.mount("cosmos", { bodies: two.map((target, i) => ({ id: "s" + i, type: "star", target, ...(i ? { orbit } : {}) })) }); await page.drawn();
    const orbits = () => ev(`${A}.layout().asked.map(b => !!b.orbit)`);
    same("one body sits on a saved orbit", await orbits(), [false, true]);
    await ev("window.__actions.length = 0; window.__actionDetail = null");
    ok(await page.press("Put every body back on its own orbit"), "Arrange is offered");
    same("no body keeps a saved orbit", await orbits(), [false, false]);
    same("the host is told which one", await ev("[window.__actions.slice(), window.__actionDetail]"), [["move-body"], { id: "s1", orbit: null }]);
    ok(await page.press("Put it back"), "Arrange can be undone");
    same("the saved orbit is back", await orbits(), [false, true]);
    same("and the host is told", await ev("window.__actionDetail.id + (window.__actionDetail.orbit ? '+orbit' : '')"), "s1+orbit");
    // the sky keeps one pace: Pause holds it, and there is no speed to choose
    await ev(`(() => { const el = document.createElement("div"); el.style.cssText = "position:fixed;left:0;top:0;width:500px;height:400px"; document.body.appendChild(el);
      window.__m = VaultGraphViews.mountViews(el, { view: "cosmos", data: window.__DATA, motion: true, onOpen() {}, onAction() {} }); window.__el = el; })()`);
    ok(await ev(`![...window.__el.querySelectorAll(".vgv-controls button")].some(b => /^Speed/.test(b.textContent))`), "Cosmos offers no speed button");
    // layers: each thing the sky draws can be switched off and on, and switching it off hides it in the picture
    const btn = text => ev(`(() => { const b = [...window.__el.querySelectorAll(".vgv-controls button")].find(b => b.textContent.trim() === ${JSON.stringify(text)}); if (b) b.click(); return !!b; })()`);
    const layer = k => ev(`(window.__m.api.layers().find(l => l[0] === ${JSON.stringify(k)}) || [])[1]`);
    ok(await btn("Layers"), "a Layers button is offered");
    same("the grid is drawn at first", await layer("grid"), true);
    ok(await btn("Grid on"), "Grid is listed as on");
    same("pressing it hides the grid", await layer("grid"), false);
    ok(await btn("Grid off") && (await layer("grid")) === true, "and pressing again shows it");
    ok(await btn("Orbits on") && (await layer("orbits")) === false && (await layer("grid")) === true, "each layer is switched on its own");
    ok(await btn("Done") && !(await btn("Orbits off")), "Done closes the list");
    await ev("window.__m.dispose(); window.__el.remove()");
    await page.mount("cosmos"); await page.drawn();
  }
  // wormholes on screen: pressing a throat offers the link, and the host does the writing
  const worms = () => ev(`${A}.worms()`), chosen = () => ev(`${A}.chosen()`), words = () => ev("document.body.innerText");
  const w0 = await worms();
  ok(w0.length > 2 && w0.length <= 12 && w0.every(w => w.off < 0.01 && w.rise > 0), `wormholes are drawn from note to note, arched (${w0.length}: ${JSON.stringify(w0[0])})`);
  await ev(`${A}.step(300)`); await page.drawn();
  const w1 = await worms();
  ok(w1.every(w => w.off < 0.01) && w1.some((w, i) => Math.hypot(...w.at.map((v, k) => v - w0[i].at[k])) > 0.05), "their mouths go with their notes");
  await ev(`${A}.step(-300)`); await page.drawn();
  ok((await text(".vgv-legend")).includes("tunnel = a suggested link"), "the key explains the tunnels");
  await page.shot("cosmos-wormholes");
  let hole = null;
  for (const w of await worms()) { hole = await page.find("worm", w.id); if (hole) break; }
  ok(!!hole, "a throat is on screen to press");
  if (hole) {
    await page.click(hole); await page.drawn();
    const w = await chosen();
    ok(w && w.id === hole.id, "pressing it picks that suggestion");
    const said = await words();
    ok(said.includes("Link ") && said.includes(w.why) && ["Add link", "Decline", "Close"].every(t => said.includes(t)), "which says what it would link and why, with Add link, Decline and Close");
    await page.shot("cosmos-wormhole-offer");
    await ev("window.__actions.length = 0; window.__actionDetail = null; window.__opened = null");
    await page.press("Skip this link"); await page.drawn();
    same("Decline tells the host which link", await ev("[window.__actions.slice(), window.__actionDetail]"), [["decline-link"], { from: w.from, to: w.to }]);
    const next = await chosen();
    ok(next && next.id !== w.id && !(await worms()).some(x => x.id === w.id), "its tunnel goes and the next suggestion is offered");
    await ev("window.__actions.length = 0");
    await page.press("Add this link"); await page.drawn();
    same("Add link tells the host", await ev("[window.__actions.slice(), window.__actionDetail]"), [["add-link"], { from: next.from, to: next.to }]);
    ok(!(await worms()).some(x => x.id === next.id), "and its tunnel goes");
    await page.press("Close the suggestion"); await page.drawn();
    ok((await chosen()) === null && (await words()).includes("Pick a note to open it"), "Close goes back to the sky");
    await page.mount("cosmos", { declined: [{ from: w.from, to: w.to }] }); await page.drawn();
    ok((await worms()).length > 0 && !(await worms()).some(x => x.id === w.id), "a link the host remembers as declined stays gone");
    await ev("window.__views.update({ declined: [] })"); await page.drawn();
    ok((await worms()).some(x => x.id === w.id), "and comes back when the host forgets it");
    await page.mount("cosmos"); await page.drawn();
  }
  let rock = null;
  for (const id of await ev(`${A}.layout().belt.map(k => k.id)`)) { rock = await page.find("note", id); if (rock) break; }
  ok(!!rock, "a rock is on screen to press");
  if (rock) { await ev("window.__opened = null"); await page.click(rock); same("pressing it opens that note", await ev("window.__opened"), rock.id); }
  // health rings and task moons on the page
  {
    const base = await ev("window.__DATA");
    await page.mount("cosmos"); await page.drawn();
    const held = await ev(`${A}.layout().notes.map(n => n.id)`);
    await page.mount("cosmos", undefined, { ...base, nodes: base.nodes.map(n => ({ ...n, tasks: held.slice(0, 40).includes(n.id) ? 3 : 0 })) }); await page.drawn();
    const rings = await ev(`${A}.rings()`), scored = await ev(`${A}.layout().bodies.filter(b => b.type !== "blackhole" && b.type !== "repulsor" && ${A}.layout().notes.some(n => n.body === b.id)).map(b => b.id)`);
    same("a ring round each body that holds notes, none round a black hole", rings.map(r => r.id).sort(), scored.sort());
    ok(rings.length && rings.every(r => r.health >= 0 && r.health <= 100 && Math.abs(r.share - r.health / 100) < 0.02), "each arc as long as its body is healthy: " + JSON.stringify(rings[0]));
    ok(rings.every(r => r.facing > 0.999), "and facing the viewer");
    ok(rings.every(r => r.colour === (r.health >= 70 ? "#4ade80" : r.health >= 40 ? "#facc15" : "#f87171")), "coloured by how healthy");
    const body = await page.find("body", rings[0].id);
    ok(!!body, "a ringed body is on screen");
    if (body) { await page.hover(body); ok((await ev("document.body.innerText")).includes(rings[0].health + "% healthy"), "its tip says how healthy it is"); }
    { const key = await text(".vgv-legend"); ok(/ring/.test(key) && /moon/.test(key), "the key explains rings and moons: " + key); }
    let moon = null;
    for (const id of held.slice(0, 40)) { moon = await page.find("moon", id); if (moon) break; }
    ok(!!moon, "a task moon is on screen to press");
    if (moon) { await ev("window.__opened = null"); await page.click(moon); same("pressing it opens its note", await ev("window.__opened"), moon.id); }
    const plain = base.nodes.filter(n => held.slice(0, 40).includes(n.id) && !n.moc && !n.person && !n.ghost).length;
    same("three moons drawn for each of those notes, none for a map", await ev(`${A}.moons()`), 3 * plain);
    await page.shot("rings");
    await page.mount("cosmos"); await page.drawn();
  }
  // framed so that every body and the cloud stay on the screen, between the key and the buttons, all the way round the cloud's trip
  for (const mobile of [false, true]) {
    const tab = mobile ? await openDev({ mobile }) : page, where = mobile ? "on a phone" : "on a desktop";
    await tab.mount("cosmos"); await tab.drawn();
    ok(await tab.ev(`[...document.querySelectorAll(".vgv-labels > *")].some(n => n.textContent === "Unlinked notes" && n.offsetParent)`), `the cloud's name is shown ${where}`);
    const angle = `Math.atan2(${A}.layout().cloud.p[2], ${A}.layout().cloud.p[0])`, from = await tab.ev(angle);
    await tab.ev(`${A}.step(100)`);
    const to = await tab.ev(angle), turned = Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
    const each = Math.round((100 * 2 * Math.PI) / 12 / turned), lost = [];
    for (let i = 0; i < 12; i++) {
      await tab.drawn();
      const s = await tab.ev(`${A}.spots()`);
      const out = s.spots.filter(p => p.x - p.r < 0 || p.x + p.r > s.width || p.y < s.top || p.y > s.bottom).map(p => `${p.id} at ${Math.round(p.x)},${Math.round(p.y)}`);
      if (out.length || s.spots.length !== s.count) lost.push(`step ${i}: ${out.join(", ") || "behind the camera"}`);
      await tab.ev(`${A}.step(${each})`);
    }
    ok(turned > 0 && !lost.length, `every body and the cloud stay on the screen ${where} (${lost.join("; ")})`);
    await tab.shot(mobile ? "framed-phone" : "framed");
    if (mobile) await tab.close();
  }
  // everything drawn can be pressed where it is drawn: bodies and wormholes as the sky opens; a note or a moon, which a
  // nearer thing may cover for a while, at some point of the sky's motion
  for (const mobile of [false, true]) {
    const tab = mobile ? await openDev({ mobile }) : page, where = mobile ? "on a phone" : "on a desktop";
    await tab.mount("cosmos"); await tab.drawn();
    const base = await tab.ev("window.__DATA"), held = await tab.ev(`${A}.layout().notes.map(n => n.id)`);
    await tab.mount("cosmos", undefined, { ...base, nodes: base.nodes.map(n => ({ ...n, tasks: held.slice(0, 12).includes(n.id) ? 2 : 0 })) });
    await tab.drawn();
    const seen = new Set(), all = new Set(), opening = await tab.ev(`${A}.reach()`);
    for (let i = 0; i < 16; i++) {
      for (const t of await tab.ev(`${A}.reach()`)) { all.add(t.kind + " " + t.id); if (t.reached) seen.add(t.kind + " " + t.id); }
      await tab.ev(`${A}.step(173)`); await tab.drawn();
    }
    for (const kind of ["body", "worm"]) {
      const of = opening.filter(t => t.kind === kind), lost = of.filter(t => !t.reached).map(t => t.id);
      ok(of.length > 0 && !lost.length, `every ${kind} can be pressed as the sky opens ${where} (${of.length}; not ${lost.slice(0, 4).join(", ")})`);
    }
    for (const kind of ["note", "moon"]) {
      const of = [...all].filter(k => k.startsWith(kind + " ")), lost = of.filter(k => !seen.has(k));
      ok(of.length > 0 && !lost.length, `every ${kind} can be pressed at some point of the motion ${where} (${of.length}; not ${lost.slice(0, 4).join(", ")})`);
    }
    if (mobile) await tab.close();
  }
  // a vault of thousands of notes on a phone: no more draw calls than a small one, a bounded picture, and little work a
  // frame. What the phone's own graphics chip makes of it is not measured here
  {
    const tab = await openDev({ mobile: true });
    await tab.mount("cosmos"); await tab.drawn();
    const base = await tab.ev("window.__DATA"), copies = Math.ceil(3000 / base.nodes.length);
    const nodes = Array.from({ length: copies }, (_, c) => base.nodes.map(n => (c ? { ...n, id: `copy ${c}/${n.id}` } : n))).flat();
    const measure = `(() => { const a = ${A}, times = []; for (let i = 0; i < 30; i++) { const s = performance.now(); a.step(1); times.push(performance.now() - s); } const c = window.__views.cost(); return { drawn: a.layout().notes.length + a.layout().field.length, step: times.sort((x, y) => x - y)[15], calls: c.calls, triangles: c.triangles }; })()`;
    const small = await tab.ev(measure);
    await tab.mount("cosmos", undefined, { ...base, nodes }); await tab.drawn();
    const large = await tab.ev(measure);
    ok(large.drawn > 2000, `the large sky draws its notes (${large.drawn})`);
    ok(large.calls <= small.calls + 4, `a large sky takes no more draw calls on a phone (${small.calls}, then ${large.calls})`);
    ok(large.triangles < 600000, `and stays within its triangles (${large.triangles})`);
    ok(large.step < 8, `and a frame's work stays small (${large.step.toFixed(1)} ms in the middle of 30)`);
    await tab.close();
  }
  // a host's black hole may filter on something other than staleness, and a host's body may carry a name of its own
  {
    const base = await ev("window.__DATA"), held = base.nodes.filter(n => !n.moc && !n.ghost).slice(0, 3).map(n => n.id), map = base.nodes.find(n => n.moc).id;
    const words = () => ev(`document.querySelector(".vgv-frame").textContent + " | " + window.__views.today()?.text`);
    const wording = async bodies => { await page.mount("cosmos", { bodies }); await page.drawn(); return [await ev(`[...document.querySelectorAll(".vgv-labels > *")].map(n => n.textContent).join(" / ")`), await words()]; };
    const [names, said] = await wording([{ id: "s", type: "star", target: map, name: "My own star" }, { id: "h", type: "blackhole", target: "tasks", name: "Open tasks", matches: held }]);
    ok(names.includes("Open tasks") && names.includes("My own star") && !names.includes("Stale notes"), "a body is called what its host calls it: " + names);
    ok(said.includes("black hole = notes its filter finds") && said.includes("falling into the black hole") && !/stale notes? (is|are) falling|is stale and falling|black hole = stale/i.test(said), "and nothing calls its notes stale: " + said.slice(0, 600));
    const [plain, stale] = await wording([{ id: "h", type: "blackhole", target: "stale", matches: held }]);
    ok(plain.includes("Stale notes") && stale.includes("black hole = notes not edited in") && stale.includes("is stale and falling"), "a black hole of stale notes still says so: " + plain);
  }
  await page.mount("cosmos"); await page.drawn();
  const first = await ev(`${A}.layout().t`);
  const names = `[...document.querySelectorAll(".vgv-labels > *")].filter(n => n.offsetParent).map(n => n.textContent + " " + n.style.transform).join()`;
  await page.drawn();
  const was = await ev(names);
  await ev(`${A}.step(900)`); await page.drawn();
  ok(!!was && (await ev(names)) !== was, "the names travel with their bodies");
  await ev(`${A}.step(-900)`);
  await ev(`${A}.step(120)`);
  same("a step moves the sky on", await ev(`${A}.layout().t`), first + 120);
  same("an empty vault says what the Cosmos needs", [await page.mount("cosmos", undefined, { ...(await ev("window.__DATA")), nodes: [], links: [], wanted: [], clusters: [] }), await ev(`${A}.empty`)], [null, true]);
  same("no errors in the page", await page.errors(), []);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
