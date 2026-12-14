#!/usr/bin/env node
// 2026-12-13 (Jackson's phone never changed theme): each device held its settings in memory and wrote the whole file
// on every save, so a phone saving an analysis result put its own old theme back over the PC's Glass, and a device never
// read the newer file Sync brought in. Now a save writes only what this device changed (VGShared.mergeSettings) and the
// plugin reloads the file when Sync changes it (onExternalSettingsChange).
//   node tests/test_settings_sync.js
const fs = require("fs"), path = require("path"), build = require("../build");
const { checks, finish } = require("./kit");
const { fails, ok: check } = checks();
const S = new Function(`${fs.readFileSync(path.join(build.ROOT, "src/core/shared.js"), "utf8")}; return VGShared;`)();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check(typeof S.mergeSettings === "function", "VGShared.mergeSettings is missing");
if (typeof S.mergeSettings === "function") {
  // the case from the phone: the PC chose Glass; the phone, which loaded before that, saves an analysis result
  const base = { hqPaper: "theme", hqPalette: "contrast", engineTopics: { a: 1 } };
  const disk = { ...base, hqPaper: "glass", hqPalette: "obsidian" };                 // what Sync brought from the PC
  const phone = { ...base, engineTopics: { a: 2 } };                                 // the phone changed only its analysis
  const out = S.mergeSettings(phone, base, disk);
  check(out.hqPaper === "glass" && out.hqPalette === "obsidian", `a save from the phone put its old theme back: ${out.hqPaper}/${out.hqPalette}`);
  check(same(out.engineTopics, { a: 2 }), "the phone's own change was lost");
  // this device's change wins over the file for the keys it changed
  check(S.mergeSettings({ ...base, hqPaper: "warm" }, base, disk).hqPaper === "warm", "a change made on this device was dropped");
  // a key this device removed stays removed; a key another device added is kept
  const removed = S.mergeSettings({ hqPaper: "theme", hqPalette: "contrast" }, base, { ...base, extra: 1 });
  check(!("engineTopics" in removed) && removed.extra === 1, "a removed key came back, or another device's new key was lost");
  // property: for random settings, every key ends as this device's value if it changed it, else the file's
  let bad = null;
  for (let seed = 1; seed <= 300 && !bad; seed++) {
    let x = seed; const rnd = n => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
    const keys = ["a", "b", "c", "d", "e"], b = {}, l = {}, d = {};
    for (const k of keys) { if (rnd(4)) b[k] = rnd(3); if (rnd(4)) l[k] = rnd(2) ? b[k] : rnd(3); if (rnd(4)) d[k] = rnd(2) ? b[k] : rnd(3); }
    const m = S.mergeSettings(l, b, d);
    for (const k of keys) {
      const mine = !same(l[k], b[k]), want = mine ? l[k] : d[k];
      if (!same(m[k], want)) { bad = { seed, k, local: l[k], base: b[k], disk: d[k], got: m[k] }; break; }
    }
  }
  check(!bad, `merge kept the wrong value: ${JSON.stringify(bad)}`);
}

// the plugin uses it: saveSettings reads the file first, and Obsidian's sync hook reloads settings and the look
const plugin = fs.readdirSync(path.join(build.ROOT, "src/plugin")).map(f => fs.readFileSync(path.join(build.ROOT, "src/plugin", f), "utf8")).join("\n");
check(/async saveSettings\(\)[^\n]*loadData\(\)[^\n]*mergeSettings/.test(plugin), "saveSettings doesn't read the file and merge before writing");
check(/onExternalSettingsChange\s*\(/.test(plugin), "the plugin doesn't reload settings when Sync changes the file");
finish(fails, "a device saves only what it changed and follows settings that Sync brings in", "settings sync");
