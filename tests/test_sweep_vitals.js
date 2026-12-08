#!/usr/bin/env node
// Closing the loop. Nothing open goes out of sight: a subtask goes with its open parent, and one with no open parent is listed in its own
// right. A sweep moves a task and its subtasks to a project. Vitals say what the numbers mean, what to do, and whether it's moving.
//   node tests/test_sweep_vitals.js [--vault [dir]]        exit 0 = pass
const { sleep, checks, openPage, tools } = require("./kit");
const assert = require("assert"), env = require("./env"), stub = require("./plugin_stub"), { VGRules: R } = env.notes();
const H = env.rules.hq || {}, DAILY = env.rules.folders.daily;
const S = new Function(`${require("../build").scienceSource()}; return VGScience;`)();

// ---- subtasks
const OLD = `${DAILY}/2026/Journal/2026-03-24.md`;
const text = [
  "# Day", "## IT",
  "- [ ] Parent", "    - [ ] Child one", "        - [ ] Grandchild", "    - [x] Child done",   // 2-5: go with the parent
  "- [x] Finished parent ✅ 2026-08-17", "    - [ ] Left behind",                                               // 6-7: listed on its own
  "- Plain bullet", "    - [ ] Under a bullet", "        - [ ] Its child",                         // 8-10: listed, with its child
  "- [ ] Lone task",
].join("\n");
{
  // everything goes through hqGather and todayList, as HQ does
  if (H.journal) {
    const hq = R.hqGather([{ path: OLD, text, fm: {} }], { today: "2026-11-02" });
    const items = R.todayList({ nodes: [], links: [], hq }, { today: "2026-11-02" }).filter(i => i.kind === "carried"), by = w => items.find(i => i.title.includes(w));
    assert.deepStrictEqual(items.map(i => i.title).sort(), ["Left behind", "Lone task", "Parent", "Under a bullet"], "what's listed");
    assert.deepStrictEqual(by("Parent").subs.map(s => s.text.trim()), ["Child one", "Grandchild"], "open subtasks at any depth go with the top parent; a done one doesn't");
    assert.deepStrictEqual(by("Under a bullet").subs.map(s => s.line), [10], "a loose subtask keeps its own child");
    assert.strictEqual(by("Parent").section, "IT", "its heading");
    assert.strictEqual(by("Left behind").under, "Finished parent", "says what it sits under"); assert.strictEqual(by("Left behind").underDone, true, "left under a finished task");
    assert.ok(by("Left behind").why.includes("under Finished parent"), "Today's list says what it sits under too");
    assert.ok(!by("Under a bullet").underDone, "a plain bullet isn't a finished task");
    assert.strictEqual(by("Lone task").subs, undefined);
    assert.deepStrictEqual(R.taskRowsOf({ ...by("Parent") }).map(r => r.line), [2, 3, 4], "closing a task closes its open subtasks");
    // today's journal lists only what you wrote at the top; loose ones wait until tomorrow rather than clutter today
    const D = `${DAILY}/2026/Journal/2026-11-02.md`, today = R.todayList({ nodes: [], links: [], hq: R.hqGather([{ path: D, text, fm: {} }], { today: "2026-11-02" }) }, { today: "2026-11-02" }).filter(i => i.kind === "task");
    assert.ok(!today.some(i => /Left behind|Under a bullet/.test(i.title)), "a loose subtask in today's list");
  }
  // the history the science lenses use isn't changed by any of this: it still counts top-level tasks
  const j = R.journalOf(OLD, text); if (j) assert.ok(!j.tasks.some(x => x.loose), "the history picked up loose subtasks");
}
// ---- the next step in the evening, and two reports from one day
{ const task = [{ kind: "task", group: "today", key: "t", title: "T" }], next = o => R.hqNextStep({ list: task, day: "2026-11-02", ...o }).key;
  assert.strictEqual(next({ hour: 21, done: 5, standup: true }), "wrap", "the evening, work done, standup started");
  assert.strictEqual(next({ hour: 21, done: 5, standup: false }), "standup"); assert.strictEqual(next({ hour: 9, done: 5, standup: true }), "plan", "the morning still plans"); assert.strictEqual(next({ hour: 21, done: 0, standup: true }), "plan", "nothing done yet");
  assert.strictEqual(R.reportTitle("Backlog Reconciliation 2026-10-28 165418-420853 host"), "Backlog Reconciliation 2026-10-28"); }
