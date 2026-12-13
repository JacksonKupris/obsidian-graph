#!/usr/bin/env node
// Rows line up with their section's heading (2026-12-13): on To do, Projects and Finished a row's content (its tick, title
// or fold arrow) starts where the heading above it starts, at phone and desktop widths. They sat about 8px to the right.
//   node tests/test_hq_align.js        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const NOW = "2026-12-08";
const MOUNT = screen => `(() => { if (window.vaultHQ) window.vaultHQ.destroy();
  if (!window.__aligned) { window.__aligned = 1; DATA.hq.journals.push({ path: "Daily/a.md", tasks: [{ mark: "x", line: 1, text: "Fixed the label printer ✅ 2026-12-07" }, { mark: "x", line: 2, text: "Wrote the install guide ✅ 2026-12-07" }] }); }
  window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => {}, setTasksStatus: async () => {}, planLine: async () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {} }, layout: "front", now: new Date("${NOW}T11:00") });
  window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`;
// for every heading in the main column: the rows and fold arrows after it, up to the next heading, and how far each one's
// content starts from the heading's left edge. Rows inside an opened fold and the lead card's own row are left out.
const MEASURE = `(() => {
  const main = document.querySelector(".vg-hq-main"), out = [];
  const contentLeft = el => { const r = el.getBoundingClientRect(); return r.left + parseFloat(getComputedStyle(el).paddingLeft || 0); };
  for (const h of main.querySelectorAll(".vg-hq-h2")) {
    if (!h.offsetWidth || h.closest(".vg-hq-lead, .vg-hq-panel, .ds-more-body")) continue;
    const box = h.parentElement, hl = h.getBoundingClientRect().left;
    let past = false;
    for (const el of box.querySelectorAll(".vg-hq-h2, .vg-hq-item, summary")) {
      if (el === h) { past = true; continue; }
      if (!past) continue;
      if (el.classList.contains("vg-hq-h2") && !el.closest(".ds-more-body")) break;
      if (!el.offsetWidth || el.closest(".ds-more-body, .vg-hq-lead") || el.classList.contains("vg-hq-leadrow")) continue;
      out.push({ head: h.textContent.trim().slice(0, 30), row: el.textContent.trim().slice(0, 30), off: Math.round(contentLeft(el) - hl) });
    }
  }
  return out;
})()`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    for (const w of [390, 1500]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
      for (const screen of ["today", "work", "past"]) {
        await ev(MOUNT(screen)); await sleep(250);
        const rows = await ev(MEASURE);
        // the test has to see rows under headings, or it passes with nothing measured
        check(rows.length >= 1, `${w} ${screen}: only ${rows.length} rows measured under headings`);
        const off = rows.filter(r => Math.abs(r.off) > 1);
        check(!off.length, `${w} ${screen}: ${off.length} of ${rows.length} rows don't start at their heading: ${off.slice(0, 3).map(r => `"${r.row}" under "${r.head}" ${r.off > 0 ? "+" : ""}${r.off}px`).join("; ")}`);
      }
      // the Next task card's smaller actions (Add to tomorrow's plan, Someday, Cancel task) share one row, even on a phone
      await ev(MOUNT("today")); await sleep(250);
      const links = await ev(`[...document.querySelectorAll(".vg-hq-lead .vg-hq-acts .vg-hq-link")].filter(b => b.offsetWidth).map(b => ({ t: b.textContent.trim(), top: Math.round(b.getBoundingClientRect().top), h: Math.round(b.getBoundingClientRect().height) }))`);
      check(links.length >= 3, `${w}: the Next task card shows ${links.length} smaller actions: ${links.map(l => l.t).join(", ")}`);
      check(new Set(links.map(l => l.top)).size === 1 && links.every(l => l.h < 40), `${w}: the Next task card's smaller actions take ${new Set(links.map(l => l.top)).size} rows: ${JSON.stringify(links)}`);
    }
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "rows line up with their headings on To do, Projects and Finished", "row alignment");
})();
