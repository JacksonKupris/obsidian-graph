#!/usr/bin/env node
// Epics in HQ (Jackson, 2026-12-14): a card on To do leads to Projects, which opens on the epics view. Each epic holds its
// open projects and the journal todos still open; a todo ticked in its journal is gone at once.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const D = env.rules.folders.daily;
const member = { path: "Systems/Kiosk/Tasks/Swap modems.md", name: "Swap modems", title: "Swap modems", status: "in-progress", group: "active", kind: "Task", summary: "", updated: "2026-12-07" };
const NOTE = ["---", "type: epic", "---", "# Modems", "", "## Projects under way or waiting", "", "- [[Systems/Kiosk/Tasks/Swap modems|Swap modems]]: in-progress, 1 done, 2 open", "- [[Systems/Work/Epics/Projects/Get the new modems|Get the new modems]]: in-progress, 1 done, 1 open", "- [[Systems/Work/Epics/Projects/Smaller modem jobs|Smaller modem jobs]]: planned, 0 done, 2 open",
  "", "## Open journal todos", "", "- Label a spare ([[2026-12-07]])", "- Find the box ([[2026-12-07]])", "- Order the new modems ([[2026-12-07]])", "- Already ticked since ([[2026-12-07]])", ""].join("\r\n");
const GOAL = ["---", "type: project", 'epic: "[[Modems Epic]]"', "status: in-progress", "---", "# Get the new modems", "", "Part of [[Modems Epic]]. **1 open** and 1 done journal todos.", "", "## Related", "", "- Map: [[Kiosk]]", "- People: [[John Ruff]] · [[People/Brian|Brian M]]", "", "## Done", "",
  "- ✓ Pick a carrier ([[2026-12-01]])", "", "## Open journal todos", "", "- Order the new modems ([[2026-12-07]])", ""].join("\n");
