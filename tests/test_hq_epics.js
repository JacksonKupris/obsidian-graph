#!/usr/bin/env node
// Epics in HQ (Jackson, 2026-12-14): a card on To do leads to Projects, which opens on the epics view. Each epic holds its
// open projects and the journal todos still open; a todo ticked in its journal is gone at once.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const member = { path: "Systems/Kiosk/Tasks/Swap modems.md", name: "Swap modems", title: "Swap modems", status: "in-progress", group: "active", kind: "Task", summary: "", updated: "2026-12-07" };
const NOTE = ["---", "type: epic", "---", "# Modems", "", "## Projects under way or waiting", "", "- [[Systems/Kiosk/Tasks/Swap modems|Swap modems]]: in-progress, 1 done, 2 open",
  "", "## Open journal todos", "", "- Order the new modems ([[2026-12-07]])", "- Already ticked since ([[2026-12-07]])", ""].join("\r\n");
const JOURNAL = { path: D + "/2026/12-December/Journal/2026-12-07.md", date: "2026-12-07", tasks: [{ mark: " ", text: "Order the new modems", line: 3 }, { mark: "x", text: "Already ticked since", line: 4 }] };
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => {
      const hq = VGRules.hqGather([{ path: "Systems/Work/Epics/Modems Epic.md", text: ${JSON.stringify(NOTE)}, fm: { type: "epic", status: "in-progress" } }], { today: "2026-12-08" });
      hq.projects.push(${JSON.stringify(member)}); hq.journals = [${JSON.stringify(JOURNAL)}];
      DATA.hq = hq;
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, setTaskStatus: async () => {} }, today: "2026-12-08" });
      window.vaultHQ.setScreen("today"); })()`);
    await sleep(400);
    const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent || ""`);
    check(/Modems · 1 open project · 1 open todo/.test(await text(".vg-hq-epiccard")), "To do: no epic card with its counts: " + await text(".vg-hq-epiccard"));
    await ev(`document.querySelector(".vg-hq-epiccard [data-key^='epiccard|']").click()`); await sleep(400);
    const epic = await text(".vg-hq-epic");
    check(/Swap modems/.test(epic) && /Order the new modems/.test(epic), "Projects: the epic does not hold its project and open todo: " + epic.slice(0, 200));
    check(!/Already ticked since/.test(epic), "Projects: a todo ticked in its journal is still listed");
    check(await ev(`document.querySelector(".vg-hq-epic").open === true`), "Projects: the epic picked on the card is not open");
    await ev(`[...document.querySelectorAll(".vg-hq-filters button")].find(b => b.textContent === "Stages").click()`); await sleep(400);
    check(!/Modems/.test((await text(".vg-hq-main")).replace(/Swap modems/g, "")), "Stages: the epic note is listed as a project row");
    check(/Swap modems/.test(await text(".vg-hq-main")), "Stages: the project is missing");
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "epics: card on To do, epics view with live todos, not rows in stages");
})();
