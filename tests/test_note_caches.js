#!/usr/bin/env node
// The plugin's per-note caches (recall search, task history) and the status bar, on the real plugin code: a note that is gone
// leaves the cache, an unchanged one is not read again, and showing the status walks no files.
//   node tests/test_note_caches.js        exit 0 = pass
const assert = require("assert"), env = require("./env"), stub = require("./plugin_stub");
const { Plugin } = stub.load(env.rules, { Platform: { isDesktopApp: true } });
const file = (path, mtime = 1) => ({ path, basename: path.split("/").pop().replace(/\.md$/, ""), stat: { mtime } });
(async () => {
  let files = [], reads = 0, walks = 0;
  const p = Object.create(Plugin.prototype);
  Object.assign(p, { settings: {}, graphData: async () => null,
    app: { vault: { getMarkdownFiles: () => { walks++; return files; }, cachedRead: async () => { reads++; return "- [ ] a task about pumps"; } } } });
  const daily = env.rules.folders.daily;
  const a = file(`${daily}/2026/01-January/Journal/2026-01-05.md`), b = file(`${daily}/2026/01-January/Journal/2026-01-06.md`);
  for (const [run, cache] of [[() => p.taskHistory(), "journalCache"], [() => p.recall("pumps"), "recallCache"]]) {
    files = [a, b]; reads = 0;
    await run(); assert.strictEqual(reads, 2, cache + ": both notes read once");
    await run(); assert.strictEqual(reads, 2, cache + ": unchanged notes are not read again");
    b.stat.mtime++; await run(); assert.strictEqual(reads, 3, cache + ": a changed note is read again");
    files = [a]; await run();
    assert.deepStrictEqual([...p[cache].keys()], [a.path], cache + ": a deleted note leaves the cache");
  }
  assert.strictEqual((await p.taskHistory()).length, 1, "and is not in the result");
  walks = 0; let said = null; p.statusEl = { setText: t => said = t }; p.refreshing = true;
  await p.updateStatus();
  assert.deepStrictEqual([said, walks], ["Graph: updating…", 0], "the status bar says what is happening without going through every note");
  console.log("ok - per-note caches drop deleted notes and re-read only what changed; the status bar walks no files");
  process.exit(0);
})().catch(e => { console.log(`FAIL - ${e.message}`); process.exit(1); });
