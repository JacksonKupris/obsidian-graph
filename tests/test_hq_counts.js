#!/usr/bin/env node
// Every number on a front-page heading is the number of rows under it, and the first task is the one that is broken.
// A reader doesn't count 24 rows in a scrolling box, so a wrong total needs a test.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const FILES = [
  { path: `${D}/2026/12-December/Journal/2026-12-08.md`, text: "## Today's Tasks\n- [ ] Tidy the cables under the desk\n- [ ] The new rule does not actually allow the SSH\n- [ ] Order labels\n- [x] One done ✅ 2026-12-08" },
  { path: `${D}/2026/12-December/Journal/2026-11-30.md`, text: "## Today's Tasks\n- [ ] A recent old one" },
  { path: `${D}/2026/10-October/Journal/2026-10-01.md`, text: "## Today's Tasks\n- [ ] An ancient one\n- [ ] An ancient broken one" },
  { path: "Systems/Kiosk/Tasks/Badge Sync.md", text: "# Badge Sync", fm: { type: "project", status: "proposed", system: "Kiosk" } },
];
const draft = (name, day) => ({ path: `Inbox/For Review/${name}.md`, name, title: name, status: "waiting", task: "", created: day });

(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => { DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" });
      DATA.hq.inbox = [{ path: "Inbox/A capture.md", name: "A capture", title: "A capture", status: "" }];
      DATA.hq.reviews = ${JSON.stringify([draft("Reconciliation 2026-12-01", "2026-12-01"), draft("Reconciliation 2026-12-04", "2026-12-04"), draft("Reconciliation 2026-12-07", "2026-12-07"), draft("A plan", "2026-12-07")])};
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true }, layout: "front", paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("today"); })()`);
    await sleep(400);
    check(/SSH/.test(await ev(`document.querySelector(".vg-hq-lead").textContent`)), "a broken thing is not what to do first");
    for (let i = 0; i < 3; i++) await ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
    await sleep(150);
    const heads = await ev(`[...document.querySelectorAll(".vg-hq-main details > summary")].map(s => { const m = s.textContent.split(String.fromCharCode(10)).map(x => x.trim()).filter(Boolean).join(" ").trim().match(/^(.*?) [(]([0-9]+)[)]$/); if (!m) return null; const rows = [...s.parentElement.querySelectorAll(".vg-hq-item")].filter(r => !r.closest("[data-older]") || s.parentElement.hasAttribute("data-older")); return [m[1], +m[2], rows.length]; }).filter(Boolean)`);
    check(heads.some(h => h[0] === "Drafts to accept"), `the lists under test are missing: ${JSON.stringify(heads)}`);
    // 2026-12-12: To review is a card; its number is the sum of its groups' numbers
    const needs = await ev(`(() => { const c = document.querySelector(".vg-hq-needsbox"); if (!c) return null; const n = +(c.querySelector(".vg-hq-kick")?.textContent.match(/[0-9]+/) || [])[0]; const parts = [...c.querySelectorAll(":scope > details > summary")].map(s => +(s.textContent.match(/[(]([0-9]+)[)]/) || [])[1] || 0); return [n, parts.reduce((a, b) => a + b, 0)]; })()`);
    check(needs && needs[0] === needs[1], `To review says ${needs && needs[0]} but its groups hold ${needs && needs[1]}`);
    for (const [name, said, shown] of heads) check(said === shown, `"${name}" says ${said} and lists ${shown}`);
    const drafts = heads.find(h => h[0] === "Drafts to accept") || [];
    check(drafts[1] === 2, `a dated series is counted once for each copy: ${drafts[1]}`);
    check(await ev(`document.querySelectorAll(".vg-hq-main [data-older] .vg-hq-item").length === 2`), "the older copies of a series cannot be reached");
    const today = await ev(`document.querySelector(".vg-hq-main").textContent`);
    check(/Show what's done/.test(today) && !/Show \d+ done/.test(today), "the done count is said twice");
    check(/1 from the last 30 days, 2 older/.test(today), "the old-task numbers do not add up in words");
    await ev(`document.querySelector(".vg-hq-also .vg-hq-item").click()`); await sleep(200);
    check(await ev(`["Someday"].every(l => [...document.querySelectorAll(".vg-hq-panel button")].some(b => b.textContent.trim().startsWith(l) && !b.closest("details")))`), "the panel hides actions the task card shows");
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(200);
    // Copy standup is the main button (Phase D, 2026-12-12), so it copies a day or what is new since the last standup, never a month
    check(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-main button")].find(x => x.textContent.startsWith("Copy ")); return !!b && b.classList.contains("is-primary") && /^Copy standup: (since )?[A-Z][a-z]{2} \\d+ \\(\\d+\\)$/.test(b.textContent); })()`), "Copy standup is not the main button, or it copies more than a day or since the last standup");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "front page numbers: headings match their lists, a series counts once, broken first", "counts");
})();
