#!/usr/bin/env node
// Projects and Finished (layout overhaul, Phase D, 2026-12-12). Every number counts what the screen shows. Projects is one
// list by stage: an empty stage is not drawn, the project to unblock leads, and every row says its system, its next step
// or who it waits on, and its age, with one action; pressing a row shows every action and Escape comes back to it.
// Finished: "Copy standup" is the main button, the days are a compact strip (14, or a month), and a day's list is plain rows.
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
  // Finished's period is set in one place: no other screen sets its own (30-today.js had a stale "period = 31")
  const fs = require("fs"), path = require("path"), hqDir = path.join(env.ROOT, "src", "hq");
  const setters = fs.readdirSync(hqDir).filter(f => f.endsWith(".js") && /^\s*period\s*=(?!=)/m.test(fs.readFileSync(path.join(hqDir, f), "utf8")));
  check(setters.length === 1 && setters[0] === "50-past.js", `period is set only by Finished (50-past.js), not by: ${setters.join(", ")}`);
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
    const stages = () => ev(`[...document.querySelectorAll(".vg-hq-main .vg-hq-stage > .vg-hq-kick")].map(h => h.firstChild.textContent.trim()).join("|")`);
    const stageFilters = () => ev(`[...document.querySelectorAll(".vg-hq-main .vg-hq-filters")].slice(1).flatMap(f => [...f.querySelectorAll("button")].map(b => b.textContent)).join("|")`);
    check(await scope() === "Work 5|Personal 1|All 6", `Projects: the switch counts something other than projects: ${await scope()}`);
    check(/^5 open projects/.test(await sub()), `Projects: the line under the title says ${await sub()}`);
    check(await stages() === "Waiting on approval|In progress|Testing", `Projects: not one list by stage: "${await stages()}"`);
    check(await ev(`!document.querySelector(".vg-hq-columns") && !document.querySelector(".vg-hq-stage .vg-hq-badge")`), "Projects: the stages are still cards side by side");
    check(await ev(`[...document.querySelectorAll(".vg-hq-stage")].every(s => getComputedStyle(s).backgroundColor === "rgba(0, 0, 0, 0)" && getComputedStyle(s).borderTopWidth === "0px")`), "Projects: a stage sits on a surface; only the lead item does");
    check(await ev(`!!document.querySelector(".vg-hq-unblock + .vg-hq-stage")`), "Projects: the stages do not follow the lead item");
    const rows = await ev(`[...document.querySelectorAll(".vg-hq-stage .vg-hq-item")].map(r => ({ t: r.querySelector(".vg-hq-a").textContent, sub: r.querySelector(".vg-hq-b")?.textContent || "", age: r.querySelector("em")?.textContent || "", acts: [...r.querySelectorAll(":scope > .vg-hq-btn:not(.vg-hq-cancel)")].map(b => b.textContent) }))`);
    check(rows.length === 4, `Projects: ${rows.length} rows under the stages, not 4 (the lead is not listed twice)`);
    for (const r of rows) {
      check(/Kiosk/.test(r.sub) && /Next: |No next step|Waiting on/.test(r.sub), `Projects: "${r.t}" does not say its system and its next step or what it waits on: "${r.sub}"`);
      check(!!r.age, `Projects: "${r.t}" does not say its age`);
      check(r.acts.length === 1, `Projects: "${r.t}" has ${r.acts.length} actions on its row, not one`);
    }
    check(rows.filter(r => /Waiting on/.test(r.sub)).every(r => r.acts[0] === "Copy request"), "Projects: a waiting row does not ask for the yes");
    check((rows.find(r => r.t === "Sticker audit") || { acts: [] }).acts[0] === "Add next step", "Projects: a row without a next step does not offer to add one");
    check(await ev(`document.querySelectorAll('.vg-hq-stage[data-stage="approval"] .vg-hq-pill').length === 0`), "Projects: the waiting section says waiting again on every row");
    check(await ev(`!!document.querySelector('.vg-hq-stage [data-key="reviewall|Waiting on approval"]')`), "Projects: no Review all on what waits for approval");
    check(await ev(`!!document.querySelector('.vg-hq-stage .vg-hq-kick [data-key^="nextsteps"]') && !document.querySelector('.vg-hq-tools [data-key^="nextsteps"]')`), "Projects: writing next steps is not on the stage that lacks them");
    // pressing a row shows every action for it; Escape comes back to the same row
    await ev(`document.querySelector('.vg-hq-stage [data-key="project|Systems/Kiosk/Tasks/Sticker audit.md"]').click()`); await sleep(200);
    const acts = await ev(`[...document.querySelectorAll(".vg-hq-panel button")].map(b => b.textContent.trim()).join("|")`);
    check(["Add next step", "Put on hold", "Finished", "Open note"].every(a => acts.includes(a)), `Projects: the panel does not show every action: ${acts}`);
    await ev(`document.querySelector(".vg-hq-panel").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(200);
    check(await ev(`!document.querySelector(".vg-hq-panel.is-open") && document.activeElement?.dataset.key === "project|Systems/Kiosk/Tasks/Sticker audit.md"`), `Projects: Escape does not come back to the row (${await ev("document.activeElement?.dataset.key")})`);
    // the stage filter: one stage alone, and only stages that hold something
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|Testing"]').click()`); await sleep(200);
    check(await stages() === "Testing" && await ev(`!document.querySelector(".vg-hq-unblock")`), `Projects: the Testing filter shows "${await stages()}"`);
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|All stages"]').click()`); await sleep(200);
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|Personal"]').click()`); await sleep(250);
    check(!/Testing|Waiting on approval/.test(await stages() + "|" + await stageFilters()) && !/Nothing here/.test(await ev(`document.querySelector(".vg-hq-main").textContent`)), `Projects: an empty stage is drawn: "${await stages()}" / "${await stageFilters()}"`);
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|Work"]').click()`); await sleep(250);

    // ---- Finished
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(300);
    check(await scope() === "Work 4|Personal 2|All 6", `Finished: the switch counts something other than what is finished: ${await scope()}`);
    check(/^4 work items done in the last 14 days/.test(await sub()) && /2 routine not shown/.test(await sub()) && !/personal/.test(await sub()), `Finished: the line under the title says ${await sub()}`);
    check(await ev(`document.querySelector('[data-key="routine"]').textContent === "Show routine"`), "Finished: a second control for personal beside the switch");
    check(await ev(`(() => { const c = document.querySelector('.vg-hq-tools [data-key="copy"]'); return !!c && c.classList.contains("is-primary") && /^Copy standup: /.test(c.textContent) && c === c.parentElement.firstElementChild; })()`), "Finished: Copy standup is not the main button");
    check(await ev(`!document.querySelector(".vg-hq-cal") && document.querySelectorAll(".vg-hq-strip [data-key^='day|']").length === 14`), "Finished: the days are not a 14-day strip");
    check(await ev(`/Each day.*Weekday average over the last 4 weeks: [0-9]+/.test(document.querySelector(".vg-hq-strip").previousElementSibling?.textContent || "")`), "Finished: the strip does not say what its numbers are");
    check(await ev(`document.querySelector(".vg-hq-strip").nextElementSibling?.matches(".vg-hq-daylist")`), "Finished: the day's list does not follow the strip");
    check(await ev(`(() => { const l = document.querySelector(".vg-hq-daylist"); return getComputedStyle(l).backgroundColor === "rgba(0, 0, 0, 0)" && !l.querySelector("details:not([data-more])"); })()`), "Finished: the day's list is boxed or folded instead of plain rows");
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|Month"]').click()`); await sleep(200);
    check(await ev(`document.querySelectorAll(".vg-hq-strip [data-key^='day|']").length === 31`), "Finished: Month does not show a month of days");
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|14 days"]').click()`); await sleep(200);
    check(await ev(`!document.querySelector(".vg-hq-lastday")`), "Finished: the last day is listed twice");
    check(await ev(`!!document.querySelector(".vg-hq-pasttop > :first-child .vg-hq-daylist")`), "Finished: the day's list is not under the strip");
    check(await ev(`!!document.querySelector(".vg-hq-then > .vg-hq-kick") && !!document.querySelector('.vg-hq-then h2 [data-key^="then|"]')`), "Finished: the Earlier list lost its heading or its All n");
    check(await ev(`(() => { const a = [...document.querySelectorAll(".vg-hq-daylist .vg-hq-a")].find(x => x.textContent.startsWith("Updated the setup")); return !!a && a.clientHeight <= parseFloat(getComputedStyle(a).lineHeight) * 2 + 2; })()`), "Finished: a long line fills the list");
    // ---- the 2026-12-10 persona pass
    check(await ev(`[...document.querySelectorAll(".vg-hq-daylist .vg-hq-item")].every(r => !r.querySelector(".vg-hq-b"))`), "Finished: a sentence is split into a title and a cut-off tail");
    check(await ev(`/: \\d+ finished$/.test(document.querySelector(".vg-hq-strip .vg-hq-link").getAttribute("aria-label"))`), "Finished: a day's number is read with no word for it");
    check(await ev(`document.querySelector(".vg-hq-strip .is-shown")?.getAttribute("aria-current") === "date"`), "Finished: the listed day is not told apart to a screen reader");
    check(await ev(`/from a week ago/.test(document.querySelector('.vg-hq-then [data-key^="then|"]').getAttribute("aria-label") || "")`), "Finished: All n does not say from when");
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(200);
    check(await ev(`(() => { const keys = [...document.querySelectorAll(".vg-hq-main [data-key]")].map(x => x.dataset.key); return new Set(keys).size === keys.length; })()`), "Projects: two controls share one name, so the keyboard jumps between them");
    check(await ev(`!!document.querySelector('.vg-hq-main [data-key="nextsteps|In progress"]')`), "Projects: Write next steps is named after a project, so focus is lost once that one has a step");
    await ev(`document.querySelector('[data-key="reviewall|Waiting on approval"]').click()`); await sleep(250);
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-dialog")?.textContent || ""; return /project/.test(t) && !/this task/.test(t); })()`), "Review all calls a project a task");
    await ev(`document.querySelector(".vg-hq-dialog").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(150);
    await ev(`window.vaultHQ.setScreen("past"); document.querySelector('[data-key="routine"]').click()`); await sleep(250);
    check(await ev(`/Security advisory|library needs an update/.test(document.querySelector(".vg-hq-daylist").textContent)`), "Finished: Show routine shows none");
    // ---- a phone: the strip is seven across and fits, its days are thumb-sized, and nothing scrolls sideways
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {} }, layout: "front", mobile: true, now: new Date("${NOW}T11:00") }); window.vaultHQ.setScreen("past"); })()`); await sleep(400);
    check(await ev(`(() => { const s = document.querySelector(".vg-hq-strip"), b = [...s.querySelectorAll("[data-key^='day|']")]; return s.dataset.across === "7" && s.scrollWidth <= s.clientWidth + 1 && b.every(x => x.getBoundingClientRect().height >= 44); })()`), "Finished on a phone: the strip does not fit seven thumb-sized days a row");
    for (const screen of ["past", "work"]) {
      await ev(`window.vaultHQ.setScreen("${screen}")`); await sleep(250);
      check(await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth <= m.clientWidth + 1; })()`), `${screen} on a phone scrolls sideways`);
    }
    check(await ev(`[...document.querySelectorAll(".vg-hq-stage .vg-hq-item")].every(r => { const b = r.querySelector(":scope > .vg-hq-btn:not(.vg-hq-cancel)"), rr = r.getBoundingClientRect(); return !b || b.getBoundingClientRect().right <= rr.right + 1; })`), "Projects on a phone: a row's action is cut off");
    check(await ev(`[...document.querySelectorAll(".vg-hq-stage .vg-hq-item")].every(r => / ago|no date|today|yesterday/.test(r.querySelector(".vg-hq-b")?.textContent || ""))`), "Projects on a phone: a row does not say its age");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "Projects and Finished: their own counts, one list by stage with no empty stages, one action a row, a day strip, Copy standup first, plain rows", "pages");
})();
