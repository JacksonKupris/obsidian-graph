#!/usr/bin/env node
// Projects and Finished follow what the front page does: every number counts what the screen shows, nothing is listed
// twice, each card has its marker and action, a chart says what it means, and a long line is cut short in a list.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const NOW = "2026-12-08";
const back = n => { const d = new Date(`${NOW}T12:00`); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const LONG = "Updated the setup package so it reads the machine name from its settings file, asks for anything missing, and runs every preflight check before changing the account";
const done = (text, on, line) => ({ mark: "x", text: `${text} ✅ ${on}`, line });
const JOURNALS = [1, 7].map(n => ({ path: `${D}/2026/12-December/Journal/${back(n)}.md`, tasks: [done(LONG, back(n), 1), done("Fixed the label printer", back(n), 2), done("Booked the dentist (personal)", back(n), 3), done("Security advisory: a library needs an update", back(n), 4)] }));
const project = (title, status, group, extra) => ({ path: `Systems/Kiosk/Tasks/${title}.md`, name: title, title, status, group, kind: "project", summary: "", ...extra });
const PROJECTS = [
  project("Ask for the groups", "pending-approval", "waiting", { created: back(40) }), project("Price the chain", "proposed", "waiting", { created: back(9) }),
  project("Move the tunnel", "in-progress", "active", { updated: back(2) }), project("Sticker audit", "in-progress", "active", {}),
  project("Check the console", "testing", "active", { updated: back(30) }), project("Plan the garden (personal)", "in-progress", "active", { updated: back(3) }),
];
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { DATA.hq = Object.assign(VGRules.hqGather([], { today: "${NOW}" }), { journals: ${JSON.stringify(JOURNALS)}, projects: ${JSON.stringify(PROJECTS)} });
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {}, hqMark: async () => {}, capture: async () => {} }, layout: "front", now: new Date("${NOW}T11:00") });
      window.vaultHQ.setScreen("work"); })()`);
    await sleep(300);
    const scope = () => ev(`[...document.querySelector(".vg-hq-main .vg-hq-filters").querySelectorAll("button")].map(b => b.textContent).join("|")`);
    const sub = () => ev(`document.querySelector(".vg-hq-title p").textContent`);

    // ---- Projects
    check(await scope() === "Work 5|Personal 1|All 6", `Projects: the switch counts something other than projects: ${await scope()}`);
    check(/^5 live projects/.test(await sub()), `Projects: the line under the title says ${await sub()}`);
    check(await ev(`document.querySelectorAll(".vg-hq-columns > .vg-hq-sheet > .vg-hq-kick > .vg-hq-badge").length === 3`), "Projects: a stage card has no marker");
    check(await ev(`!!document.querySelector('.vg-hq-columns [data-key="reviewall|Waiting on approval"]')`), "Projects: no Review all on what waits for approval");
    check(await ev(`document.querySelectorAll(".vg-hq-columns > .vg-hq-sheet:first-child .vg-hq-pill").length === 0`), "Projects: the waiting card says waiting again on every row");
    check(await ev(`!!document.querySelector('.vg-hq-columns .vg-hq-kick [data-key^="nextsteps"]') && !document.querySelector('.vg-hq-tools [data-key^="nextsteps"]')`), "Projects: writing next steps is not on the card that lacks them");
    check(await ev(`[...document.querySelectorAll(".vg-hq-columns .vg-hq-item")].every(r => r.querySelector("em")?.textContent)`), "Projects: a row does not say since when");

    // ---- Finished
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(300);
    check(await scope() === "Work 4|Personal 2|All 6", `Finished: the switch counts something other than what is finished: ${await scope()}`);
    check(/^4 work items done/.test(await sub()) && /2 routine not shown/.test(await sub()) && !/personal/.test(await sub()), `Finished: the line under the title says ${await sub()}`);
    check(await ev(`document.querySelector('[data-key="routine"]').textContent === "Show routine"`), "Finished: a second control for personal beside the switch");
    check(await ev(`/Each day.*usual weekday/.test(document.querySelector(".vg-hq-cal").previousElementSibling?.textContent || "")`), "Finished: the calendar does not say what its numbers are");
    check(await ev(`!document.querySelector(".vg-hq-lastday")`), "Finished: the last day is listed twice");
    check(await ev(`!!document.querySelector(".vg-hq-pasttop > :first-child .vg-hq-daylist")`), "Finished: the day's list is not under the calendar");
    check(await ev(`!!document.querySelector(".vg-hq-then > .vg-hq-kick > .vg-hq-badge") && !!document.querySelector('.vg-hq-then h2 [data-key^="then|"]')`), "Finished: the Earlier card does not look like the others");
    check(await ev(`(() => { const a = [...document.querySelectorAll(".vg-hq-daylist .vg-hq-a")].find(x => x.textContent.startsWith("Updated the setup")); return !!a && a.clientHeight <= parseFloat(getComputedStyle(a).lineHeight) * 2 + 2; })()`), "Finished: a long line fills the list");
    // ---- the 2026-12-10 persona pass
    check(await ev(`[...document.querySelectorAll(".vg-hq-daylist .vg-hq-item")].every(r => !r.querySelector(".vg-hq-b"))`), "Finished: a sentence is split into a title and a cut-off tail");
    check(await ev(`/: \\d+ finished$/.test(document.querySelector(".vg-hq-cal .vg-hq-link").getAttribute("aria-label"))`), "Finished: a day's number is read with no word for it");
    check(await ev(`document.querySelector(".vg-hq-cal .is-shown")?.getAttribute("aria-current") === "date"`), "Finished: the listed day is not told apart to a screen reader");
    check(await ev(`/from a week ago/.test(document.querySelector('.vg-hq-then [data-key^="then|"]').getAttribute("aria-label") || "")`), "Finished: All n does not say from when");
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(200);
    check(await ev(`(() => { const keys = [...document.querySelectorAll(".vg-hq-main [data-key]")].map(x => x.dataset.key); return new Set(keys).size === keys.length; })()`), "Projects: two controls share one name, so the keyboard jumps between them");
    check(await ev(`!!document.querySelector('.vg-hq-main [data-key="nextsteps|In progress"]')`), "Projects: Write next steps is named after a project, so focus is lost once that one has a step");
    await ev(`document.querySelector('[data-key="reviewall|Waiting on approval"]').click()`); await sleep(250);
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-dialog")?.textContent || ""; return /project/.test(t) && !/this task/.test(t); })()`), "Review all calls a project a task");
    await ev(`document.querySelector(".vg-hq-dialog").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(150);
    await ev(`window.vaultHQ.setScreen("past"); document.querySelector('[data-key="routine"]').click()`); await sleep(250);
    check(await ev(`/Security advisory|library needs an update/.test(document.querySelector(".vg-hq-daylist").textContent)`), "Finished: Show routine shows none");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "Projects and Finished: their own counts, nothing twice, marked cards, an explained calendar, short rows", "pages");
})();
