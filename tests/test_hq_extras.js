#!/usr/bin/env node
// The front page's day: order (drag and keyboard write the same list), focus mode, plan my day, wrap up.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const OPTS = `api: (window.__keys = null, { openNote: () => {}, openStandup: async () => {}, hqMark: async () => {}, planLine: async () => {}, setTaskStatus: async () => {}, finishTask: async () => false,
  hqFocus: async keys => { window.__keys = keys; } }), layout: "front",`;
(async () => {
  const tab = await openPage({ html: env.hqPage(OPTS) });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const press = label => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.trim() === ${JSON.stringify(label)} && x.offsetWidth); if (!b) return false; b.focus(); b.click(); return true; })()`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
    // two things on today to put in order
    for (let i = 0; i < 3; i++) { await press("+ Today"); await sleep(150); }
    const rows = () => ev(`[...document.querySelectorAll(".vg-hq-leadrow, .vg-hq-also .vg-hq-item")].map(r => r.dataset.key)`);
    const before = await rows();
    check(before.length >= 2, "the sample vault gave nothing to order: " + before.length);
    await ev(`document.querySelectorAll(".vg-hq-also .vg-hq-item")[0].click()`); await sleep(150);
    check(await ev(`(() => { const d = document.querySelector(".vg-hq-panel details"); if (d) d.open = true; return true; })()`), "");
    check(await press("Move to top"), "the panel offers no way to move a task to the top");
    await sleep(200);
    check((await rows())[0] === before[1], "moving it first did not");
    check(await ev(`window.__keys && window.__keys[0] === ${JSON.stringify(before[1])}`), "the order was not saved");
    check(await ev(`document.querySelector(".vg-hq-also .vg-hq-item").classList.contains("vg-hq-zone")`), "a task cannot be dropped onto another");
    await press("Close");
    check(await press("Focus"), "no focus button on the first task"); await sleep(200);
    check(await ev(`/2[45]:\\d\\d/.test((document.querySelector(".vg-hq-focusmode .vg-hq-clock") || {}).textContent || "")`), "focus mode shows no clock");
    check(await ev(`document.activeElement.textContent === "Pause"`), "focus mode opens on Done: Enter twice would finish the task");
    await ev(`document.querySelector(".vg-hq-focusmode button").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(150);
    check(await ev(`!document.querySelector(".vg-hq-focusmode")`), "Escape did not leave focus mode");
    check(await ev(`document.activeElement.textContent === "Focus"`), "leaving focus mode lost the keyboard's place");
    check(await press("End of day"), "no End of day"); await sleep(150);
    check(await ev(`/done today/.test((document.querySelector(".vg-hq-dialog") || {}).textContent || "")`), "wrap up says nothing about the day");
    check(await ev(`!document.querySelector(".vg-hq-wraplist") || document.querySelector(".vg-hq-wraplist").tabIndex === 0`), "the done list cannot be scrolled by keyboard");
    await press("Close"); await sleep(100);
    check(await press("Plan my day"), "no plan my day"); await sleep(150);
    check(await ev(`!!document.querySelector(".vg-hq-dialog") || /Nothing waiting/.test(document.querySelector(".vg-hq-toast").textContent)`), "plan my day did nothing");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails.filter(Boolean), "Order, focus, plan my day and wrap up on the front page", "extras");
})();
