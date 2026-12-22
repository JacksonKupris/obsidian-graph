#!/usr/bin/env node
// What the 2026-12-08 persona round found, each as a check that failed first.
const { openPage, sleep } = require("./kit");
const assert = require("assert"), env = require("./env");
const OPTS = `api: (window.__log = [], { openNote: p => window.__log.push(["open", p]), planLine: async () => {}, hqFocus: async () => {}, setTaskStatus: async () => {}, hqMark: async () => {}, capture: async t => { window.__log.push(["capture", t]); },
  setTaskStatus: async () => {}, setTasksStatus: async (rows, mark) => { window.__log.push(["batch", mark, rows.length]); window.__undo = (window.__undo || 0) + 1; return rows.length; }, lastUndo: () => window.__undo || 0, undo: async () => {}, hqMark: async (k, v) => { window.__log.push(["mark", k, v]); }, hqFocus: async () => {},
  setProjectStatus: async () => {}, setProjectNext: async () => {} }),`;
const fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };

(async () => {
  const build = require("../build"), R = new Function(`${build.rulesSource({ ...env.rules, hq: { ...env.rules.hq, standup_skip: "gardener" } })}; return VGRules;`)();
  check(typeof R.workNews === "function", "VGRules.workNews is the one rule for what goes in a work update");
  if (R.workNews) {
    check(!R.workNews("Ninja Arena (personal): trained"), "personal lines stay out");
    check(!R.workNews("Gardener: runs by itself weekly"), "the vault's upkeep stays out");
    check(R.workNews("Checked ten former kiosks: seven matched"), "work stays in");
  }
  const tab = await openPage({ html: env.hqPage(OPTS) });
  const ev = c => tab.ev(c);
  const key = async k => { for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: k === "Enter" ? 13 : k === "Escape" ? 27 : 0, text: type === "keyDown" ? (k === "Enter" ? "\r" : k.length === 1 ? k : undefined) : undefined }); await sleep(90); };
  const press = text => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.startsWith(${JSON.stringify(text)})); if (!b) return 0; b.focus(); b.click(); return 1; })()`);
  const inside = () => ev(`document.querySelector(".vg-hq").contains(document.activeElement)`);
  const search = async text => { await ev(`(() => { const s = document.querySelector(".vg-hq-search"); s.focus(); s.value = ${JSON.stringify(text)}; s.dispatchEvent(new Event("input")); })()`); await key("Enter"); };
  try {
    assert(await tab.waitFor("window.vaultHQ ? 1 : 0", 20000), "HQ did not mount");
    check(await inside(), "opening HQ leaves the keyboard on the page: / and j do nothing");

    // searching for a screen goes there, and writes nothing
    await search("finish");
    check(await ev("window.vaultHQ.screen()") === "past", "Enter on the screen name did not go to it");
    check(!(await ev(`window.__log.some(x => x[0] === "capture")`)), "searching added a task");
    check(await inside(), "after a search the keyboard fell to the page");

    // a day the box can't read keeps it open, says so, and takes the next try
    {
      await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
      const found = await ev(`(async () => { for (const row of document.querySelectorAll(".vg-hq-main .vg-hq-item")) { row.click(); await new Promise(r => setTimeout(r, 60));
        const more = document.querySelector(".vg-hq-panel details:not([open]) > summary"); if (more) more.click();
        const b = [...document.querySelectorAll(".vg-hq-panel button")].find(x => x.textContent.startsWith("Pick a day")); if (b) { window.__log.length = 0; b.click(); return 1; } } return 0; })()`);
      check(found, "no row offers 'Pick a day'");
      const typeDay = async v => { await ev(`(() => { const i = document.querySelector(".vg-hq-dialog input"); i.focus(); i.value = ${JSON.stringify(v)}; })()`); await key("Enter"); await sleep(150); };
      await sleep(150); await typeDay("banana");
      check(await ev(`!!document.querySelector(".vg-hq-dialog input")`), "a wrong date closed the box");
      check(await ev(`/isn.t a day/.test((document.querySelector(".vg-hq-dialog") || {}).textContent || "")`), "the box doesn't say what was wrong");
      await typeDay("2 weeks");
      check(await ev(`!document.querySelector(".vg-hq-dialog") && window.__log.some(x => x[0] === "mark" && /^until:/.test(x[2]))`), "a good date after a wrong one was not taken");
    }

    // a filter keeps the keyboard
    await ev(`window.vaultHQ.setScreen("work")`);
    check(await ev(`!!document.querySelector('.vg-hq-stage[data-stage="approval"] .vg-hq-item')`), "no approval stage");
    check(await inside(), "pressing a filter dropped the keyboard");
    await press("All");

    // the open project's panel follows what was just done to it
    await ev(`(() => { const p = document.querySelector(".vg-hq-main .vg-hq-pill.is-proposed, .vg-hq-main .vg-hq-pill.is-pending, .vg-hq-main .vg-hq-item[aria-label*='created ']"); if (p) p.closest(".vg-hq-item").click(); })()`);
    check(await press("Mark approved"), "no Approve action");
    await sleep(150);
    check(await ev(`![...document.querySelectorAll(".vg-hq-panel button")].some(b => b.textContent === "Mark approved")`), "the panel still offers Approve after approving");

    // the system filter says it is on, and the side lists follow it
    await ev(`window.vaultHQ.setScreen("today")`); await key("Escape");
    const had = await ev(`(() => { const b = document.querySelector(".vg-hq-systems button"); if (!b) return ""; const n = b.textContent; b.click(); return n; })()`);
    if (had) {
      check(await ev(`!!document.querySelector(".vg-hq-only")`), "a filtered screen does not say so");
      check(await ev(`[...document.querySelectorAll(".vg-hq-panel .vg-hq-chip")].every(c => c.textContent === ${JSON.stringify(had)})`), "the side lists ignore the system filter");
      await ev(`document.querySelector(".vg-hq-only button").click()`);
      check(!(await ev(`!!document.querySelector(".vg-hq-only")`)), "the filter could not be cleared from the screen");
    }

    // the backlog is one line with one button; the rest waits behind "More"
    const card = await ev(`(() => { const c = document.querySelector(".vg-hq-plan"); if (!c) return null; return { words: c.querySelector("b").textContent, shown: [...c.querySelectorAll("button")].filter(b => !b.closest("details:not([open])") && b.offsetWidth).map(b => b.textContent), rows: [...c.querySelectorAll(".vg-hq-item")].filter(r => !r.closest("details:not([open])")).length }; })()`);
    check(card && /older task/.test(card.words), `the backlog card: ${card && card.words}`);
    check(card && card.shown.length === 1 && /^Review (the oldest|all) \d+$/.test(card.shown[0]) && card.rows === 0, `one button and no rows until asked: ${card && card.shown}`);
    check(!(await ev(`[...document.querySelectorAll(".vg-hq-item .vg-hq-sub")].some(x => /mentions/.test(x.textContent))`)), "a suggestion is explained by a word in its title");
    check(await ev(`(() => { const d = [...document.querySelectorAll(".vg-hq-needsbox > details")]; return d.length > 0 && d.every(x => !x.open); })()`), "housekeeping is open beside Today");
    // a review starts on Skip, so a stray Enter finishes nothing
    check(await press("Review "), "the Review button");
    check(await ev(`document.activeElement.textContent === "Skip for now"`), "a review starts on an action that changes the task");
    await key("Escape");

    // j moves from the open row, and the panel follows
    const shown = `[...document.querySelectorAll(".vg-hq-main .vg-hq-item")].filter(r => !r.closest("details:not([open])"))`;   // j skips a closed fold's rows
    await ev(`${shown}[1].click()`);
    const first = await ev(`document.querySelector(".vg-hq-panel h3").textContent`);
    await key("j");
    check(await ev(`document.activeElement === ${shown}[2] && document.querySelector(".vg-hq-panel h3").textContent !== ${JSON.stringify(first)}`), "j did not move on from the open row with its panel");
    await key("Escape");

    // nothing is on Today twice, in any layout
    for (const layout of ["todo", "front"]) {
      await ev(`window.vaultHQ.setScreen("today"); (() => { const s = document.querySelector(".vg-hq-picker"); s.value = "${layout}"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      const twice = await ev(`(() => { const k = [...document.querySelectorAll(".vg-hq-main .vg-hq-item, .vg-hq-panel .vg-hq-item")].filter(r => !r.closest("details:not([open])")).map(r => r.dataset.key); return k.filter((x, i) => k.indexOf(x) !== i); })()`);
      check(twice.length === 0, `${layout}: shown twice: ${twice.slice(0, 3).join(", ")}`);
    }
    await ev(`(() => { const s = document.querySelector(".vg-hq-picker"); s.value = "todo"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);

    // Recently opened opens the note itself, and an approval says how long and offers the request
    await ev(`window.vaultHQ.setScreen("today"); DATA.hq.recent = [{ path: "Notes/Printer Fault.md", title: "Printer Fault" }]; window.vaultHQ.update(DATA)`);
    check(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-recent button, .vg-hq-waitbox button, .vg-hq-panel button")].find(x => x.textContent === "Printer Fault"); if (!b) return false; window.__log && (window.__log.length = 0); b.click(); return true; })()`), "no Jump back in list");
    check(await ev(`!!window.__log && window.__log.some(x => x[0] === "open" && x[1] === "Notes/Printer Fault.md")`), "a recent note does not open in one press");
    const waits = await ev(`(() => { const h = [...document.querySelectorAll(".vg-hq-panel h4, .vg-hq-panel h2, .vg-hq-panel h3")].find(x => /Waiting on approval/.test(x.textContent)); if (!h) return null; return [...document.querySelectorAll(".vg-hq-panel .vg-hq-item")].filter(r => !r.closest("details")).map(r => !![...r.querySelectorAll("button")].find(b => b.textContent === "Copy request")); })()`);
    check(!waits || waits.length > 0 && waits.every(Boolean), `an approval row has no request button: ${waits}`);

    // every button in the sidebar is the same size: a label that wraps makes one taller than its neighbours
    await ev(`window.vaultHQ.setScreen("today")`);
    const rowsToTry = await ev(`document.querySelectorAll(".vg-hq-main .vg-hq-item").length`), seen = new Set(), tall = new Set();
    for (let i = 0; i < Math.min(rowsToTry, 30); i++) {
      const got = await ev(`(() => { const r = document.querySelectorAll(".vg-hq-main .vg-hq-item")[${i}]; if (!r || r.closest("details:not([open])")) return null; r.click(); const p = document.querySelector(".vg-hq-panel"); p.querySelectorAll("details").forEach(d => d.open = true);
        return [...p.querySelectorAll(".vg-hq-acts button")].map(b => { const range = document.createRange(); range.selectNodeContents(b); const tops = new Set([...range.getClientRects()].map(x => Math.round(x.top / 8))); return [b.textContent, Math.round(b.getBoundingClientRect().height)]; }); })()`);
      (got || []).forEach(([label, h]) => { seen.add(label); if (h > 40) tall.add(`${label} (${h}px)`); });
    }
    check([...seen].some(l => /tomorrow/.test(l)), `the long label was not on any panel: ${[...seen]}`);
    check(!tall.size, `a sidebar button is taller than the rest: ${[...tall]}`);
    await key("Escape");

    // at most a few buttons before "More", none cut off
    await ev(`document.querySelector(".vg-hq-main .vg-hq-item").click()`);
    // 2026-12-12: five at most, the shared rule (splitActions: the first four, plus Cancel task), the same as One at a time and Plan my day
    check(await ev(`document.querySelector(".vg-hq-panel > .vg-hq-acts").children.length <= 5`), "the panel shows every action at once");
    check(await ev(`[...document.querySelectorAll(".vg-hq-panel button")].every(b => b.scrollWidth <= b.clientWidth + 1)`), "a panel button is cut off");
    await key("Escape");

    // the history buttons never lie on the search box
    check(await ev(`(() => { const a = document.querySelector(".vg-hq-search").getBoundingClientRect(), h = document.querySelector(".vg-hq-hist").getBoundingClientRect(); return h.width === 0 || h.left >= a.right || h.right <= a.left; })()`), "Undo and Redo overlap the search box");
    // the column does not jump when a panel opens
    await ev(`window.vaultHQ.setScreen("work")`);
    const x1 = await ev(`document.querySelector(".vg-hq-title").getBoundingClientRect().left`);
    await ev(`document.querySelector(".vg-hq-main .vg-hq-item").click()`);
    check(Math.abs(await ev(`document.querySelector(".vg-hq-title").getBoundingClientRect().left`) - x1) <= 1, "opening a row moves the list sideways");
    // a row is read out by its title, not by its tick
    check(await ev(`[...document.querySelectorAll(".vg-hq-item")].every(r => r.getAttribute("aria-label") && !r.getAttribute("aria-label").startsWith("Done:"))`), "rows have no name of their own");
    // cancel a task from its row: out of the way until the row is pointed at or tabbed to, one press, with Undo
    {
      await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
      const x = `document.querySelector(".vg-hq-main .vg-hq-item:not(.vg-hq-leadrow) .vg-hq-cancel")`;
      check(await ev(`!!${x}`), "no task row offers Cancel");
      await ev(`document.activeElement.blur()`);
      check(await ev(`getComputedStyle(${x}).opacity`) === "0", "the cancel button shows on every row all the time");
      await ev(`${x}.focus()`);
      check(await ev(`getComputedStyle(${x}).opacity`) === "1", "tabbing to the cancel button doesn't show it");
      check(await ev(`/^Cancel: ./.test(${x}.getAttribute("aria-label"))`), "the button doesn't say which task it cancels");
      await ev(`window.__log.length = 0; window.__undo = 0; ${x}.click()`); await sleep(300);
      check(await ev(`window.__log.some(l => l[0] === "batch" && l[1] === "-" && l[2] === 1)`), "pressing it did not cancel the task");
      check(await ev(`[...document.querySelectorAll(".vg-hq button")].some(b => b.textContent === "Undo")`), "no Undo after cancelling");
    }

  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  if (fails.length) { console.log("FAIL - persona round:\n  " + fails.join("\n  ")); process.exit(1); }
  console.log("ok - persona round: search, focus, filter, review, panel and layout");
})();
