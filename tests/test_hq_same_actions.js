#!/usr/bin/env node
// 2026-12-12 (persona round): One at a time, the task panel and Plan my day offered different choices for the same task.
// One rule now picks the actions in view (splitActions: the first four, plus Cancel task); this checks all three agree.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const labels = sel => ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(b => b.textContent.trim())`);
  const panelFor = async title => {
    await ev(`(() => { const r = [...document.querySelectorAll(".vg-hq-main .vg-hq-item")].find(r => r.textContent.includes(${JSON.stringify(title)})); r && r.click(); })()`); await sleep(200);
    return (await labels(".vg-hq-panel > .vg-hq-acts button")).filter(l => l !== "Open note");
  };
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1300, height: 900, deviceScaleFactor: 1, mobile: false });
    const mount = layout => ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { hqFocus: async () => {}, hqMark: async () => {}, openNote: () => {} }, layout: ${JSON.stringify(layout)} }); })()`).then(() => sleep(250));
    // One at a time against the panel, for the task it shows
    await mount("one");
    const title = await ev(`document.querySelector(".vg-hq-focus .vg-hq-leadrow .vg-hq-a")?.textContent.trim() || ""`);
    check(title, "One at a time shows no task");
    const one = (await labels(".vg-hq-focus > .vg-hq-acts button")).filter(l => l !== "Open note");
    await ev(`document.querySelector(".vg-hq-focus .vg-hq-leadrow").click()`); await sleep(200);
    const panel = (await labels(".vg-hq-panel > .vg-hq-acts button")).filter(l => l !== "Open note");
    check(one.length && JSON.stringify(one) === JSON.stringify(panel), `One at a time and the panel offer different choices for "${title}": ${JSON.stringify(one)} vs ${JSON.stringify(panel)}`);
    await ev(`document.querySelector(".vg-hq-panel > .vg-hq-close")?.click()`); await sleep(150);
    // Plan my day against the panel, for the task the dialog shows
    await mount("list");
    await ev(`[...document.querySelectorAll(".vg-hq-main button")].find(b => b.textContent.trim() === "Plan my day").click()`); await sleep(250);
    const asked = await ev(`document.querySelector(".vg-hq-dialog h3")?.textContent.trim() || ""`);
    const plan = (await labels(".vg-hq-dialog .vg-hq-end button")).map(l => l.replace(/^[0-9]+\s*/, "").trim()).filter(l => !["Skip for now", "Stop"].includes(l));
    await ev(`document.querySelector(".vg-hq-dialog") && [...document.querySelectorAll(".vg-hq-dialog button")].find(b => b.textContent.trim() === "Stop").click()`); await sleep(200);
    const panel2 = await panelFor(asked);
    check(plan.length && JSON.stringify(plan) === JSON.stringify(panel2), `Plan my day and the panel offer different choices for "${asked}": ${JSON.stringify(plan)} vs ${JSON.stringify(panel2)}`);
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "One at a time, the panel and Plan my day offer the same choices for a task", "same actions");
})();
