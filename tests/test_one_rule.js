#!/usr/bin/env node
// A rule means one thing on every screen, and the numbers behind the rankings are the ones the screen describes: what is
// stale (plugin and library), a topic's weather (map and weekly report), importance (plugin and library), the fit of a
// fold, what a stale note costs, contour lines, and which note a search puts first. Each against answers worked by hand.
//   node tests/test_one_rule.js        exit 0 = pass
const { checks, openPage, finish } = require("./kit"), env = require("./env"), build = require("../build"), path = require("path"), { pathToFileURL } = require("url");
const S = new Function(`${build.scienceSource()}; return VGScience;`)(), E = new Function(`${build.engineSource()}; return VGEngine;`)(), R = new Function(`${build.rulesSource(env.rules)}; return VGRules;`)();
const { fails, check } = checks(), near = (what, a, b, tol) => check(`${what}: ${a}, want ${b} +/- ${tol}`, Math.abs(a - b) <= tol, true);

(async () => {
  const lib = await import(pathToFileURL(path.join(env.ROOT, "views/src/notes.js")));

  // ---- fit: a pair asked to be 1 apart that stands 2 apart is off by 1, and Kruskal measures that against the shape's own 2
  near("stress is against the shape's distances", S.stress([[0], [2]], [[0, 1], [1, 0]]), 0.5, 1e-9);

  // ---- debt: a - b - c - d - e. On c rest b and d (1 each) and a and e (a half each) = 3; on a, 1 + 1/2 + 1/4 + 1/8
  {
    const g = S.graphOf(["a", "b", "c", "d", "e"], [["a", "b"], ["b", "c"], ["c", "d"], ["d", "e"]]);
    const rows = S.debtRanks(g, [{ age: 730, stale: true }, { age: 9999, stale: false }, { age: 365, stale: true }, { age: 10, stale: false }, { age: 10, stale: false }]);
    check("debt: only stale notes, the dearest first", rows.map(r => r.i), [0, 2]);
    near("debt: what rests on it times its years", rows[0].cost, 3.75, 1e-9); near("debt: and the middle note's", rows[1].cost, 3, 1e-9);
  }

  // ---- contours: the line at 10 on a cone (height = distance from the middle) is a circle of radius 10
  {
    const n = 61, E2 = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) E2[j * n + i] = Math.hypot(i - 30, j - 30);
    const seg = S.contourSegs(E2, n, n, 10, -30, -30, 1); let long = 0, off = 0;
    for (let i = 0; i < seg.length; i += 4) { long += Math.hypot(seg[i + 2] - seg[i], seg[i + 3] - seg[i + 1]); off = Math.max(off, Math.abs(Math.hypot(seg[i], seg[i + 1]) - 10)); }
    near("contour: its length is the circle's", long, 2 * Math.PI * 10, 0.5); check("contour: every point is on it", seg.length > 0 && off < 0.05, true);
  }

  // ---- weather: the weekly report says what the map draws
  {
    const D = env.data(), ser = [1, 1, 1, 1, 1, 9], c = D.clusters[0], w = S.topicWeather(ser, 6), d = { ...D, timeline: { ...D.timeline, clusters: { [c.id]: ser } } };
    const args = { levels: R.trophicLevels, isRecord: R.isRecord }, line = E.stateNote(d, { ...args, topicWeather: S.topicWeather }).split("\n").find(l => l.startsWith("- 🔴")) || "";
    check("report: the map's ratio and storm", line.includes(`${w.ratio.toFixed(1)}×`) && line.includes("burst this week"), true);
    const asked = E.stateNote(d, { ...args, topicWeather: () => ({ ratio: 7, recent: 5, base: 1, storm: false }) }).split("\n").find(l => l.startsWith("- 🔴")) || "";
    check("report: the shared rule decides", asked.includes("7.0×") && !asked.includes("burst"), true);
  }

  // ---- importance: worked by hand. The note with the most of everything is 1; half its log of links and nothing else is 0.2
  {
    const n = (id, o) => ({ id, name: id, inlinks: 0, mentions: 0, bc: 0, recent: 0, ...o }), all = [n("top", { inlinks: 8, mentions: 5, bc: 0.4, recent: 3 }), n("half", { inlinks: 2 }), n("none", {}), n("map", { moc: true, inlinks: 500 })], imp = lib.importanceOf(all);
    near("importance: the most of everything", imp(all[0]), 1, 1e-9); near("importance: half the links' log", imp(all[1]), 0.2, 1e-9); near("importance: nothing", imp(all[2]), 0, 1e-9);
  }

  // ---- search: a note named for the words beats one that says them in passing, and a misspelling still finds it
  {
    const note = (p, t) => ({ path: p, date: null, chunks: R.recallChunks(t) }), list = [
      note("Guides/Printer Setup.md", "# Printer setup\n\nHow to set the printer up on a new desk."), note("Notes/Lunch.md", "# Lunch\n\nWe talked about the printer setup over lunch, then about holidays and the weather."),
      note("Guides/Backups.md", "# Backups\n\nCopy the database every night."), note("Notes/Garden.md", "# Garden\n\nTomatoes and beans.")], first = q => (R.recallSearch(list, q, { n: 3, today: "2026-12-23" })[0] || {}).path;
    check("search: the note named for it", first("printer setup"), "Guides/Printer Setup.md"); check("search: by its text", first("database every night"), "Guides/Backups.md"); check("search: misspelt", first("pritner setup"), "Guides/Printer Setup.md");
  }

  // ---- stale and importance: the page and the library on the same notes
  const data = env.data(), own = data.nodes.filter(n => !n.person && !n.moc && !n.ghost), meeting = own[0]; meeting.age = 900; meeting.tags = ["type/meeting"]; meeting.name = "Old meeting"; own[1].age = 900; own[1].name = "Old guide"; own[1].tags = [];
  check("the planted note is a record by its tag", R.isRecord(meeting), true); check("the other is not", R.isRecord(own[1]), false);
  const tab = await openPage({ html: env.pageWith("", data) });
  try {
    await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000);
    await tab.ev(`window.vaultGraph._debug.openView("city")`); await tab.waitFor("window.vaultGraph._debug.library().handle ? 1 : 0", 30000);
    const page = await tab.ev(`(() => { const d = window.vaultGraph._debug; return d.rulesOf(); })()`);
    const shown = { ...data, nodes: page.map(p => ({ ...data.nodes.find(n => n.id === p.id), record: p.record })) }, stale = lib.staleOf(shown), imp = lib.importanceOf(shown.nodes);
    check("every note reached the page", page.length, data.nodes.length);
    check("stale: plugin and library agree on every note", page.filter((p, i) => p.stale !== stale(shown.nodes[i])).map(p => p.id), []);
    check("stale: the old meeting isn't, the old guide is", [meeting.id, own[1].id].map(id => stale(shown.nodes.find(n => n.id === id))), [false, true]);
    check("importance: plugin and library agree on every note", page.filter((p, i) => Math.abs(p.importance - imp(shown.nodes[i])) > 1e-9).map(p => p.id), []);
  } finally { await tab.close(); }
  finish(fails, "one rule: stale, weather, importance, fit, debt, contours and search order");
})().catch(e => { console.error("FAIL -", e); process.exit(1); });
