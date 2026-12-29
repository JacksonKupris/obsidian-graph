#!/usr/bin/env node
// A phone and a desktop reading one synced vault must report the same ages. They didn't (2026-12-28: 468 against 474 to
// fix): a phone stamped a note that Sync delivered with the day it arrived, kept that later date for identical text, and
// recomputed task ages without the "first seen" days the desktop had recorded.
//   node tests/test_devices_agree.js        exit 0 = pass
const { checks, finish } = require("./kit"), env = require("./env"), stub = require("./plugin_stub");
const { fails, check } = checks();
const dayAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
(async () => {
  const { Plugin, TFile, liveMerge, CONTENT } = stub.load(env.rules);
  const app = stub.liveVault(env.dir(), TFile);

  // what the desktop writes carries each note's text fingerprint and the day that text was first seen
  const desk = Object.assign(Object.create(Plugin.prototype), { app, settings: { dataPath: "_scripts/out/vault-graph.json", script: "_scripts/vault_graph.py", rulesPath: "_scripts/vault_graph_rules.json" } });
  desk.saveSettings = async () => {}; desk.writeLiveDiag = () => {}; desk.saveContentSoon = () => {}; desk.engineCode = async () => ({ repos: [], roots: [] });
  await desk.writeGraphFile();
  const written = JSON.parse(await app.vault.adapter.read("_scripts/out/vault-graph.json"));
  const notes = written.nodes.filter(n => !n.ghost && !n.person && !n.moc && app.vault.getAbstractFileByPath(n.id) instanceof TFile);
  check("the file says which text each note's date belongs to", notes.length > 0 && notes.every(n => n.seen && n.seen.h && n.seen.since), true);

  if (notes.every(n => n.seen)) {
    const [synced, edited] = notes, later = dayAgo(1);
    for (const n of [synced, edited]) n.seen.since = dayAgo(90);
    CONTENT.log[synced.id] = { h: synced.seen.h, since: later };      // the same text, stamped when it arrived here
    CONTENT.log[edited.id] = { h: "00000000", since: later };         // text the desktop hasn't seen: this device's date stands
    liveMerge(app, written, Date.now());
    check("same text: the desktop's earlier day", [synced.edited, synced.age], [dayAgo(90), 90]);
    check("other text: this device's own day", [edited.edited, CONTENT.log[edited.id].since], [later, later]);

    // the same rule when a log is read back from disk
    CONTENT.log = CONTENT.log || {};
    CONTENT.log.a = { h: "x", since: dayAgo(1) }; CONTENT.log.b = { h: "x", since: dayAgo(9) };
    await Plugin.prototype.mergeContentFromDisk.call({ readJson: async () => ({ a: { h: "x", since: dayAgo(9) }, b: { h: "y", since: dayAgo(2) } }) });
    check("disk, same text: the earlier day", CONTENT.log.a.since, dayAgo(9));
    check("disk, newer text: the later day", CONTENT.log.b, { h: "y", since: dayAgo(2) });
  }

  // a phone works task ages out again itself, and is told the days the desktop already knows
  let told = null;
  const phone = Object.assign(Object.create(Plugin.prototype), { settings: {}, base: { nodes: [{ id: "Folder/Old.md", born: "2025-01-02", cluster: -1 }] },
    engineNotes: async (g, o) => { told = o.known; return {}; }, reloadSoon() {} });
  phone.engineNotesSoon();
  check("a phone's recompute gets the first-seen days", [told && told.get("Folder/Old.md"), told && told.get("Old.md") || told && told.get("Old")], ["2025-01-02", "2025-01-02"]);
  finish(fails, "a phone and a desktop date a note the same way");
})();