// ---- what stays out of a standup: the rule, with this vault's pattern if it has one
{ const Q = new Function(`${require("../build").rulesSource({ ...env.rules, hq: { ...H, standup_skip: "\\b(vault|obsidian)\\b" } })}; return VGRules;`)();
  assert.strictEqual(Q.forStandup("Released Vault Graph 0.6.39"), false); assert.strictEqual(Q.forStandup("Fixed Obsidian Sync"), false); assert.strictEqual(Q.forStandup("Deployed Kiosk Prospects"), true);
  const none = new Function(`${require("../build").rulesSource({ ...env.rules, hq: { ...H, standup_skip: "" } })}; return VGRules;`)(); assert.strictEqual(none.forStandup("Vault work"), true, "no pattern, nothing left out"); }
// the evening's brief: no asking to pick a focus
{ const list = [{ kind: "plan", group: "today", key: "p", title: "P" }], data = { nodes: [], links: [], hq: { journals: [], standups: [], projects: [], reports: [], reviews: [] } };
  assert.ok(R.hqBrief(data, list, {}, "2026-11-02", [], 9).some(x => /pick one to focus on/.test(x)), "the morning asks"); assert.ok(!R.hqBrief(data, list, {}, "2026-11-02", [], 21).some(x => /pick one to focus on/.test(x)), "the evening doesn't"); }
// ---- two-way links: the numbers on a small case, and which lines can go
{ const ids = ["a", "b", "c", "d"], g = S.directedGraph(ids, [["a", "b"], ["b", "a"], ["b", "c"], ["c", "d"]]);
  assert.deepStrictEqual(S.twoWayPairs(g), [[0, 1]], "one two-way pair"); assert.ok(S.trophic(g.adj).incoherence > 0.1, "a loop is disorder"); assert.ok(S.incoherenceWithout(g, [[1, 0]]) < 0.01, `a straight chain once it's gone, got ${S.incoherenceWithout(g, [[1, 0]])}`);
  assert.strictEqual(S.vitals({ rows: [], today: "2026-11-02", notes: ids.map(id => ({ id, name: id, age: 0, stale: false })), pairs: [["a", "b"], ["b", "a"]] }).web.twoWay, 1); }
for (const [line, yes] of [["- [[Note]]", true], ["  * [[Note|text]] — why it matters", true], ["- [ ] [[Note]]", true], ["See [[Note]] for more.", false], ["- Read [[Note]] first", false], ["- [[A]] and [[B]]", false], ["4. [[Note]]", true], ["2) [[Note]] — why it matters", true], ["| [[Note]] | High |", false], ["**Back:** [[A]] | [[B]]", false]]) assert.strictEqual(R.bareLinkLine(line), yes, line);
assert.strictEqual(R.linkKindOf("- [[N]]", "See Also"), "see also"); assert.strictEqual(R.linkKindOf("- [[N]]", "Process"), "list"); assert.strictEqual(R.linkKindOf("Read [[N]] now", "See Also"), "sentence");
for (const [line, kind] of [["4. [[N]]", "list"], ["| [[N]] | High | Brian |", "table"], ["**Back:** [[A]] | [[N]]", "links line"], ["← [[N|Index]]", "links line"], ["> See Also: [[N]] | [[CVR]]", "links line"], ["Related: [[N]]", "links line"], ["> **Back to:** [[N]]", "links line"], ["[[N]]", "links line"],
  ["Scope and approval: [[N]]. Investigation: [[B]].", "sentence"], ["Parent: [[N]] is a dependency", "sentence"], ["See [[N]] for more", "sentence"], ["A very long label that is really a whole sentence here: [[N]]", "sentence"]]) assert.strictEqual(R.linkKindOf(line, "Body"), kind, line);
