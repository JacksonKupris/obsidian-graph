// Which Cosmos body holds which note (src/sky.js): each note goes to the nearest body that offers it, a tie to the more
// specific body, and the order bodies were placed in never matters.
//   node tests/test_sky.js
import { checks } from "./kit.js";
import { holds, matcher } from "../src/sky.js";

const { same, done } = checks("sky");
const note = (id, extra) => ({ id, name: id, cluster: 0, folder: "", tags: [], ...extra });
const link = (source, target, kind = "link") => ({ source, target, kind });
const data = {
  nodes: [note("map", { moc: true }), note("a"), note("b"), note("c"), note("d"), note("e", { tags: ["project/kiosk/printer"], folder: "Systems/Kiosk", cluster: 1 }), note("other", { moc: true }),
    note("both"), note("x"), note("ghost", { ghost: true }), note("who", { person: true })],
  links: [link("map", "a", "moc"), link("a", "b"), link("b", "c"), link("c", "d"), link("map", "both", "moc"), link("other", "both", "moc"), link("other", "x", "moc"), link("map", "ghost"), link("map", "who")],
  clusters: [{ id: 1, name: "Hardware", label: "Hardware", size: 1 }],
};
const star = { id: "s", type: "star", target: "map" };
const seen = (bodies, id) => { const h = holds(data, bodies).get(id); return h ? [h.body, h.ring ?? null] : null; };

same("a star holds what it lists, ring by link distance", ["a", "b", "c", "d"].map(id => seen([star], id)), [["s", 1], ["s", 2], ["s", 3], null]);
same("the note a star sits on is not held", seen([star], "map"), null);
same("notes to write and people are not held", [seen([star], "ghost"), seen([star], "who")], [null, null]);
same("one link out with no link back runs backwards", [holds(data, [{ id: "s", type: "star", target: "a" }]).get("b").retro, holds(data, [{ id: "s", type: "star", target: "b" }]).get("a").retro], [false, true]);

const m = q => data.nodes.filter(matcher(data, q)).map(n => n.id);
same("searches: tag, folder, topic, map, words, nothing", [m("tag:project/kiosk"), m("folder:systems"), m("topic:hardware"), m("map:other"), m("bot"), m("")], [["e"], ["e"], ["e"], ["both", "x"], ["both"], []]);
const planet = { id: "p", type: "planet", target: "tag:project/kiosk" };
same("a planet holds what its search finds", seen([planet], "e"), ["p", null]);

const binary = { id: "bin", type: "binary", target: ["map", "other"] };
const got = holds(data, [binary]);
same("a note listed by both stars of a pair sits between them", [got.get("both").between, got.get("x").between, got.get("x").anchor, got.get("a").anchor], [true, false, 1, 0]);

const hole = { id: "h", type: "blackhole", target: "stale", matches: ["a", "other"] };
same("a black hole takes the notes the host says match, nearer than any star", [seen([star, hole], "a"), holds(data, [hole]).get("a").falling], [["h", null], true]);
same("but never a map", seen([hole], "other"), null);
same("a kept note stays out of it", holds(data, [star, hole], { kept: ["a"] }).get("a").body, "s");

const near = { id: "p2", type: "planet", target: "b" };   // offers b at distance 1; the star offers it at 2
same("the nearer offer wins", seen([star, near], "b"), ["p2", null]);
same("at equal distance the planet beats the star", seen([star, { id: "p3", type: "planet", target: "a" }], "a"), ["p3", null]);
const twins = [{ id: "t2", type: "planet", target: "x" }, { id: "t1", type: "planet", target: "x" }];
same("placement order never matters", [seen(twins, "x"), seen([...twins].reverse(), "x")], [["t1", null], ["t1", null]]);
same("a repulsor holds nothing", holds(data, [{ id: "r", type: "repulsor", target: "a" }]).size, 0);
done();
