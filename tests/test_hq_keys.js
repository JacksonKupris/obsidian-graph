#!/usr/bin/env node
// Keyboard on the front page: focus is always visible and keeps its place, arrows scroll, menus close behind you.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const FILES = [{ path: `${D}/2026/12-December/Journal/2026-12-08.md`, text: "## Today's Tasks\n- [ ] First thing\n- [ ] Second thing\n- [ ] Third thing\n" + Array.from({ length: 40 }, (_, i) => `- [x] Finished job number ${i} ✅ 2026-12-08`).join("\n") }];
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const key = async (name, code, vk) => { for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", Object.assign({ type, key: name, code: code || name, windowsVirtualKeyCode: vk }, name === "Enter" && type === "keyDown" ? { text: String.fromCharCode(13) } : {})); await sleep(120); };
  const mount = screen => ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => true, planLine: async () => {} }, layout: "front", paper: "warm", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`).then(() => sleep(250));
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await ev(`DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" }); 1`);
    await mount("today");
    // a ring on every row and tick of "Also today": reached by Tab so the browser counts it as keyboard focus
    await ev(`document.querySelector(".vg-hq-lead .vg-hq-acts button:last-child").focus()`);
    let seen = false;
    for (let i = 0; i < 20 && !seen; i++) { await key("Tab", "Tab", 9); seen = await ev(`!!document.activeElement.closest(".vg-hq-also .vg-hq-item")`); }
    check(seen, "Tab never reaches Also today");
    check(await ev(`(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none"; })()`), "no focus ring in Also today");
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-also .vg-hq-tick"), r = t.getBoundingClientRect(); return r.width >= 24 && r.height >= 24; })()`), "the tick's target is under 24px");
    // finishing from the panel keeps the keyboard in the list
    await ev(`document.querySelector(".vg-hq-also .vg-hq-item").click()`); await sleep(200);
    check(await ev(`!!document.querySelector(".vg-hq-panel").getAttribute("aria-label")`), "the side panel has no name");
    check(await ev(`[...document.querySelectorAll(".vg-hq-panel button")].some(b => b.textContent.startsWith("Focus"))`), "the panel of a task has no Focus");
    await ev(`document.querySelector(".vg-hq-panel .vg-hq-acts button").focus()`); await key("Enter", "Enter", 13); await sleep(900);
    check(await ev(`!!document.activeElement.closest(".vg-hq-item")`), "after Done the keyboard is left on the page itself");
    // arrows scroll Past, which has rows only in its cards
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 640, height: 400, deviceScaleFactor: 1, mobile: false });
    await ev(`window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), Object.assign({}, DATA, { hq: Object.assign({}, DATA.hq, { journals: [] }) }), { api: {}, layout: "front" }); window.vaultHQ.setScreen("past"); document.querySelector(".vg-hq-main").focus()`); await sleep(250);
    await key("ArrowDown", "ArrowDown", 40); await key("ArrowDown", "ArrowDown", 40); await sleep(300);
    check(await ev(`document.querySelector(".vg-hq-main").scrollTop > 0`), "arrow keys cannot scroll a screen with no rows");
    // a menu left behind closes
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await mount("today");
    await ev(`(() => { const d = document.querySelector(".vg-hq-custom"); d.open = true; d.querySelector("summary").focus(); })()`);
    await ev(`document.querySelector(".vg-hq-search").focus()`); await sleep(200);
    check(await ev(`!document.querySelector(".vg-hq-custom").open`), "Customise stays open over the page after focus leaves it");
    check(await ev(`!!document.querySelector(".vg-hq-search").getAttribute("aria-controls")`), "the search box does not say what it controls");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "keyboard: ring, place, arrows, menus and names", "keys");
})();
