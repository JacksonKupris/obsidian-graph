#!/usr/bin/env node
// A journal or standup is written once, for its day (2026-12-28): the panel offered to archive it and to link it to a topic
// note. A dated note gets no upkeep offers in the shared actions or the panel; its open tasks and real faults still show.
//   node tests/test_dated_notes.js        exit 0 = pass
const { checks, finish } = require("./kit"), env = require("./env"), stub = require("./plugin_stub");
const { fails, ok: check } = checks();
const { fakeEl, drawPanel } = require("./drawer_stub");
(async () => {
  const { VaultGraphSuggestView, VGActions } = stub.load(env.rules);
  const gaps = { tasks: 2, age: 400, refs: false, isolated: true, inlinks: 0, outlinks: 0, words: 3, cluster: 1, tags: [] };
  const journal = { ...gaps, id: "Daily/2026/12-December/Journal/2026-12-01.md", name: "2026-12-01" };
  const standup = { ...gaps, id: "Daily/2026/12-December/Standups/Daily Standup 2026-12-01.md", name: "Daily Standup 2026-12-01" };
  const plain = { ...gaps, id: "Systems/Kiosk/Printer.md", name: "Printer" }, other = { id: "Systems/Kiosk/Paper.md", name: "Paper", age: 1, cluster: 1 };
  // a dated name alone is not enough: a decision or a plan is kept up like any note
  const decision = { ...gaps, id: "Systems/Work/Decisions/Card Reader 2026-10-24.md", name: "Card Reader 2026-10-24" };
  const links = [journal, standup, plain].map(n => ({ source: n.id, target: other.id, kind: "similar", why: "shared words" }));
  const data = { nodes: [journal, standup, plain, other], links, clusters: [{ id: 1, name: "Kiosk" }], mocs: [], quality: { stale_days: 90, stub_words: 20 } };
  const ctx = { api: { moveNote() {}, linkNotes() {}, addReference() {}, stampReviewed() {}, setNoteTasks() {}, writeNote() {}, lastUndo() {} }, pick: async () => null, data };
  const keys = n => VGActions.forNote(n, ctx).map(a => a.key), faults = n => VGActions.problems(n, ctx).map(p => p.key);
  check(["archive", "reference"].every(k => keys(plain).includes(k)) && faults(plain).includes("orphan"), "an ordinary note keeps its upkeep: " + keys(plain) + " / " + faults(plain));
  check(keys(decision).includes("archive") && faults(decision).includes("orphan"), "a dated decision keeps its upkeep: " + keys(decision) + " / " + faults(decision));
  for (const n of [journal, standup]) {
    check(!keys(n).some(k => ["archive", "reference", "current", "map"].includes(k)), `${n.name}: no upkeep actions, got ${keys(n)}`);
    check(["link", "complete"].every(k => keys(n).includes(k)), `${n.name}: linking by hand and its tasks stay, got ${keys(n)}`);
    check(faults({ ...n, broken: 1 }).join() === "broken", `${n.name}: only real faults, got ${faults({ ...n, broken: 1 })}`);
  }
  const panel = n => drawPanel(VaultGraphSuggestView, { data, note: n, ctx });
  const offers = /Link Paper|No references|Not edited in|Not linked to any topic|Archive/;
  const was = await panel(plain);
  check(/Link Paper/.test(was) && /No references/.test(was), "the panel under test draws an ordinary note's offers: " + was.slice(0, 300));
  for (const n of [journal, standup]) {
    const said = await panel(n);
    check(/2 open tasks/.test(said), `${n.name}: the panel shows its open tasks: ${said.slice(0, 300)}`);
    check(!offers.test(said), `${n.name}: the panel offers upkeep: ${said.slice(0, 300)}`);
  }
  finish(fails, "a journal or standup gets no upkeep offers, only its tasks and faults", "dated notes");
})().catch(e => { console.log(e.stack); process.exit(1); });
