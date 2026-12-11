#!/usr/bin/env node
// Work, Personal and All: one switch under every page title. Work is the default and keeps personal lines out; each side shows
// its own, All shows both, the tab count follows, the w key cycles, and the choice is handed to the host to keep.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const FILES = [{ path: `${D}/2026/12-December/Journal/2026-12-08.md`, text: "## Today's Tasks\n- [ ] Order the printer parts\n- [ ] Write the scope for the kiosk\n- [ ] Book the dentist (personal)\n" }];
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { window.__saved = []; DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" });
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true }, layout: "front", paper: "night", now: new Date("2026-12-08T11:00"), onWorld: w => window.__saved.push(w.scope) }); window.vaultHQ.setScreen("today"); })()`);
    await sleep(400);
    const bar = () => ev(`[...document.querySelector(".vg-hq-main .vg-hq-filters").querySelectorAll("button")].map(b => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")).join("|")`);
    const page = () => ev(`document.querySelector(".vg-hq-main").textContent`);
    const navCount = () => ev(`document.querySelector('[data-key="screen|today"] small').textContent`);
    check(await bar() === "Work 2*|Personal 1|All 3", `the switch says ${await bar()}`);
    check(!/dentist/.test(await page()) && /printer parts|scope/.test(await page()), "Work shows a personal line, or none of the work");
    check(await navCount() === "2", "the To do count does not follow Work");
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|Personal"]').click()`); await sleep(250);
    check(/dentist/.test(await page()) && !/printer parts/.test(await page()), "Personal does not show only the personal line");
    check(await navCount() === "1", "the To do count does not follow Personal");
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|All"]').click()`); await sleep(250);
    check(/dentist/.test(await page()) && /printer parts/.test(await page()), "All does not show both");
    check(await ev(`window.__saved[window.__saved.length - 1]`) === "all", "the choice was not handed to the host to keep");
    // the same bar sits under Projects and Finished, and w moves on to the next one
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(200);
    check(await bar() === "Work 0|Personal 0|All 0*", `Finished does not carry the switch, counting what is finished: ${await bar()}`);
    await ev(`document.querySelector(".vg-hq-main").dispatchEvent(new KeyboardEvent("keydown", { key: "w", bubbles: true }))`); await sleep(200);
    check(await bar() === "Work 0*|Personal 0|All 0", `w did not move All on to Work: ${await bar()}`);
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "Work, Personal and All: the default hides personal, each side shows its own, counts follow, w cycles, the choice is kept", "scope");
})();
