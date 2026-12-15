#!/usr/bin/env node
// Vault HQ driven as a person would, wide and on a phone: every row opens the same panel with its actions, a change goes
// through the plugin's action and can be undone, the keyboard reaches everything, and nothing scrolls sideways.
const { openPage, sleep, tools } = require("./kit");
const assert = require("assert"), env = require("./env");
const shotsAt = process.argv.indexOf("--shots"), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
// stand-ins that record what the plugin would have written
const OPTS = `api: (window.__log = [], { openNote: p => window.__log.push(["open", p]), openDaily: async d => { window.__log.push(["daily", d]); }, openStandup: async d => { window.__log.push(["standup", d]); }, planLine: async x => { window.__log.push(["planline", x]); return true; }, capture: async t => { window.__log.push(["capture", t]); },
  setTaskStatus: async (...a) => { window.__log.push(["status", ...a]); }, setTasksStatus: async (rows, s) => { window.__log.push(["batch", rows.length, s]); return rows.length; },
  hqMark: async (k, v) => { window.__log.push(["mark", k, v]); }, hqFocus: async keys => { window.__log.push(["focus", keys]); },
  setProjectStatus: async (p, s) => { window.__log.push(["project", p, s]); }, setProjectNext: async (p, t) => { window.__log.push(["next", p, t]); } }),`;