// ---- which side of a two-way pair: never a note's only link, then the softer side, then the side more notes link to
{ const s = (kind, inDeg, links) => ({ kind, inDeg, links });
  assert.strictEqual(R.twoWayDrop(s("see also", 0, 1), s("sentence", 0, 5)), "b", "the only link stays, however soft"); assert.strictEqual(R.twoWayDrop(s("sentence", 0, 5), s("list", 0, 1)), "a");
  assert.strictEqual(R.twoWayDrop(s("list", 3, 1), s("list", 1, 1)), null, "each is the other's only link: neither");
  assert.strictEqual(R.twoWayDrop(s("table", 0, 3), s("links line", 0, 3)), "b", "a table keeps its row"); assert.strictEqual(R.twoWayDrop(s("list", 0, 3), s("links line", 0, 3)), "a", "a list goes before a way up");
  assert.strictEqual(R.twoWayDrop(s("list", 5, 3), s("list", 2, 3)), "a", "alike: the busier note drops its link"); }
assert.ok(!R.createdFromLine(["A", "B"]).includes("[["), "a stub line links back"); assert.ok(R.createdFromLine(["A", "B"]).includes("A, B"));
// ---- a way up: the system's map, else the first matching tag, never the note itself
{ const Q = new Function(`${require("../build").rulesSource({ ...env.rules, hierarchy: { system_root: "02-Systems", tag_hubs: { "technology/sql": "SQL", "technology/x": "Missing" } } })}; return VGRules;`)(), has = n => ["SQL", "Kiosk"].includes(n);
  assert.deepStrictEqual(Q.wayUp({ id: "02-Systems/Kiosk/Guides/A.md", name: "A", tags: ["technology/sql"] }, has), { hub: "Kiosk", why: "in Kiosk" }, "what it's about before what it's written in");
  assert.deepStrictEqual(Q.wayUp({ id: "03-Resources/A.md", name: "A", tags: ["technology/sql"] }, has), { hub: "SQL", why: "technology/sql" }, "outside a system, the tag");
  assert.deepStrictEqual(Q.wayUp({ id: "02-Systems/Kiosk/Guides/A.md", name: "A", tags: [] }, has), { hub: "Kiosk", why: "in Kiosk" }, "its system's map");
  assert.strictEqual(Q.wayUp({ id: "02-Systems/Kiosk/Kiosk.md", name: "Kiosk", tags: [] }, has), null, "a map isn't its own parent"); assert.strictEqual(Q.wayUp({ id: "x/SQL.md", name: "SQL", tags: ["technology/sql"] }, has), null, "a hub isn't its own parent"); assert.strictEqual(Q.wayUp({ id: "x/B.md", name: "B", tags: ["technology/x"] }, has), null, "a hub that isn't there"); }
// ---- Today's adopt uses the same suggestion
{ const act = require("fs").readFileSync(require("path").join(__dirname, "..", "src", "core", "actions.js"), "utf8"); assert.ok(/it\.up && c\.api\.setParents/.test(act), "adopt doesn't use the parent suggestion"); }
// ---- vault decisions: one at a time when the rules say so, the rest a filter away, and Later brings up the next
if (H.journal) { const Q = new Function(`${require("../build").rulesSource({ ...env.rules, hq: { ...H, backlog_shown: 1 } })}; return VGRules;`)(), hq = { date: "2026-11-02", journals: [], standups: [], projects: [], reports: [], reviews: [], decisions: [], runs: {}, runlog: [], inbox: [], backlog: ["One", "Two", "Three"].map((t, i) => ({ path: "B.md", line: i, text: t })) };
  const list = Q.todayList({ nodes: [], links: [], hq }, { today: "2026-11-02" }), needs = list.filter(i => i.group === "needs"); assert.strictEqual(needs.length, 1, "one vault decision needs you"); assert.strictEqual(list.filter(i => i.kind === "backlog").length, 3, "the rest are still there");
  const later = Q.todayList({ nodes: [], links: [], hq }, { today: "2026-11-02", review: { hq: { [needs[0].key]: "later:2026-11-02" } } }).filter(i => i.group === "needs"); assert.strictEqual(later.length, 1, "Later brings the next one up"); assert.notStrictEqual(later[0].key, needs[0].key);
  assert.strictEqual(R.hqNextStep({ list: list.filter(i => i.group === "needs"), day: "2026-11-02", hour: 9 }).label, "Clear Needs you (1)", "the count matches"); }
