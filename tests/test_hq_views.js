#!/usr/bin/env node
// The views pass: names not file paths, one word per action, "Needs you" split by what to do, project cards that say
// the system and the next step, and the accent colour kept for things you press.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");

const D = env.rules.folders.daily;
const FILES = [
  { path: `${D}/2026/12-December/Journal/2026-12-08.md`, text: "## Today's Tasks\n- [ ] Call the printer company\n- [ ] Add the commands from /home/someone/Documents/Vault/Systems/Infrastructure & AWS/Guides/Setup Commands.md to the script" },
  { path: `${D}/2026/12-December/Journal/2026-11-30.md`, text: "## Today's Tasks\n- [ ] An old one" },
  { path: "Systems/Kiosk/Tasks/Printer Rollout.md", text: "# Printer Rollout\n\nAs a warehouse manager, I want printers.", fm: { type: "project", status: "in-progress", system: "Kiosk" } },
];

(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const text = () => ev(`document.querySelector(".vg-hq-main").textContent`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" });
      DATA.hq.inbox = [{ path: "Inbox/A capture.md", name: "A capture", title: "A capture", status: "" }];
      DATA.hq.reviews = [{ path: "Inbox/For Review/A draft.md", name: "A draft", title: "A draft", status: "waiting", task: "", created: "2026-12-07" }];
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {},
        fetchText: async () => "<rss><channel><item><title>A headline</title><link>https://example.com/a</link></item></channel></rss>" }, layout: "front", paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("today"); })()`);
    await sleep(500);
    for (let i = 0; i < 3; i++) await ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
    await sleep(150);
    const today = await text();
    check(/Setup Commands/.test(today) && !/\/home\//.test(today), "a task shows a file path instead of the note's name");
    check(/Drafts to accept \(1\)/.test(today) && /Notes to file \(1\)/.test(today), "Needs you does not say what to do with each");
    check(/Pick for today/.test(today) && !/Plan today/.test(today), "two kinds of planning share a word");
    check(/Add as task/.test(today) && !/Read later/.test(today), "Read later adds a task but does not say so");
    check(!/Set aside/.test(today), "Set aside and Someday are the same thing under two names");
    check(await ev(`(() => { const h = document.querySelector(".vg-hq-also .vg-hq-kick"), b = document.querySelector(".vg-hq-lead .vg-hq-btn.is-primary, .vg-hq-lead .vg-hq-acts button"); return !!h && !!b && getComputedStyle(h).color !== getComputedStyle(b).backgroundColor; })()`), "a heading wears the colour of the main button");
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(200);
    const card = await ev(`(document.querySelector(".vg-hq-columns .vg-hq-item") || {}).textContent || ""`);
    check(/Kiosk/.test(card), `a project card does not name its system: ${card}`);
    check(!/As a warehouse manager/.test(card), "a project card shows the note's opening sentence");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "the views: names not paths, one word per action, Needs you by action, cards that name their system", "views");
})();
