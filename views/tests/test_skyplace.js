// Where the Cosmos puts things (src/sky.js): the first sky of a vault, each body's starting place on its tilted orbit and
// each held note's starting orbit around its captor. The same vault gives the same sky on every computer.
//   node tests/test_skyplace.js
import { checks } from "./kit.js";
import { firstSky, arrange, noteStart, holds, RING0, RING_RATIO, BIN_SEP, BODY_R } from "../src/sky.js";

const { ok, same, done } = checks("skyplace");
const note = (id, extra) => ({ id, name: id, cluster: 0, folder: "", tags: [], age: 1, recent: 0, ...extra });
const link = (source, target, kind = "link") => ({ source, target, kind });
const len = v => Math.hypot(...v), near = (a, b, t = 1e-6) => Math.abs(a - b) < t, dist = (a, b) => len(a.map((v, i) => v - b[i]));
const maps = ["m1", "m2", "m3", "m4", "m5", "m6", "m7"];
const nodes = [...maps.map(id => note(id, { moc: true })), note("old", { age: 900 }), note("2026-01-05", { age: 900 })];
const links = [];
maps.forEach((m, i) => { for (let j = 0; j < 8 - i; j++) { nodes.push(note(`${m}n${j}`)); links.push(link(m, `${m}n${j}`, "moc")); } });
const data = { nodes, links, clusters: [], quality: { stale_days: 180 } };

const sky = firstSky(data);
same("the first sky: a star on each of the six biggest maps", sky.filter(b => b.type === "star").map(b => b.target), maps.slice(0, 6));
same("and a black hole for the stale notes", sky.filter(b => b.type === "blackhole").map(b => [b.target, b.matches]), [["stale", ["old"]]]);
same("the order the data arrives in changes nothing", firstSky({ ...data, nodes: [...nodes].reverse(), links: [...links].reverse() }), sky);
same("an empty vault has an empty sky", firstSky({ nodes: [], links: [], clusters: [] }), []);

const at = arrange(data, sky), stars = sky.filter(b => b.type === "star").map(b => at.get(b.id));
same("every body gets a place", [...at.keys()].sort(), sky.map(b => b.id).sort());
same("placement order changes nothing", [...arrange(data, [...sky].reverse())].sort(), [...at].sort());
const radii = stars.map(s => len(s.at));
ok(radii.slice(0, 3).every(r => near(r, RING0 * 0.96)), "three stars share the inner ring: " + radii.map(r => r.toFixed(0)));
ok(radii.slice(3).every(r => near(r, RING0 * RING_RATIO * 0.96)), "the next three the second ring");
ok(near(dist(stars[0].at, stars[1].at), dist(stars[1].at, stars[2].at)) && near(dist(stars[0].at, stars[1].at), dist(stars[2].at, stars[0].at)), "a third of a turn apart on their tilted ring");
ok(stars.some(s => Math.abs(s.at[1]) > 20), "the sky is not flat: " + stars.map(s => s.at[1].toFixed(0)));
const places = [...at.values()];
ok(places.every((a, i) => places.slice(i + 1).every(b => dist(a.at, b.at) > 100)), "no two bodies start on top of each other");

const planet = { id: "p", type: "planet", target: "map:m2" };
const withPlanet = arrange(data, [...sky, planet]).get("p");
same("a planet goes round the star that shares most of its notes", withPlanet.parent, "star:m2");
ok(near(len(withPlanet.p), 205 * 0.92), "just outside it: " + len(withPlanet.p));
ok(near(dist(withPlanet.at, at.get("star:m2").at), len(withPlanet.p)), "and is drawn from where that star is");
same("a planet with no such star goes round the core", arrange(data, [...sky, { id: "q", type: "planet", target: "nothing at all" }]).get("q").parent, null);