(async () => {
  for (const mobile of [false, true]) {
    const where = mobile ? "phone" : "desktop", tab = await openPage({ html: env.hqPage(OPTS), mobile });
    const ev = code => tab.ev(code), { shot } = tools(tab, { shots: SHOTS });
    const key = async (k, code = k) => { for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: k === "Enter" ? 13 : k === "Escape" ? 27 : 0, text: type === "keyDown" && k === "Enter" ? "\r" : undefined }); await sleep(60); };
    try {
      assert(await tab.waitFor("window.vaultHQ ? 1 : 0", 20000), `${where}: HQ did not mount`);
      assert((await ev("window.vaultHQ.items().length")) > 0, "the page has no work to show");
      // today's journal: one press from every screen, and the 4 key (1 2 3 are the screens)
      for (const s of ["today", "work", "past"]) {
        await ev(`window.__log.length = 0; window.vaultHQ.setScreen("${s}")`);
        assert(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-nav button")].find(x => x.textContent.trim() === "Today's journal"); if (!b || !b.offsetWidth) return false; b.click(); return true; })()`), `${where} ${s}: no journal button in the sidebar`);
        assert(await ev(`window.__log.some(x => x[0] === "daily" && /^\\d{4}-\\d{2}-\\d{2}$/.test(x[1]))`), `${where} ${s}: the button did not open today's journal`);
      }
      await ev(`window.__log.length = 0; window.vaultHQ.setScreen("work"); document.querySelector(".vg-hq-main").focus()`);
      await key("4", "Digit4");
      assert(await ev(`window.__log.some(x => x[0] === "daily")`), `${where}: 4 did not open today's journal`);
      await ev(`window.vaultHQ.setScreen("today")`);
      // inside a tab as Obsidian builds one, HQ is the tab's height and its list scrolls inside it
      await ev(`(() => { const root = document.getElementById("hq"), host = document.createElement("div"); host.className = "vg-hq-host"; host.style.height = "300px"; root.parentNode.insertBefore(host, root); host.append(root); root.className = "vg-hq-root"; root.removeAttribute("style"); window.vaultHQ.setScreen("today"); })()`);
      const tall = await ev(`document.querySelector(".vg-hq").offsetHeight`);
      assert(tall <= 301, `${where}: HQ is ${tall}px tall in a 300px tab`);
      assert(await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollHeight > m.clientHeight; })()`), `${where}: the list does not scroll inside the tab`);
      for (const screen of ["today", "work", "past"]) {
        await ev(`window.vaultHQ.setScreen("${screen}")`);
        assert.strictEqual(await ev("window.vaultHQ.screen()"), screen);
        const wide = await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth - m.clientWidth; })()`);
        assert(wide <= 1, `${where}: ${screen} scrolls sideways by ${wide}px`);
        const rows = await ev(`document.querySelectorAll(".vg-hq-main .vg-hq-item").length`);
        await shot(`hq-${screen}-${where}`);
        if (!rows) continue;
        await ev(`[...document.querySelectorAll(".vg-hq-main .vg-hq-item")].find(r => !r.closest("details:not([open])")).click()`);   // a row you can see
        assert(await ev(`document.querySelectorAll(".vg-hq-panel.is-open .vg-hq-acts button").length`) > 0, `${where}: ${screen}: a row opened no actions`);
        await key("Escape");
        assert.strictEqual(await ev(`!!document.querySelector(".vg-hq-panel.is-open")`), false, `${where}: ${screen}: Escape did not close the panel`);
        assert.strictEqual(await ev(`document.activeElement.classList.contains("vg-hq-item")`), true, `${where}: ${screen}: closing the panel lost the keyboard`);
      }
      for (const layout of ["todo", "front"]) {   // 2026-12-12: List, Board and One at a time retired; To do and the Front page
        await ev(`window.vaultHQ.setScreen("today"); (() => { const s = document.querySelector(".vg-hq-picker"); s.value = "${layout}"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
        assert.strictEqual(await ev(`document.querySelector(".vg-hq").dataset.layout`), layout, `${where}: the ${layout} layout did not apply`);
        assert((await ev(`document.querySelectorAll(".vg-hq-main .vg-hq-item").length`)) > 0, `${where}: ${layout} shows no work`);
        const wide = await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth - m.clientWidth; })()`);
        assert(wide <= 1, `${where}: ${layout} scrolls sideways by ${wide}px`);
        await shot(`hq-layout-${layout}-${where}`);
      }
      await ev(`(() => { const s = document.querySelector(".vg-hq-picker"); s.value = "todo"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      // the day's standup is one press from Past, and the status bar's next step only names screens that exist
      await ev(`window.__log.length = 0; window.vaultHQ.setScreen("past")`);
      assert(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-main button")].find(x => x.textContent === "Today's standup"); if (!b) return 0; b.click(); return 1; })()`), `${where}: no way to open today's standup`);
      assert(await tab.waitFor(`window.__log.some(x => x[0] === "standup") ? 1 : 0`, 3000), `${where}: the standup button did nothing`);
      // old saved screen names still land somewhere
      await ev(`window.vaultHQ.setScreen("home")`); assert.strictEqual(await ev("window.vaultHQ.screen()"), "today");
      await ev(`window.vaultHQ.setScreen("projects")`); assert.strictEqual(await ev("window.vaultHQ.screen()"), "work");
      // choosing for today and Someday each write once and offer Undo
      await ev(`window.vaultHQ.setScreen("today")`);
      const plan = await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-main .vg-hq-item button")].find(x => x.textContent === "+ Today"); if (!b) return 0; b.click(); return 1; })()`);
      assert(plan, `${where}: Today suggested nothing to add`);
      assert(await tab.waitFor(`window.__log.some(x => x[0] === "focus" && x[1].length === 1) ? 1 : 0`, 4000), `${where}: + Today wrote nothing`);
      await ev(`document.querySelector(".vg-hq-toast [data-undo]").click()`);
      assert(await tab.waitFor(`window.__log.some(x => x[0] === "focus" && x[1].length === 0) ? 1 : 0`, 4000), `${where}: Undo did not take it off`);
      // drag with a real mouse: a pick from Later onto Today
      if (!mobile) {
        // Today and Later are one screen apart on To do: a tall window shows both, so the mouse can go from one to the other
        const [wasWide, wasTall] = await ev("[window.innerWidth, window.innerHeight]");
        await tab.send("Emulation.setDeviceMetricsOverride", { width: wasWide, height: 1800, deviceScaleFactor: 1, mobile: false });
        await ev(`window.__log.length = 0; document.querySelector(".vg-hq-host").style.height = "1800px"; window.vaultHQ.setScreen("today"); document.querySelector(".vg-hq-main").scrollTop = 0`); await sleep(200);
        const spot = sel => ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.left + 40, r.top + Math.min(20, r.height / 2)]; })()`);
        const from = await spot(`.vg-hq-later .vg-hq-item .vg-hq-a`), to = await spot(`[data-zone="today"]`);
        assert(from[1] > 0 && from[1] < 1800 && to[1] > 0, `Later's first pick (${from}) or Today (${to}) is off the screen`);
        const mouse = (type, [x, y], buttons) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons, clickCount: 1 });
        await mouse("mousePressed", from, 1);
        for (let i = 1; i <= 6; i++) await mouse("mouseMoved", [from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6], 1);
        assert(await ev(`!!document.querySelector(".vg-hq-ghost") && !!document.querySelector('[data-zone="today"].is-over')`), `dragging showed no card and no target (width ${await ev("document.querySelector('.vg-hq').clientWidth")}, at the target: ${await ev(`document.elementFromPoint(${to[0]}, ${to[1]})?.className`)}, panel: ${await ev("!!document.querySelector('.vg-hq-panel h3')")}, ghost: ${await ev("!!document.querySelector('.vg-hq-ghost')")}, from: ${await ev(`document.elementFromPoint(${from[0]}, ${from[1]})?.className`)}, layout: ${await ev("document.querySelector('.vg-hq').dataset.layout")})`);
        await mouse("mouseReleased", to, 0);
        assert(await tab.waitFor(`window.__log.some(x => x[0] === "focus" && x[1].length === 1) ? 1 : 0`, 4000), "dropping on Today wrote nothing");
        assert.strictEqual(await ev(`!!document.querySelector(".vg-hq-ghost") || !!document.querySelector(".vg-hq-panel.is-open")`), false, "the drop left the card behind or opened the row");
        await ev(`document.querySelector(".vg-hq-toast [data-undo]").click(); document.querySelector(".vg-hq-host").style.height = "300px"`);
        await tab.send("Emulation.setDeviceMetricsOverride", { width: wasWide, height: wasTall, deviceScaleFactor: 1, mobile: false });
        await sleep(100);
        await ev(`window.__log.length = 0`);
      }
      // a project change stays on screen: approve one, and write a next step on another
      await ev(`window.vaultHQ.setScreen("work")`);
      const counts = () => ev(`(() => { const h = document.querySelector('.vg-hq-main .vg-hq-stage[data-stage="approval"] > .vg-hq-kick'); return "Waiting on approval " + (h ? h.querySelector("small").textContent : 0); })()`);   // a stage with nothing in it has no filter
      const act = label => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-panel .vg-hq-acts button")].find(x => x.textContent === ${JSON.stringify(label)}); if (!b) return 0; b.click(); return 1; })()`);
      const before = await counts(), n = +before.split(" ").pop();
      assert(n > 0, "the page has no project waiting for approval to try");
      await ev(`document.querySelector(".vg-hq-main .vg-hq-pill.is-proposed, .vg-hq-main .vg-hq-pill.is-pending, .vg-hq-main .vg-hq-item[aria-label*='created ']").closest(".vg-hq-item").click()`);
      assert(await act("Mark approved"), `${where}: no Approve action`);
      await sleep(150);
      assert.strictEqual(await counts(), `Waiting on approval ${n - 1}`, `${where}: the approved project went back to waiting`);
      await ev(`document.querySelector(".vg-hq-toast [data-undo]").click()`); await sleep(150);
      assert.strictEqual(await counts(), before, `${where}: Undo did not put it back`);
      await ev(`(document.querySelector('.vg-hq-stage[data-stage="active"] .vg-hq-item') || document.querySelector(".vg-hq-unblock .vg-hq-item")).click()`);   // a project in progress: its row in the list
      assert(await act("Add next step") || await act("Change next step"), `${where}: no next step action`);
      await ev(`(() => { const i = document.querySelector(".vg-hq-dialog input"); i.value = "zebra step"; i.focus(); })()`);
      await key("Enter");
      assert(await tab.waitFor(`[...document.querySelectorAll(".vg-hq-main .vg-hq-b")].some(x => x.textContent.split(" · ").includes("Next: zebra step")) ? 1 : 0`, 4000), `${where}: the next step vanished from the row`);
      await key("Escape");
      await ev(`window.vaultHQ.setScreen("today")`);
      // adding a task from the one box
      await ev(`(() => { const s = document.querySelector(".vg-hq-search"); s.focus(); s.value = "zebra paper"; s.dispatchEvent(new Event("input")); })()`);
      await key("Enter");
      assert(await tab.waitFor(`window.__log.some(x => x[0] === "capture" && x[1] === "zebra paper") ? 1 : 0`, 4000), `${where}: Enter did not add the task`);
      // a dialog keeps the keyboard and Escape leaves it
      await ev(`(() => { window.__picked = undefined; window.vaultHQ.pickNote("Link to…").then(v => { window.__picked = v; }); })()`);
      assert(await tab.waitFor(`document.querySelector(".vg-hq-dialog") ? 1 : 0`, 4000));
      await key("Escape");
      assert(await tab.waitFor(`window.__picked === null && !document.querySelector(".vg-hq-dialog") ? 1 : 0`, 4000), `${where}: Escape did not close the dialog`);
      assert.deepStrictEqual(tab.errors || [], [], `${where}: errors on the page`);
    } finally { await tab.close(); }
  }
  console.log("ok - HQ screens: one panel for every row, undo, keyboard, no sideways scroll");
})().catch(e => { console.error(e.message || e); process.exit(1); });
