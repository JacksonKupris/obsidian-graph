#!/usr/bin/env node
// 2026-12-14: judging and marking old work from HQ. A project's panel says what is done and what is left; a task can be
// marked done for an earlier day without reaching today's standup; "done today" is one number everywhere.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const API = `{ openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true,
  setTasksStatus: async (rows, status, day) => { window.__log.push([status, day, rows.length]); return rows.length; }, logWork: async () => { window.__log.push(["standup"]); return true; },
  setProjectStatus: async () => {}, setProjectNext: async () => {}, fetchText: async () => "" }`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { window.__log = []; window.vaultHQ.destroy();
      DATA.hq.journals.push({ date: "2026-12-08", path: "test/today.md", tasks: [{ line: 1, text: "Fixed the printer ✅ 2026-12-08", mark: "x", section: "Tasks" }, { line: 2, text: "dependabot bumped a package ✅ 2026-12-08", mark: "x", section: "Tasks" }] });
      DATA.hq.journals.push({ date: "2026-10-01", path: "test/old.md", tasks: [{ line: 3, text: "Order the spare print heads", mark: " ", section: "Tasks" }] });
      DATA.hq.projects.push({ path: "Systems/P.md", name: "P", title: "Badge reader rollout", status: "in-progress", group: "active", tags: [], systems: [], tasks: [{ line: 1, text: "Mount the second reader", title: "Mount the second reader" }], ticked: 3, updated: "2026-12-01", parents: [], related: [], summary: "", next: "" });
      window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: ${API}, paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("today"); })()`);
    await sleep(300);
    const head = await ev(`(document.querySelector(".vg-hq-title").textContent.match(/([0-9]+) done today/) || [])[1] || "0"`);
    const chart = await ev(`(document.querySelector(".vg-hq-week")?.textContent.match(/([0-9]+) today/) || [])[1] || "0"`);
    check(head !== "0" && head === chart, `the header says ${head} done today and the week chart ${chart}: ${await ev(`document.querySelector(".vg-hq-title")?.textContent + " | " + [...document.querySelectorAll(".vg-hq-sheet, .vg-hq-week")].map(x => x.className).join(";") + " | " + document.getElementById("hq").textContent.slice(0, 300)`)}`);

    check(await ev(`(() => { const b = document.querySelector('[data-key="oldest"]'); if (!b) return false; b.click(); return true; })()`), "no way to browse older tasks"); await sleep(300);
    const over = await ev(`[...document.querySelectorAll(".vg-hq-sheet .vg-hq-item")].filter(r => r.offsetParent).map(r => { const x = r.querySelector(".vg-hq-cancel"), e = r.querySelector(":scope > em, :scope > .vg-hq-pill"); if (!x || !e || !x.offsetParent) return null; const a = x.getBoundingClientRect(), b = e.getBoundingClientRect(); return { hit: a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, t: r.textContent.trim().slice(0, 30) }; }).filter(Boolean)`);
    check(over.length > 0 && !over.some(o => o.hit), `the corner button covers a row's right-hand text: ${JSON.stringify(over)}`);
    check(await ev(`(() => { const r = document.querySelector(".vg-hq-oldest .vg-hq-item"); if (!r) return false; r.click(); return true; })()`), "the older list is empty"); await sleep(300);
    check(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-panel button")].find(x => x.textContent.startsWith("Already done")); if (!b) return false; b.click(); return true; })()`), "no way to say it was done earlier"); await sleep(300);
    await ev(`(() => { const i = document.querySelector('.vg-hq-dialog input[type="date"]'); i.value = "2026-11-20"; [...document.querySelectorAll(".vg-hq-dialog button")].find(x => x.textContent.trim() === "Mark done").click(); })()`); await sleep(300);
    check(await ev(`window.__log.some(l => l[0] === "x" && l[1] === "2026-11-20") && !window.__log.some(l => l[0] === "standup")`), `the earlier day was not used, or the standup was touched: ${await ev(`JSON.stringify(window.__log)`)}`);

    await ev(`window.vaultHQ.setScreen("work")`); await sleep(300);
    await ev(`[...document.querySelectorAll(".vg-hq-card-row, .vg-hq-leadrow")].find(r => r.textContent.includes("Badge reader"))?.click()`); await sleep(300);
    const panel = await ev(`document.querySelector(".vg-hq-panel").textContent`);
    check(/3 steps done, 1 open/.test(panel) && /Mount the second reader/.test(panel), `the panel does not say what is done and left: "${panel.slice(0, 200)}"`);
    await ev(`(() => { DATA.hq.projects.push({ path: "Systems/W.md", name: "W", title: "Gate sensor swap", status: "waiting-approval", group: "waiting", tags: [], systems: [], tasks: [], ticked: 0, updated: "2026-12-01", parents: [], related: [], summary: "", next: "" }); document.querySelector('.vg-hq-panel [aria-label="Close"]')?.click(); window.vaultHQ.setScreen("today"); window.vaultHQ.setScreen("work"); })()`); await sleep(300);
    await ev(`[...document.querySelectorAll(".vg-hq-card-row, .vg-hq-leadrow")].find(r => r.textContent.includes("Gate sensor"))?.click()`); await sleep(300);
    check(await ev(`[...document.querySelectorAll(".vg-hq-panel button")].some(b => b.textContent.startsWith("Finished"))`), "a project waiting on approval cannot be finished");
  } catch (e) { fails.push("threw: " + (e.stack || e.message)); }
  await tab.close();
  finish(fails, "one done-today number, older tasks can be browsed and marked for their day, a project shows its steps", "HQ evidence");
})();