const start = (id, body, extra, hold) => { const n = { ...nodes.find(x => x.id === id), ...extra }; return noteStart(data, n, hold || holds(data, [body]).get(id), body); };
const star = { id: "star:m1", type: "star", target: "m1" };
const calm = start("m1n0", star), comet = start("m1n0", star, { recent: 3 }), stale = start("m1n0", star, { age: 900 });
ok(near(len(calm.p), 85), "a ring 1 note starts 85 from its star: " + len(calm.p));
ok(len(comet.p) < 85 * 0.6, "a note named in a recent daily note plunges in on a long ellipse: " + len(comet.p).toFixed(0));
ok(near(len(start("m1n0", star, { age: 0 }).p), 85), "an edit today alone does not: the words on screen say named, not edited");
ok(len(stale.p) > len(comet.p) && len(stale.p) < 85 * 0.65, "so does one long untouched, less so: " + len(stale.p).toFixed(0));
ok(near(len(comet.p), 1.8 * BODY_R.star), "but never into its star: " + len(comet.p).toFixed(0));
ok(near(len(start("m1n0", star, { recent: 3 }, { body: star.id, ring: 3 }).p), 195 * 0.4), "and a far ring's orbit is as long as ever");
ok(calm.gm === 30 && near(calm.p.reduce((s, v, i) => s + v * calm.v[i], 0), 0), "it moves round its star");
const turn = s => s.p[2] * s.v[0] - s.p[0] * s.v[2];
ok(turn(start("m1n0", star, {}, { body: star.id, ring: 1, retro: true })) * turn(calm) < 0, "a backwards note goes the other way");
const ring = Array.from({ length: 8 }, (_, j) => start("m1n" + j, star));
const normal = s => { const c = [s.p[1] * s.v[2] - s.p[2] * s.v[1], s.p[2] * s.v[0] - s.p[0] * s.v[2], s.p[0] * s.v[1] - s.p[1] * s.v[0]]; return c.map(v => v / len(c)); };
ok(ring.every(s => normal(s).reduce((t, v, i) => t + v * normal(ring[0])[i], 0) > 0.9), "one star's notes lie close to one plane");
ok(new Set(ring.map(s => s.p.map(v => v.toFixed(1)).join())).size === 8, "at different places on it");
const pair = { id: "bin", type: "binary", target: ["m1", "m2"] };
const between = start("m1n0", pair, {}, { body: "bin", between: true });
ok(len(between.p) > BIN_SEP * 2.5 && between.gm === 48, "a note between a pair circles both, far out: " + len(between.p));
const hole = { id: "hole", type: "blackhole", target: "stale" };
const falling = start("old", hole, {}, { body: "hole", falling: true });
const fallen = Array.from({ length: 8 }, (_, j) => len(start("m1n" + j, hole, {}, { body: "hole", falling: true }).p));
ok(fallen.every(r => r >= 1.8 * BODY_R.blackhole && r <= 72) && falling.gm === 90, "a falling note starts close to the black hole, outside it: " + fallen.map(r => r.toFixed(0)));
// every kind of captor, at every age: the closest point of the orbit stays clear of the body
const closest = s => { const r = len(s.p), a = 1 / (2 / r - s.v.reduce((t, v) => t + v * v, 0) / s.gm), h = len([s.p[1] * s.v[2] - s.p[2] * s.v[1], s.p[2] * s.v[0] - s.p[0] * s.v[2], s.p[0] * s.v[1] - s.p[1] * s.v[0]]); return a * (1 - Math.sqrt(Math.max(0, 1 - (h * h) / (s.gm * a)))); };
const captors = [[star, { ring: 1 }], [star, { ring: 3 }], [planet, {}], [pair, { anchor: 0, between: false }], [hole, { falling: true }]];
const inside = captors.flatMap(([body, hold]) => [{}, { recent: 3 }, { age: 100 }, { age: 5000 }].flatMap(extra => Array.from({ length: 8 }, (_, j) => [body.type, closest(start("m1n" + j, body, extra, { body: body.id, ...hold }))])))
  .filter(([type, r]) => r < 1.8 * BODY_R[type === "binary" ? "binary" : type] - 1e-6);
same("no held note ever passes into the body that holds it", inside, []);
done();
