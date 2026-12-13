#!/usr/bin/env node
// The views pass: names not file paths, one word per action, "To review" split by what to do, project cards that say
// the system and the next step, and the accent colour kept for things you press.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");

const D = env.rules.folders.daily;
const FILES = [
  { path: `${D}/2026/12-December/Journal/2026-12-08.md`, text: "## Today's Tasks\n- [ ] Call the printer company\n- [ ] Add the commands from /home/someone/Documents/Vault/Systems/Infrastructure & AWS/Guides/Setup Commands.md to the script" },
  { path: `${D}/2026/12-December/Journal/2026-11-30.md`, text: "## Today's Tasks\n- [ ] An old one" },
  { path: "Systems/Kiosk/Tasks/Printer Rollout.md", text: "# Printer Rollout\n\nAs a warehouse manager, I want printers.", fm: { type: "project", status: "in-progress", system: "Kiosk" } },
  { path: "Systems/Kiosk/Tasks/Badge Sync.md", text: "# Badge Sync", fm: { type: "project", status: "proposed", system: "Kiosk" } },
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
    check(/Drafts to accept \(1\)/.test(today) && /Notes to file \(1\)/.test(today), "To review does not say what to do with each");
    check(/Later/.test(today) && !/Pick for today|Plan today/.test(today), "the list to pick from is not called Later on this layout too");
    check(/Add as task/.test(today) && !/Read later/.test(today), "Read later adds a task but does not say so");
    check(!/Set aside/.test(today), "Set aside and Someday are the same thing under two names");
    check(await ev(`(() => { const h = document.querySelector(".vg-hq-also .vg-hq-kick"), b = document.querySelector(".vg-hq-lead .vg-hq-btn.is-primary, .vg-hq-lead .vg-hq-acts button"); return !!h && !!b && getComputedStyle(h).color !== getComputedStyle(b).backgroundColor; })()`), "a heading wears the colour of the main button");
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(200);
    const card = await ev(`[...document.querySelectorAll(".vg-hq-stage .vg-hq-item, .vg-hq-unblock .vg-hq-item")].map(x => x.textContent).find(t => t.includes("Printer Rollout")) || ""`);
    check(/Kiosk/.test(card), `a project card does not name its system: ${card}`);
    check(!/As a warehouse manager/.test(card), "a project card shows the note's opening sentence");
    // the loop's first round
    const mount = (mobile, screen) => ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {},
      fetchText: async () => "<rss><channel><item><title>A headline</title><link>https://example.com/a</link></item></channel></rss>" }, layout: "front", paper: "night", mobile: ${mobile}, now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`).then(() => sleep(400));
    const press = label => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.trim().startsWith(${JSON.stringify(label)}) && x.offsetWidth); if (!b) return false; b.focus(); b.click(); return true; })()`);
    await ev(`DATA.hq.journals[0].tasks.push({ mark: "x", line: 9, text: "Security watch feed failing ✅ 2026-12-08" }, { mark: "x", line: 10, text: "Swapped a cable ✅ 2026-12-08" }, { mark: "x", line: 11, text: "Fixed the label feed ✅ 2026-12-07" }); 1`);
    await mount(false, "past");
    check(await ev(`!!document.querySelector(".vg-hq-sheet.vg-hq-daylist .vg-hq-item")`), "the day's list on Past is not in a card");
    check(!/feed failing/.test(await ev(`(document.querySelector(".vg-hq-daylist") || document.body).textContent`)), "an alert is listed as work done");
    await mount(false, "today");
    check(await ev(`(() => { const n = document.querySelector(".vg-hq-needsbox"), w = document.querySelector(".vg-hq-waitbox"); return !!n && !!w && !!(n.compareDocumentPosition(w) & 4); })()`), "Needs you is not its own card above approvals");
    check(await ev(`new Set([...document.querySelectorAll(".vg-hq-sheet .vg-hq-btn:not(.vg-hq-link):not(.vg-hq-cancel)")].filter(b => b.offsetWidth && !b.closest(".vg-hq-filters")).map(b => getComputedStyle(b).borderRadius)).size === 1`), "buttons on the cards come in two shapes");
    await press("Review "); await sleep(200);
    check(await ev(`document.activeElement.textContent === "Skip for now" && !document.activeElement.classList.contains("is-primary")`), "Skip is painted as the recommended answer");
    await press("Stop");
    await press("Choose topics"); await sleep(200);
    check(!/[✓○]/.test(await ev(`(document.querySelector(".vg-hq-choices") || {}).textContent || "✓"`)), "feeds are ticked with text characters");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await mount(true, "today");
    check(await ev(`[...document.querySelectorAll(".vg-hq-news .vg-hq-item .vg-hq-btn")].every(b => !b.offsetWidth)`), "the phone crowds each headline with a button");
    await press("Review "); await sleep(200);
    check(await ev(`[...document.querySelectorAll(".vg-hq-dialog button")].every(b => b.scrollWidth <= b.clientWidth + 1)`), "a dialog button is clipped on the phone");
    await press("Stop");
    await ev(`document.querySelector(".vg-hq-also .vg-hq-item, .vg-hq-leadrow").click()`); await sleep(200);
    check(await ev(`[...document.querySelectorAll(".vg-hq-panel button")].filter(b => b.textContent.trim() === "Close").length === 1`), "the phone panel has two Close buttons");
    await mount(true, "past");
    check(await ev(`(() => { const l = document.querySelector(".vg-hq-daylist"), s = document.querySelector(".vg-hq-pastside"); return !!l && (!s || l.getBoundingClientRect().top < s.getBoundingClientRect().top); })()`), "on a phone the pressed day's list sits below the older cards");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "the views: names not paths, one word per action, To review by action, cards that name their system", "views");
})();
