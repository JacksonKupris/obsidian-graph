#!/usr/bin/env node
// The "Done this week" section on the front page: seven bars, each pressing opens that day on Finished with the same count.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const J = (date, lines) => ({ path: `${D}/2026/12-December/Journal/${date}.md`, text: "## Today's Tasks\n" + lines.join("\n") });
const FILES = [
  J("2026-12-08", ["- [ ] Open one", "- [x] Wrote the scope ✅ 2026-12-08", "- [x] Fixed the printer ✅ 2026-12-08"]),
  J("2026-12-07", ["- [x] Moved the backups ✅ 2026-12-07", "- [x] Updated the label ✅ 2026-12-07", "- [x] Checked the logs ✅ 2026-12-07"]),
  J("2026-12-03", ["- [x] Replaced a cable ✅ 2026-12-03"]),
];
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" });
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true }, layout: "front", paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("today"); })()`);
    await sleep(400);
    check(await ev(`document.querySelectorAll(".vg-hq-week .vg-hq-chart button").length === 7`), "the week section does not show seven days");
    check(await ev(`/Weekday average over the last 4 weeks: [0-9]+/.test((document.querySelector(".vg-hq-week .vg-hq-rest") || {}).textContent || "")`), "the week section does not give the weekday average");
    check(await ev(`(document.querySelector(".vg-hq-week .vg-hq-kick") || { textContent: "" }).textContent.includes("2 today")`), "the section does not count today's two");
    const counts = await ev(`[...document.querySelectorAll(".vg-hq-week .vg-hq-chart button")].map(b => +b.querySelector("small").textContent)`);
    check(JSON.stringify(counts) === JSON.stringify([0, 1, 0, 0, 0, 3, 2]), `the bars show ${JSON.stringify(counts)}, not the days' real counts`);
    // pressing the day of three opens that day on Finished, listing three
    await ev(`document.querySelector('.vg-hq-week [data-key="day|2026-12-07"]').click()`); await sleep(300);
    check(await ev(`window.vaultHQ.screen() === "past"`), "pressing a bar did not open Finished");
    check(await ev(`(document.querySelector(".vg-hq-daylist .vg-hq-h2 small") || { textContent: "" }).textContent.trim() === "3"`), "the day opened on Finished does not list the three the bar showed");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "Done this week: seven bars with real counts, the weekday average, and each bar opens its day", "week");
})();