// ---- what's new: by version number, and every line goes somewhere that exists
assert.strictEqual(R.versionAfter("0.6.100", "0.6.99"), true, "by number, not by text"); assert.strictEqual(R.versionAfter("0.6.42", "0.6.42"), false); assert.strictEqual(R.versionAfter("0.6.1", undefined), true);
assert.ok(R.newsSince("0.6.41").every(n => R.versionAfter(n.since, "0.6.41")) && R.newsSince("99.0.0").length === 0, "since a version");
{ const shell = ["00-core", "60-lenses"].map(f => require("fs").readFileSync(require("path").join(__dirname, "..", "src", "graph", "view", `${f}.js`), "utf8")).join(""), core = require("fs").readFileSync(require("path").join(__dirname, "..", "src", "hq", "00-core.js"), "utf8");
  for (const n of R.NEWS) { if (n.to.screen) assert.ok(core.includes(`"${n.to.screen}"`) || new RegExp(`\\b${n.to.screen}:`).test(core), `news goes to a screen that isn't there: ${n.to.screen}`); if (n.to.graph && n.to.graph.lens) assert.ok(new RegExp(`\\b${n.to.graph.lens}: \\{ menu: "\\w+", name:`).test(shell), `news goes to a view that isn't there: ${n.to.graph.lens}`); } }
// ---- moving: the text a project note gets
{ const out = R.addProjectTask("# Note\n\n## Tasks\n\n- [ ] Was here\n", "Moved (from [[2026-03-24]])", ["Child one", "Grandchild"]);
  assert.ok(out.includes("- [ ] Was here\n- [ ] Moved (from [[2026-03-24]])\n    - [ ] Child one\n    - [ ] Grandchild"), `moved text: ${out}`);
  const crlf = R.addProjectTask("# Note\r\n", "A", ["B"]); assert.ok(crlf.includes("- [ ] A\r\n    - [ ] B"), "line endings"); }

// ---- the numbers, against a small case worked by hand
{ const notes = [{ id: "base", name: "Base", age: 730, stale: true }, { id: "mid", name: "Mid", age: 10, stale: false }, { id: "top", name: "Top", age: 400, stale: true }];
  const rows = [{ born: "2026-10-01", t: 32, event: false }, { born: "2026-10-20", t: 13, event: false }, { born: "2026-10-10", done: "2026-10-15", t: 5, event: true }];
  const v = S.vitals({ rows, today: "2026-11-02", notes, pairs: [["top", "mid"], ["mid", "base"]] });
  assert.strictEqual(v.pile.open, 2); assert.strictEqual(v.pile.came, 3); assert.strictEqual(v.pile.left, 1); assert.strictEqual(v.pile.net, 2); assert.strictEqual(v.pile.old, 1, "older than 30 days");
  assert.strictEqual(v.pile.wip[v.pile.wip.length - 1], 2, "the trend ends where the count is");
  // base: mid on it directly (1), top through mid (a half), times 2 years = 3. top: nothing rests on it, so no debt.
  assert.strictEqual(v.debt.top.id, "base"); assert.strictEqual(v.debt.top.direct, 1); assert.strictEqual(v.debt.top.reach, 2); assert.ok(Math.abs(v.debt.total - 3) < 1e-9, `debt ${v.debt.total}`); assert.strictEqual(v.debt.count, 1);
  assert.ok(v.web.incoherence < 0.01, `a straight chain is a strict hierarchy, got ${v.web.incoherence}`);
  const none = S.vitals({ rows: [], today: "2026-11-02", notes, pairs: [] }); assert.strictEqual(none.debt.top, null); assert.strictEqual(none.web.incoherence, null);
  assert.deepStrictEqual(S.vitalsSample(v), { open: 2, debt: 3, incoherence: +v.web.incoherence.toFixed(2) });
  const h = { "2026-10-20": { open: 10 }, "2026-10-26": { open: 8 }, "2026-10-30": { open: 1 } };
  assert.strictEqual(S.vitalsDelta(h, "2026-11-02", "open", 5), -3, "against the latest sample a week or more old");
  assert.strictEqual(S.vitalsDelta({ "2026-10-30": { open: 1 } }, "2026-11-02", "open", 5), null, "no sample that old yet"); }