const ODDS = ["Part of [[Modems Epic]]. **2 open** and 0 done journal todos. Odds and ends.", "", "## Open journal todos", "", "- Label a spare ([[2026-12-07]])", "- Find the box ([[2026-12-07]])", ""].join("\n");
const JOURNAL = { path: D + "/2026/12-December/Journal/2026-12-07.md", date: "2026-12-07", tasks: [{ mark: " ", text: "Label a spare", line: 5 }, { mark: " ", text: "Find the box", line: 6 }, { mark: " ", text: "Order the new modems", line: 3 }, { mark: "x", text: "Already ticked since", line: 4 }] };
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`(() => {
      const hq = VGRules.hqGather([{ path: "Systems/Work/Epics/Modems Epic.md", text: ${JSON.stringify(NOTE)}, fm: { type: "epic", status: "in-progress" } }, { path: "Systems/Work/Epics/Projects/Get the new modems.md", text: ${JSON.stringify(GOAL)}, fm: { type: "project", epic: "[[Modems Epic]]", status: "in-progress" } }, { path: "Systems/Work/Epics/Projects/Smaller modem jobs.md", text: ${JSON.stringify(ODDS)}, fm: { type: "project", epic: "[[Modems Epic]]", status: "planned" } }], { today: "2026-12-08" });
      hq.projects.push(${JSON.stringify(member)}); hq.journals = [${JSON.stringify(JOURNAL)}];
      DATA.hq = hq;
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: p => { window.__opened = p; }, setTaskStatus: async () => {}, setProjectStatus: async () => {} }, today: "2026-12-08" });
      window.vaultHQ.setScreen("today"); })()`);
    await sleep(400);
    const text = sel => ev(`document.querySelector(${JSON.stringify(sel)})?.textContent || ""`);
    check(/Get the new modemsOrder the new modems1 step left · Modems/.test(await text(".vg-hq-epiccard")), "To do: the card does not show the goal with its next step: " + await text(".vg-hq-epiccard"));
    check(await ev(`[...document.querySelectorAll(".vg-hq-epiccard .vg-hq-tile b")].map(b => b.textContent).join()`) === "Get the new modems,Smaller modem jobs", "To do: the odds and ends do not come after the real goal");
    await ev(`document.querySelector(".vg-hq-epiccard [data-key^='epiccard|']").click()`); await sleep(400);
    const goal = await text(".vg-hq-goal");
    check(/Order the new modems/.test(goal) && !/Swap modems|Already ticked/.test(goal), "Goal: it does not hold just its own open step: " + goal.slice(0, 200));
    check(/MapKiosk/.test(goal) && /PeopleJohn RuffBrian M/.test(goal), "Goal: its related notes are not listed: " + goal.slice(0, 300));
    await ev(`document.querySelector("[data-key='related|People/Brian']").click()`);
    check(await ev(`window.__opened`) === "People/Brian", "Goal: a related link does not open that note");
    await ev(`document.querySelector("[data-key='goalarea']").click()`); await sleep(400);
    const epic = await text(".vg-hq-epic");
    check(/Swap modems/.test(epic) && /Order the new modems/.test(epic), "Projects: the epic does not hold its project and open todo: " + epic.slice(0, 200));
    check(!/Already ticked since/.test(epic), "Projects: a todo ticked in its journal is still listed");
    check(await ev(`!!document.querySelector(".vg-hq-epic .vg-hq-epiccols")`), "Projects: the epic picked on the card did not open on its own screen");
    await ev(`document.querySelector("[data-key='epicback']").click()`); await sleep(400);
    check(await ev(`!!document.querySelector(".vg-hq-main .vg-hq-stage") && !document.querySelector(".vg-hq-epic")`), "Projects: Back did not return to the list");
    const list = await text(".vg-hq-main");
    check(await ev(`[...document.querySelectorAll(".vg-hq-main .vg-hq-filters button")].map(b => b.textContent).join()`).then(t => /List,Board$/.test(t)), "Projects: the layouts are not List and Board");
    check(/Swap modems/.test(list) && /Get the new modems/.test(list), "List: a project note or a project made from todos is missing: " + list.slice(0, 300));
    check(!/Modems Epic/.test(list), "List: the epic note is listed as a project");
    check(await ev(`[...document.querySelectorAll(".vg-hq-main .vg-hq-stage .vg-hq-item")].every(r => r.classList.contains("vg-hq-card-row"))`), "List: a project is not drawn as a card");
    await ev(`[...document.querySelectorAll(".vg-hq-stage .vg-hq-item")].find(r => /Get the new modems/.test(r.textContent)).click()`); await sleep(400);
    check(/Order the new modems/.test(await text(".vg-hq-goal")), "List: a project made from todos does not open on its steps");
    await ev(`document.querySelector("[data-key='epicback']").click()`); await sleep(400);
    await ev(`[...document.querySelectorAll(".vg-hq-filters button")].find(b => b.textContent === "Board").click()`); await sleep(400);
    check(await ev(`[...document.querySelectorAll(".vg-hq-lane")].map(l => l.dataset.lane).join()`) === "planned,active,waiting,closed", "Board: the four columns are not there");
    check(/Swap modems/.test(await text('.vg-hq-lane[data-lane="active"]')) && /Modems/.test(await text('.vg-hq-lane[data-lane="active"] .vg-hq-b')), "Board: the card is not under In progress with its epic");
    check(!/Modems Epic/.test(await text(".vg-hq-board")), "Board: an epic note is a card");
    // the drop the pointer makes: a card onto another column changes its status
    await ev(`(() => { const lane = document.querySelector('.vg-hq-lane[data-lane="planned"]'), card = document.querySelector('.vg-hq-lane[data-lane="active"] .vg-hq-item'), a = card.getBoundingClientRect(), b = lane.getBoundingClientRect();
      const fire = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerType: "mouse" }));
      fire(card, "pointerdown", a.x + 10, a.y + 10); fire(window, "pointermove", b.x + 20, b.y + 20); fire(window, "pointerup", b.x + 20, b.y + 20); })()`); await sleep(400);
    check(/Swap modems/.test(await text('.vg-hq-lane[data-lane="planned"]')), "Board: dragging a card to Planned did not move it");
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "epics: card on To do, one card for every project in List and Board, drill-ins with live todos");
})();
