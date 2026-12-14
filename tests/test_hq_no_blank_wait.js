#!/usr/bin/env node
// 2026-12-13: after a restart HQ was a blank tab for 8+ seconds, because it waited for every device's ledger (loadShared)
// before drawing anything. It now draws once the notes are read, with the last marks it read, and updates when the
// ledgers arrive.
//   node tests/test_hq_no_blank_wait.js
const fs = require("fs"), path = require("path"), build = require("../build");
const { checks, finish } = require("./kit");
const { fails, ok: check } = checks();
const src = fs.readFileSync(path.join(build.ROOT, "src/plugin/10-views.js"), "utf8");
const hq = src.slice(src.indexOf("class VaultHQView"), src.indexOf("class", src.indexOf("class VaultHQView") + 10));
const render = hq.slice(hq.indexOf("async render()"));
const mount = render.indexOf("mountVaultHQ("), wait = render.search(/await this\.plugin\.loadShared\(\)/);
check(mount > 0, "HQ's render no longer mounts HQ");
check(wait < 0 || wait > mount, "HQ's render waits for the shared marks before it draws anything");
check(/lastShared/.test(render), "HQ doesn't use the last marks it read while new ones load");
check(/this\.handle\.update\(d, stateOf\(sh\)\)/.test(render), "HQ doesn't update when the shared marks arrive");
finish(fails, "HQ draws at once and fills in the shared marks when they arrive", "HQ no blank wait");