(async () => {
  // ---- the real plugin code: Move and Sweep through viewActions, on a stand-in vault
  if (H.journal) {
    const undoFile = { text: null };
    const { Plugin, TFile } = stub.load(env.rules), PROJ = "Project.md", files = new Map();
    const mk = (p, t) => files.set(p, { f: Object.assign(new TFile(), { path: p, basename: p.split("/").pop().replace(/\.md$/, ""), name: p.split("/").pop(), extension: "md" }), text: t });
    mk(OLD, text); mk(PROJ, "# Project\n\n## Tasks\n\n- [ ] Existing\n");
    const fileOf = p => (files.get(p) || {}).f || null;
    const app = { vault: { getAbstractFileByPath: fileOf, process: async (f, fn) => { const e = files.get(f.path); e.text = fn(e.text); return e.text; }, read: async f => files.get(f.path).text, cachedRead: async f => files.get(f.path).text, modify: async (f, t) => { files.get(f.path).text = t; }, adapter: { exists: async () => false, read: async p => (/undo-log/.test(p) && undoFile.text ? undoFile.text : "{}"), write: async (p, t) => { if (/undo-log/.test(p)) undoFile.text = t; }, mkdir: async () => {}, list: async () => ({ files: [], folders: [] }) }, getMarkdownFiles: () => [...files.keys()].map(fileOf), on() {} },
      metadataCache: { on: () => ({}), offref() {}, getFileCache: () => ({}), resolvedLinks: {}, unresolvedLinks: {} }, workspace: { getLeavesOfType: () => [] }, loadLocalStorage: () => "t", saveLocalStorage() {} };
    const p = Object.assign(Object.create(Plugin.prototype), { app, settings: { sharedPath: "shared.json" } }), a = p.viewActions({});
    assert.strictEqual(typeof a.moveTasks, "function", "the plugin doesn't offer Move"); assert.strictEqual(typeof a.vitals, "function", "the plugin doesn't offer vitals");
    const hq = R.hqGather([{ path: OLD, text, fm: {} }], { today: "2026-11-02" }), item = R.todayList({ nodes: [], links: [], hq }, { today: "2026-11-02" }).find(i => i.title === "Parent");
    const n = await a.moveTasks([item], PROJ), j = files.get(OLD).text.split("\n"), to = files.get(PROJ).text;
    assert.strictEqual(n, 3, "a task and two subtasks"); assert.ok(j[2].startsWith("- [-] Parent") && j[3].includes("[-] Child one") && j[4].includes("[-] Grandchild"), "cancelled where they were");
    assert.ok(j[5].includes("[x] Child done"), "a finished subtask stays as it was");
    assert.ok(to.includes("- [ ] Parent (from [[2026-03-24]])\n    - [ ] Child one\n    - [ ] Grandchild"), `moved: ${to}`);
    // Undo puts both notes back, as one action
    if (p.wrapWriteActions) { const before = files.get(OLD).text, toBefore = files.get(PROJ).text; p.publish = async () => {}; p.nextStepSoon = () => {}; p.wrapWriteActions(); const it2 = R.todayList({ nodes: [], links: [], hq: R.hqGather([{ path: OLD, text: before, fm: {} }], { today: "2026-11-02" }) }, { today: "2026-11-02" }).find(i => i.title === "Lone task");
      assert.ok(it2, "a task left to move"); await p.moveTasks([it2], PROJ); assert.notStrictEqual(files.get(OLD).text, before, "nothing moved"); const entry = p.undoLog[p.undoLog.length - 1]; assert.ok(entry, "Move left no undo entry"); await p.undo(entry.id);
      assert.strictEqual(files.get(OLD).text, before, "Undo left the journal changed"); assert.strictEqual(files.get(PROJ).text, toBefore, "Undo left the project changed"); }
    // dropping list lines, through the plugin: several from one note, a changed line stays, and Undo puts them all back
    { mk("Links.md", "# L\n- [[One]]\nA sentence with [[Two]].\n- [[Three]]\n- [[Four]]\n"); const was = files.get("Links.md").text;
      assert.strictEqual(typeof p.dropLinkLines, "function", "no dropLinkLines"); assert.strictEqual(typeof a.dropLinkLines, "undefined");   // the view's option, not a write anyone else calls
      const n2 = await p.dropLinkLines([{ path: "Links.md", line: 1, text: "- [[One]]" }, { path: "Links.md", line: 3, text: "- [[Three]]" }, { path: "Links.md", line: 4, text: "- [[Changed]]" }, { path: "Links.md", line: 2, text: "A sentence with [[Two]]." }]);
      assert.strictEqual(n2, 2, "two lines dropped; a changed line and a sentence stay"); assert.strictEqual(files.get("Links.md").text, "# L\nA sentence with [[Two]].\n- [[Four]]\n");
      if (p.undoLog) { const entry = p.undoLog[p.undoLog.length - 1]; await p.undo(entry.id); assert.strictEqual(files.get("Links.md").text, was, "Undo left the note changed"); } }
    // setting a parent through the plugin: added once, an existing parent kept, Undo takes it out
    { mk("Up.md", "---\ntags:\n  - x\n---\n# Up\n"); mk("Has.md", "---\nparent: Other\n---\n# Has\n"); const was = files.get("Up.md").text;
      app.fileManager = { processFrontMatter: async (f, fn) => { const e = files.get(f.path), fm = R.frontOf(e.text); fn(fm); const y = Object.entries(fm).map(([k, v]) => (Array.isArray(v) ? [`${k}:`, ...v.map(x => `  - ${x}`)].join("\n") : `${k}: ${v}`)).join("\n"); e.text = e.text.replace(/^---\n[\s\S]*?\n---/, `---\n${y}\n---`); } };
      const n3 = await p.setParents([{ path: "Up.md", hub: "SQL" }, { path: "Has.md", hub: "SQL" }]); assert.strictEqual(n3, 1, "only the note with no parent"); assert.ok(files.get("Up.md").text.includes("parent: [[SQL]]"), files.get("Up.md").text); assert.ok(files.get("Has.md").text.includes("parent: Other"), "an existing parent was replaced");
      if (p.undoLog) { const entry = p.undoLog[p.undoLog.length - 1]; await p.undo(entry.id); assert.strictEqual(files.get("Up.md").text, was, "Undo left the parent"); } }
    // Recent changes: a message's label, and the list survives a restart with Undo still working
    if (p.wrapWriteActions) { const was = files.get(OLD).text, still = R.todayList({ nodes: [], links: [], hq: R.hqGather([{ path: OLD, text: was, fm: {} }], { today: "2026-11-02" }) }, { today: "2026-11-02" }).find(i => i.title === "Left behind");
      assert.ok(still, "a task to change"); await p.moveTasks([still], PROJ); const id = p.lastUndo(); p.labelUndo(id, "Moved 1 task to Project"); const top = p.recentChanges()[0]; assert.strictEqual(top.label, "Moved 1 task to Project"); assert.ok(top.files.includes(OLD) && top.files.includes(PROJ), "the files it changed"); assert.ok(top.when > 0);
      await new Promise(r => setTimeout(r, 20)); assert.ok(undoFile.text && undoFile.text.includes("Moved 1 task"), "the list wasn't saved");
      const next = Object.assign(Object.create(Plugin.prototype), { app, settings: { sharedPath: "shared.json" } }); next.publish = async () => {}; next.nextStepSoon = () => {}; next.wrapWriteActions(); await new Promise(r => setTimeout(r, 20)); assert.strictEqual(next.recentChanges()[0].id, id, "a restart lost the list");
      await next.undo(id); assert.strictEqual(files.get(OLD).text, was, "Undo after a restart didn't put the note back"); assert.strictEqual(next.recentChanges().some(c => c.id === id), false, "an undone change stays listed"); }
    // changed since it was shown: left where it is, and not copied
    const gone = await a.moveTasks([{ ...item, text: "Not the line any more", subs: [] }], PROJ); assert.strictEqual(gone, 0); assert.ok(!files.get(PROJ).text.includes("Not the line"), "a changed line was copied");
  }
  console.log("ok - sweep and vitals: subtasks kept with their tasks or listed, Move through the plugin, the vitals numbers");
})().catch(e => { console.error(e); process.exit(1); });
