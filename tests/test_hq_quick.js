#!/usr/bin/env node
// 2026-12-23, measured in the real Obsidian: every redraw of HQ's Work screen held the whole app for about a second, and
// HQ redrew behind other tabs too, so the graph in front of it stuttered. The project list was built again for every
// project and every card on it. It is now built a fixed number of times a draw, and a pane nobody can see waits.
//   node tests/test_hq_quick.js
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env"), stub = require("./plugin_stub");
const { fails, ok: check } = checks();

// ---- a pane out of sight is drawn once, when it is back
async function panes() {
  const { VaultHQView, VaultGraphSuggestView } = stub.load(env.rules, {}, "hq");
  const seers = [];
  class Seer { constructor(tell) { this.tell = tell; seers.push(this); } observe() { this.on = true; } disconnect() { this.on = false; } }
  for (const [name, View] of [["HQ", VaultHQView], ["the suggestions", VaultGraphSuggestView]]) {
    check(typeof View === "function", `${name}: no such pane in the plugin`);
    if (typeof View !== "function") continue;
    seers.length = 0;
    let shown = true, draws = 0;
    const view = Object.assign(Object.create(View.prototype), { register() {}, render: async () => { draws++; },
      contentEl: { isShown: () => shown, ownerDocument: { defaultView: { IntersectionObserver: Seer } } } });
    view.renderSoon(); await sleep(250);
    check(draws === 1, `${name}: in sight, a change drew it ${draws} times, not once`);
    shown = false;
    view.renderSoon(); await sleep(250); view.renderSoon(); await sleep(250);
    check(draws === 1, `${name}: out of sight, it was still redrawn (${draws - 1} times)`);
    check(seers.length === 1 && seers[0].on, `${name}: out of sight, nothing waits for it to come back (${seers.length} watchers)`);
    if (!seers.length) continue;
    seers[0].tell([{ isIntersecting: false }]);
    check(draws === 1, `${name}: drawn while still out of sight`);
    shown = true; seers[0].tell([{ isIntersecting: true }]); await sleep(20);
    check(draws === 2 && !seers[0].on, `${name}: back in sight, it was drawn ${draws - 1} times, not once`);
    shown = false; view.renderSoon(); await sleep(250);
    check(seers.length === 2 && seers[1].on, `${name}: out of sight a second time, nothing waits for it to come back`);
  }
}

// ---- the Work screen, with a small and a large number of projects: the list is built as often for both
async function work() {
  const tab = await openPage({ html: env.hqPage("") }), ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    const built = async (count, view) => JSON.parse(await ev(`(() => {
      const list = Array.from({ length: ${count} }, (_, i) => ({ path: "Systems/Kiosk/Tasks/Job " + i + ".md", name: "Job " + i, title: "Job " + i, status: "in-progress", group: "active", kind: "Task", summary: "", updated: "2026-12-07" }));
      const goals = list.slice(0, ${count} / 2).map((p, i) => ({ path: "Systems/Work/Epics/Projects/Goal " + i + ".md", name: "Goal " + i, title: "Goal " + i, status: "in-progress", group: "active", kind: "Project", summary: "", updated: "2026-12-07",
        goal: { todos: [{ day: "2026-12-07", text: "Step " + i }], done: 0, odds: false, related: [] } }));
      const area = { path: "Systems/Work/Epics/Jobs Epic.md", name: "Jobs Epic", title: "Jobs", status: "in-progress", group: "active", kind: "Epic", summary: "", updated: "2026-12-07", epic: { notes: [...list, ...goals].map(p => p.path), todos: [], done: 0 } };
      const data = { ...DATA, hq: { ...DATA.hq, projects: [area, ...list, ...goals], decisions: [], journals: [{ path: "Daily/j.md", date: "2026-12-07", tasks: goals.map((g, i) => ({ mark: " ", text: "Step " + i, line: i })) }] } };
      window.vaultHQ.destroy();
      window.vaultHQ = mountVaultHQ(document.getElementById("hq"), data, { api: { openNote() {}, setProjectNext: async () => {}, setProjectStatus: async () => {} }, now: new Date("2026-12-08T11:00"), world: { scope: "all", workView: "${view}" } });
      window.vaultHQ.setScreen("work");
      const real = VGRules.hqProjects; let n = 0; VGRules.hqProjects = d => { n++; return real(d); };
      window.vaultHQ.update(data); VGRules.hqProjects = real;
      return JSON.stringify({ n, cards: document.querySelectorAll(".vg-hq-card-row").length });
    })()`));
    for (const view of ["list", "board"]) {
      const few = await built(4, view), many = await built(40, view);
      check(few.cards >= 4 && many.cards > few.cards, `${view}: the screen under test shows no projects (${few.cards} and ${many.cards} cards)`);
      check(few.n > 0 && many.n === few.n, `${view}: the project list was built ${few.n} times for 6 projects and ${many.n} times for 60`);
      check(many.n <= 2, `${view}: one redraw built the project list ${many.n} times`);
    }
    // a pane that is put away has no width: that is no reason to lay it out again
    const hid = await ev(`(async () => {
      const host = document.getElementById("hq"), wait = ms => new Promise(r => setTimeout(r, ms)); host.style.width = "500px"; await wait(200);
      const narrow = !!host.querySelector(".is-narrow") || host.classList.contains("is-narrow");
      const real = VGRules.hqProjects; let n = 0; VGRules.hqProjects = d => { n++; return real(d); };
      host.style.display = "none"; await wait(200); const away = n; host.style.display = ""; await wait(200); VGRules.hqProjects = real; host.style.width = "";
      return JSON.stringify({ narrow, away, back: n });
    })()`);
    check(hid === '{"narrow":true,"away":0,"back":0}', "putting a narrow HQ away and back laid it out again: " + hid);
  } catch (e) { check(false, String((e && e.stack) || e)); }
  finally { await tab.close(); }
}

(async () => { await panes(); await work(); finish(fails, "a redraw builds the project list once, and a pane out of sight waits", "HQ quick"); })();
