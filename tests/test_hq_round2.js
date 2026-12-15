#!/usr/bin/env node
// The full persona round of 2026-12-08 (every screen scrolled, three widths): each finding fixed, as a check.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const MOUNT = (extra = "") => `(() => { window.vaultHQ.destroy(); window.__log = [];
  window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { fetchText: async () => "<rss><channel></channel></rss>", openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => {}, setTasksStatus: async r => r.length, planLine: async () => {},
    capture: async t => window.__log.push(["add", t]), setProjectNext: async (p, t) => window.__log.push(["next", t]), setProjectStatus: async (p, s) => window.__log.push(["status", s]) }, layout: "front", now: new Date("2026-12-08T18:00") ${extra} }); })()`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const press = label => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.trim().startsWith(${JSON.stringify(label)}) && x.offsetWidth); if (!b) return false; b.focus(); b.click(); return true; })()`);
  const text = sel => ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent || ""`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1700, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(MOUNT()); await sleep(200);
    check(!await ev(`!!document.querySelector(".vg-hq-dayline")`), "a finished workday still takes a line");
    check(await press("Review "), "the backlog button still says Clear"); await sleep(150);
    check(/What should happen to this task/.test(await text(".vg-hq-dialog")), "planning asks no question");
    check(/Cancel task/.test(await text(".vg-hq-dialog")), "no way to say a task is not needed");
    check(/Skip for now/.test(await text(".vg-hq-dialog")), "Skip does not say for how long");
    await press("Stop"); await sleep(100);
    await press("+ Add a task"); await ev(`(() => { const s = document.querySelector(".vg-hq-search"); s.value = "a"; s.dispatchEvent(new Event("input")); s.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`); await sleep(150);
    check(await ev(`window.__log.some(l => l[0] === "add" && l[1] === "a")`), "after Add a task, Enter went somewhere else");
    // opening a panel keeps the three columns
    await ev(`window.vaultHQ.setScreen("work"); window.vaultHQ.setScreen("today")`); await sleep(100);
    await ev(`document.querySelector(".vg-hq-also .vg-hq-item, .vg-hq-leadrow").click()`); await sleep(200);
    check(await ev(`getComputedStyle(document.querySelector(".vg-hq-cards")).gridTemplateColumns.split(" ").length >= 2`), "opening a panel leaves the cards in columns");
    await ev(MOUNT()); await sleep(200);
    for (let i = 0; i < 3; i++) await ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
    await sleep(150);
    check(await ev(`[...document.querySelectorAll(".vg-hq-sheet .ds-more-body")].every(b => b.scrollWidth <= b.clientWidth + 1)`), "an opened list scrolls sideways");
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(200);
    await press("Write next step"); await sleep(150);
    check(await ev(`(() => { const s = [...document.querySelectorAll(".vg-hq-dialog button")].find(b => b.textContent === "Save"); return !!s && s.disabled; })()`), "Save with nothing typed looks like it does something");
    check(await ev(`[...document.querySelectorAll(".vg-hq-dialog button")].some(b => b.textContent.trim() === "Drop")`), "a project cannot be dropped from here");
    await ev(`(() => { const i = document.querySelector(".vg-hq-dialog input"); i.value = "done"; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`); await sleep(200);
    check(await ev(`window.__log.some(l => l[0] === "status" && l[1] === "complete") && !window.__log.some(l => l[0] === "next" && l[1] === "done")`), "typing done was saved as a step");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await ev(MOUNT(", mobile: true")); await sleep(200);
    for (let i = 0; i < 3; i++) await ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
    await sleep(150);
    check(await ev(`[...document.querySelectorAll(".vg-hq-sheet .ds-more-body")].every(b => getComputedStyle(b).maxHeight === "none")`), "the phone traps the thumb in a box inside the page");
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-tick"), r = t.getBoundingClientRect(); return Math.abs(r.width - r.height) < 1.5; })()`), "the tick circles are ovals on a phone");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "the full persona round: questions asked, nothing trapped or lost, the page holds still", "round2");
})();
