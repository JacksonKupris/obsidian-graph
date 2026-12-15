#!/usr/bin/env node
// 2026-12-14: where you have been is one trail. Going into a project, finishing something there and going back returns
// to the screen before, from any depth; a tab goes to its front page; a cancelled task leaves no panel behind; the
// cards of a row end on one line.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const API = `{ openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true,
  setTasksStatus: () => new Promise(r => setTimeout(() => r(1), 1500)), setProjectStatus: async () => {}, setProjectNext: async () => {}, fetchText: async () => "" }`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const press = sel => ev(`(() => { const x = document.querySelector(${JSON.stringify(sel)}); if (!x) return false; x.click(); return true; })()`);
  const title = () => ev(`document.querySelector(".vg-hq-title h2, .vg-hq-main h2, .vg-hq-main h1")?.textContent.trim()`);
  const where = () => ev(`[document.querySelector(".vg-hq").dataset.screen, !!document.querySelector(".vg-hq-epic"), !!document.querySelector(".vg-hq-back button")].join()`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { window.vaultHQ.destroy();
      DATA.hq.projects.push({ path: "Systems/Area.md", name: "Area", title: "Trail Area", status: "in-progress", group: "active", tags: [], systems: [], tasks: [], ticked: 0, updated: "2026-12-07", parents: [], related: [], summary: "", next: "",
        epic: { notes: ["Systems/One.md"], related: [], odds: false, done: 0, todos: [] } });
      [["Systems/One.md", "A short name"], ["Systems/Two.md", "A very long project name that has to wrap onto a second line in a card of this width, and then some"], ["Systems/Three.md", "Third"]].forEach(([path, t], i) =>
        DATA.hq.projects.push({ path, name: t, title: t, status: "in-progress", group: "active", tags: [], systems: [], tasks: [], ticked: i, updated: "2026-12-07", parents: [], related: [], summary: "", next: "" }));
      window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: ${API}, paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("work"); })()`);
    await sleep(300);
    check(await ev(`!!document.querySelector(".vg-hq-pcards .vg-hq-card-row")`), "no project cards to check");
    const bottoms = await ev(`(() => { const rows = {}; document.querySelectorAll(".vg-hq-pcards .vg-hq-card-row").forEach(c => { const r = c.getBoundingClientRect(), b = c.querySelector(":scope > .vg-hq-btn:not(.vg-hq-cancel)"); if (!b) return; (rows[Math.round(r.top)] ||= []).push(Math.round(r.bottom - b.getBoundingClientRect().bottom)); }); return Object.values(rows).filter(v => v.length > 1); })()`);
    check(bottoms.length > 0, "no row holds two cards, so alignment was not checked");
    check(bottoms.every(v => Math.max(...v) - Math.min(...v) <= 1), `card buttons sit at different heights in a row: ${JSON.stringify(bottoms)} ${await ev(`(() => { const c = document.querySelector(".vg-hq-pcards .vg-hq-card-row"), s = getComputedStyle(c); return [s.display, s.gridTemplateRows, s.alignContent, s.alignItems, c.getBoundingClientRect().height, [...c.children].map(x => x.tagName + "." + x.className + ":" + getComputedStyle(x).gridRowStart + ":" + Math.round(x.getBoundingClientRect().height))].join("|"); })()`)}`);

    // into the area, then back
    await press('[data-key="areapick"]'); await sleep(300);
    await ev(`[...document.querySelectorAll(".vg-hq-dialog button")].find(b => b.textContent.includes("Trail Area"))?.click()`); await sleep(300);
    await press('[data-key="areaopen"]'); await sleep(300);
    check((await where()).startsWith("work,true,true"), `inside the area with a Back button: ${await where()}`);
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(200);
    await press(".vg-hq-back button"); await sleep(300);
    check((await where()).startsWith("work,true"), `Back did not return to the area: ${await where()}`);
    await ev(`document.querySelector(".vg-hq-main").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(300);
    check((await where()).startsWith("work,false"), `Escape did not step back out of the area: ${await where()}`);
    // the tab goes to the front page of Projects, not the last drill-in
    await press('[data-key="areaopen"]'); await sleep(200);
    await press('[data-key="screen|work"]'); await sleep(300);
    check((await where()).startsWith("work,false"), `the Projects tab kept the drill-in: ${await where()}`);

    // cancelling from the panel: it closes at once, not after the write
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
    await ev(`[...document.querySelectorAll(".vg-hq-main .vg-hq-item")].find(r => r.dataset.key && !r.classList.contains("vg-hq-card-row") && !r.dataset.key.startsWith("project|"))?.click()`); await sleep(300);
    const cancel = await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-panel button")].find(x => x.textContent.startsWith("Cancel task")); if (!b) return false; b.click(); return true; })()`);
    check(cancel, "no task with a Cancel button to try");
    await sleep(100);
    check(await ev(`!document.querySelector(".vg-hq-panel.is-open")`), "the panel stays open while the cancel is written");
  } catch (e) { fails.push("threw: " + (e.stack || e.message)); }
  await tab.close();
  finish(fails, "Back returns from any depth, a tab goes home, a cancel closes the panel, card rows line up", "HQ trail");
})();
