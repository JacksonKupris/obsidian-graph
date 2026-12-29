#!/usr/bin/env node
// The suggestions panel is put in the side drawer once on each device. "Already shown" used to be a setting, which syncs,
// so the desktop set it and the phone never got the tab. On a phone the tab is added without sliding the drawer open.
//   node tests/test_phone_panel_tab.js      exit 0 = pass
const { checks, finish } = require("./kit");
const { fails, that } = checks(), check = (ok, what) => that(what, ok);
const env = require("./env"), stubs = require("./plugin_stub");

// one device: its own local storage and drawer; settings are what Sync carries between devices
async function start(mobile, settings, store = {}, leaves = []) {
  const { Plugin } = stubs.load(env.rules, { Platform: { isMobile: mobile, isDesktopApp: !mobile } });
  const seen = { added: [], revealed: 0 };
  const p = Object.create(Plugin.prototype);
  p.settings = settings; p.saveSettings = () => {};
  p.app = {
    loadLocalStorage: k => store[k] ?? null, saveLocalStorage: (k, v) => { store[k] = v; },
    workspace: {
      getLeavesOfType: () => leaves,
      getRightLeaf: () => ({ setViewState: async s => { seen.added.push(s); leaves.push({}); } }),
      revealLeaf: () => { seen.revealed++; },
    },
  };
  await p.firstShowSuggestions();
  return { ...seen, store, leaves };
}

(async () => {
  const synced = { suggestShown: true };   // the desktop has already had it
  const phone = await start(true, synced);
  check(phone.added.length === 1, "a phone gets the tab although the desktop already had it");
  check(phone.revealed === 0 && phone.added[0] && phone.added[0].active === false, "and the drawer is not slid open");
  const again = await start(true, synced, phone.store);   // the person closed the tab
  check(again.added.length === 0, "a closed tab stays closed on that phone");
  const there = await start(true, {}, {}, [{}]);
  check(there.added.length === 0, "a drawer that already has it gets no second one");

  const desk = await start(false, {});
  check(desk.added.length === 1 && desk.revealed === 1, "a new desktop opens it as before");
  const old = await start(false, { suggestShown: true });
  check(old.added.length === 0 && old.revealed === 0, "a desktop that already had it is left alone");

  const main = require("../build").buildPlugin(env.rules)["main.js"];
  check(/onLayoutReady\(\(\) => this\.firstShowSuggestions\(\)\)/.test(main), "the plugin's start runs it");
  finish(fails, "each device gets the suggestions tab once", "phone panel tab");
})().catch(e => { console.log(e.stack); process.exit(1); });
