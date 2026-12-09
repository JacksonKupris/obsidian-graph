#!/usr/bin/env node
// What HQ says it did is what it did, and a step that failed is not skipped past: a person afraid of losing data reads the message.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const FILES = [
  { path: `${D}/2026/12-December/Journal/2026-12-08.md`, text: "## Today's Tasks\n- [ ] First thing\n- [ ] Second thing\n- [ ] Third thing\n" },
  { path: `${D}/2026/11/Journal/2026-11-20.md`, text: "## Today's Tasks\n- [ ] An old one\n- [ ] Another old one" },
];
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const mount = (api, screen) => ev(`(() => { window.__log = []; window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: Object.assign({ openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {}, planLine: async () => {} }, ${api}), layout: "front", paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`).then(() => sleep(300));
  const press = label => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.trim().startsWith(${JSON.stringify(label)}) && x.offsetWidth); if (!b) return false; b.click(); return true; })()`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" }); 1`);
    // the message after Cancel says Cancelled, never Done
    await mount(`{ setTaskStatus: async () => true, setTasksStatus: async rows => rows.length }`, "today");
    check(await press("Cancel"), "no Cancel button on the first task");
    await sleep(300);
    const said = await ev(`(document.querySelector(".vg-hq-toast") || {}).textContent || ""`);
    check(/Cancelled/.test(said) && !/Done/.test(said), `Cancel says: ${said}`);
    // a step that failed stays put: the task is still the one in front of the person, and nothing says it was done
    await mount(`{ setTaskStatus: async () => { throw new Error("locked"); }, setTasksStatus: async () => { throw new Error("locked"); } }`, "today");
    check(await press("Review"), "no Review button for the old tasks");
    await sleep(250);
    const first = await ev(`(document.querySelector(".vg-hq-dialog h3") || {}).textContent || ""`);
    check(!!first, "the review dialog did not open");
    check(await ev(`(() => { const b = document.querySelector('.vg-hq-dialog [data-n="1"]'); if (!b) return false; b.click(); return true; })()`), "the review has no first action");
    await sleep(400);
    check(await ev(`(document.querySelector(".vg-hq-dialog h3") || {}).textContent || ""`) === first, "a failed action moved on to the next task");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "safety: messages match the action, a failed step stays", "safety");
})();
