#!/usr/bin/env node
// The 2026-12-10 persona proposals, built 2026-12-12.
// Projects: one card leads with the thing to unblock (the most recently moved project that waits or has no next step),
// documents are not open projects, and a waiting row says who it waits on.
// Finished: a long day shows a handful and folds the rest, one line of work is grouped with its latest result first,
// "A year ago, All n" lists that date instead of a year of days, Copy standup defaults to since the last standup, and
// the arrow keys move through the day strip (a day, or a row of 14). The controls under the title sit on one row.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const NOW = "2026-12-08";
const back = n => { const d = new Date(`${NOW}T12:00`); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const done = (text, on, line) => ({ mark: "x", text: `${text} ✅ ${on}`, line });
const journal = (n, lines) => ({ path: `${D}/${back(n).slice(0, 4)}/x/Journal/${back(n)}.md`, tasks: lines.map((t, i) => done(t, back(n), i + 1)) });
const LONG_DAY = [
  "Mapped the tunnels in [[Cloudflare Scope]]", "Wrote the pilot test plan in [[Cloudflare Scope]]", "Fixed the label printer queue",
  "Ran the rollback drill in [[Cloudflare Scope]]", "Updated the scale reader", "Matched the carrier bill", "Answered the dispatch question", "Reviewed the console pull request", "Renewed the domain", "Cleaned the depot shelf", "Checked the backup report",
];
const JOURNALS = [journal(1, LONG_DAY), journal(7, ["Swapped a kiosk modem", "Sorted the SIM list"]), journal(364, ["Wrote the first kiosk guide", "Set up the console server"])];
const project = (title, status, group, extra) => ({ path: `Systems/Kiosk/Tasks/${title}.md`, name: title, title, status, group, kind: "project", summary: "", ...extra });
const PROJECTS = [
  project("Ask for the groups", "pending-approval", "waiting", { created: back(40), updated: back(40), approver: "Brian" }),
  project("Move the tunnel", "in-progress", "active", { updated: back(2) }),
  project("Check the console", "testing", "active", { updated: back(30), next: "Ship it" }),
  project("User Stories - Inventory", "testing", "active", { updated: back(1), document: true }),
];
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const key = async k => { for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[k] }); await sleep(120); };
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { window.__copied = ""; navigator.clipboard.writeText = async t => { window.__copied = t; };
      DATA.hq = Object.assign(VGRules.hqGather([], { today: "${NOW}" }), { journals: ${JSON.stringify(JOURNALS)}, projects: ${JSON.stringify(PROJECTS)}, standups: [{ path: "s.md", date: "${back(3)}", plan: [] }] });
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {}, hqMark: async () => {}, capture: async () => {} }, layout: "front", now: new Date("${NOW}T11:00") });
      window.vaultHQ.setScreen("work"); })()`);
    await sleep(300);
    const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent || ""`);

    // ---- Projects
    check(!/User Stories - Inventory|User Stories — Inventory/.test(await text(".vg-hq-main")), "Projects: a collection of user stories is listed as an open project");
    check(/^3 open projects/.test(await text(".vg-hq-title p")), `Projects: the count includes a document: ${await text(".vg-hq-title p")}`);
    const lead = await text(".vg-hq-unblock");
    check(/Move this next/.test(lead) && /Move the tunnel/.test(lead), `Projects: no lead card for the most recently moved blocked project: "${lead.slice(0, 120)}"`);
    check(await ev(`document.querySelector(".vg-hq-unblock .vg-hq-acts .vg-hq-btn")?.textContent === "Write next step"`), "Projects: the lead card's action is not the one that unblocks it");
    check(await ev(`document.querySelectorAll(".vg-hq-unblock").length === 1 && !!document.querySelector(".vg-hq-unblock ~ .vg-hq-stage")`), "Projects: the lead item is not above the stages");
    check(/Waiting on Brian/.test(await text('.vg-hq-stage[data-stage="approval"]')), "Projects: a waiting row does not say who it waits on");
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-title"), bars = []; for (let n = t.nextElementSibling; n && n.matches(".vg-hq-controls, .vg-hq-filters, .vg-hq-tools"); n = n.nextElementSibling) bars.push(n); return bars.length === 1 && bars[0].matches(".vg-hq-controls") && bars[0].querySelectorAll(".vg-hq-filters").length === 2; })()`), "Projects: the switch and the layout choice are not one row of controls");

    // ---- Finished
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(300);
    const list = ".vg-hq-daylist";
    check(await ev(`[...document.querySelector("${list}").children].filter(n => n.matches(".vg-hq-item, .vg-hq-dgroup, details:not([data-more])")).length <= 5`), "Finished: a long day lists every line");
    check(await ev(`!!document.querySelector("${list} details[data-more]") && /^4 more/.test(document.querySelector("${list} details[data-more] summary").textContent)`), `Finished: the rest of a long day is not behind "n more": ${await text(list + " details[data-more] summary")}`);
    // a line of work is its name over plain rows, not a fold
    const group = await ev(`(() => { const f = [...document.querySelectorAll("${list} > .vg-hq-dgroup")].find(d => /^Cloudflare Scope ?3$/.test(d.querySelector(".vg-hq-group").textContent)); return f ? [...f.querySelectorAll(".vg-hq-a")].map(a => a.textContent.split(" ")[0]).join(",") : ""; })()`);
    check(group === "Ran,Wrote,Mapped", `Finished: one line of work is not grouped latest first: "${group}"`);
    check(await ev(`![...document.querySelectorAll("${list} .vg-hq-dgroup .vg-hq-a")].some(a => /Cloudflare Scope$/.test(a.textContent))`), "Finished: a row in a group ends with the group's name again");
    check(await ev(`[...document.querySelectorAll(".vg-hq-strip [data-key^='day|']")].filter(b => b.tabIndex === 0).length === 1`), "Finished: Tab stops on every day of the strip");
    const copy = await text('[data-key="copy"]');
    check(/^Copy standup: since Dec 5 \(11\)$/.test(copy), `Finished: Copy standup is not since the last standup: "${copy}"`);
    await ev(`document.querySelector('[data-key="copy"]').click()`); await sleep(150);
    check(await ev(`(window.__copied.match(/^- /gm) || []).length === 11`), "Finished: Copy since the standup copies something else");
    // arrow keys walk the strip a day or a row at a time: a row is 14 days, so Up needs a month of days
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|Month"]').click()`); await sleep(250);
    await ev(`document.querySelector('.vg-hq-strip [data-key="day|${back(1)}"]').focus()`);
    await key("ArrowLeft");
    check(await ev(`document.activeElement?.dataset.key === "day|${back(2)}"`), `Finished: Left does not move to the day before (${await ev("document.activeElement?.dataset.key")})`);
    await key("ArrowUp");
    check(await ev(`document.activeElement?.dataset.key === "day|${back(16)}"`), `Finished: Up does not move a row (14 days) back (${await ev("document.activeElement?.dataset.key")})`);
    await ev(`document.querySelector('.vg-hq-main [data-key="filter|14 days"]').click()`); await sleep(250);
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-title"), bars = []; for (let n = t.nextElementSibling; n && n.matches(".vg-hq-controls, .vg-hq-filters, .vg-hq-tools"); n = n.nextElementSibling) bars.push(n); return bars.length === 1; })()`), "Finished: the controls under the title take more than one row");
    // nothing since the standup: Copy offers the latest day, never the whole month
    await ev(`(() => { DATA.hq.standups = [{ path: "s.md", date: "${back(1)}", plan: [] }]; window.vaultHQ.update(DATA); })()`); await sleep(250);
    check(/^Copy standup: Dec 7 \(11\)$/.test(await text('[data-key="copy"]')), `Finished: with nothing since the standup Copy says "${await text('[data-key="copy"]')}"`);
    // a year ago: that date, not 365 days of calendar
    await ev(`document.querySelector('.vg-hq-then [data-key="then|${back(364)}"]').click()`); await sleep(300);
    const cal = await ev(`document.querySelectorAll(".vg-hq-strip [data-key^='day|']").length`);
    check(cal <= 31, `Finished: All n from a year ago draws ${cal} days`);
    check(/Wrote the first kiosk guide/.test(await text(".vg-hq-main")) && !/Mapped the tunnels/.test(await text(".vg-hq-main")), "Finished: All n from a year ago does not list that day alone");
    check(await ev(`!!document.querySelector('[data-key="backtodays"]')`), "Finished: no way back from a day a year ago");
    await ev(`document.querySelector('[data-key="backtodays"]').click()`); await sleep(250);
    check(/Mapped the tunnels/.test(await text(".vg-hq-main")), "Finished: Back does not return to the recent days");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "Projects lead with what to unblock; Finished shows a handful, groups a line of work, and keeps a year-ago day to that day", "unblock");
})();
