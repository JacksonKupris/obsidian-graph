#!/usr/bin/env node
// A row's title gets the room its row has (2026-12-14). On the front page at desktop widths, To do's rows showed their
// system name beside the title, the name taking most of the row and the title squeezed to a narrow column cut off after two
// lines ("OdooERP has 20 / open alerts (1 critic..."), with most of the row empty. Two rules disagreed: one moves the name
// under the title on its own line, a later one kept these rows to one line.
//   node tests/test_hq_row_title_room.js        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const NOW = "2026-12-08";
const API = "{ openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => {}, setTasksStatus: async () => {}, planLine: async () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {} }";
// today's journal: two long tasks whose first words name a system, so the row shows that system's name. HQ knows a
// system by a project in the systems folder, which the sample doesn't have, so the test adds one for each.
const MOUNT = `(() => { if (window.vaultHQ) window.vaultHQ.destroy();
  const sysDir = VGRules.folders.systems || "Systems", sys = ["Odoo & Inventory", "Dispatch Console"];
  const projects = [...(DATA.hq.projects || []).filter(p => !String(p.path).startsWith(sysDir + "/")), ...sys.map(n => ({ path: sysDir + "/" + n + "/Tasks/Upgrade Plan.md", title: "Upgrade Plan", fm: { type: "project", status: "active" } }))];
  const lines = ["## Today's Tasks", "- [ ] Write the release notes",
    "- [ ] OdooERP has 20 open alerts (1 critical) waiting in the queue since the weekend " + (sys[0] || ""),
    "- [ ] Dispatch has 21 open alerts (4 high) to look through before the standup " + (sys[1] || sys[0] || "")];
  const g = VGRules.hqGather([{ path: ${JSON.stringify(env.rules.folders.daily)} + "/2026/12-December/Journal/${NOW}.md", text: lines.join(String.fromCharCode(10)) }], { today: "${NOW}" });
  const d = Object.assign({}, DATA, { hq: Object.assign({}, DATA.hq, { projects, journals: [...g.journals, ...(DATA.hq.journals || []).filter(j => !String(j.path).endsWith("${NOW}.md"))] }) });
  window.vaultHQ = mountVaultHQ(document.getElementById("hq"), d, { api: ${API}, layout: "front", mobile: innerWidth < 500, now: new Date("${NOW}T11:00") });
  window.vaultHQ.setScreen("today"); return sys.length; })()`;
// every task row in the main column (not the lead card, not news): how wide its title is against the row, and whether the
// title's words are cut off while the row has room to show them
const MEASURE = `[...document.querySelectorAll(".vg-hq-main .vg-hq-item")].filter(r => r.offsetWidth && !r.closest(".vg-hq-lead, .vg-hq-news, .ds-more-body") && r.querySelector(".vg-hq-text")).map(r => {
  const t = r.querySelector(".vg-hq-text"), a = t.querySelector(".vg-hq-a") || t;
  return { row: t.textContent.trim().slice(0, 40), rowW: Math.round(r.getBoundingClientRect().width), textW: Math.round(t.getBoundingClientRect().width),
    cut: a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1, chip: !!r.querySelector(".vg-hq-chip") };
})`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    for (const w of [1100, 1500, 1920, 390]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 });
      const systems = await tab.ev(MOUNT); await sleep(300);
      check(systems >= 1, `${w}: the sample has no systems to name`);
      const rows = await tab.ev(MEASURE);
      // the test has to see the long rows, with their system name, or it passes with nothing measured
      const long = rows.filter(r => /^(OdooERP|Dispatch) has 2/.test(r.row));
      check(long.length >= 1, `${w}: the long test tasks aren't on To do (rows: ${rows.map(r => r.row).join(" | ")})`);
      check(long.some(r => r.chip), `${w}: the long rows show no system name, so the squeeze can't be measured`);
      // a title has at least half its row, unless its words already fit
      const squeezed = rows.filter(r => r.cut && r.textW < r.rowW * 0.5);
      check(!squeezed.length, `${w}: ${squeezed.length} titles cut off in a narrow column while the row has room: ${squeezed.slice(0, 3).map(r => `"${r.row}" ${r.textW}px of ${r.rowW}px`).join("; ")}`);
    }
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "a row's title gets the room its row has", "row title room");
})();
