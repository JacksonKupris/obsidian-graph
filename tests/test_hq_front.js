#!/usr/bin/env node
// The Front page layout: the first task up front with its actions, a card per section, projects by stage, the past as
// a calendar, its own page colour. And the other layouts are as they were.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const OPTS = `api: (window.__log = [], { openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {},
  setTaskStatus: async (path, line, text, mark) => { window.__log.push(["status", mark || "x"]); }, setTasksStatus: async (rows, mark) => { window.__log.push(["batch", mark]); return rows.length; },
  finishTask: async () => { window.__log.push(["status", "x"]); return false; } }), layout: "front", onPaper: p => window.__log.push(["paper", p]),`;
(async () => {
  const tab = await openPage({ html: env.hqPage(OPTS) });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
    check(await ev(`document.querySelectorAll(".vg-hq-front > .vg-hq-column").length === 1 && !!document.querySelector(".vg-hq-front .vg-hq-also")`), "with no news the first task and today's list have the top row to themselves and the cards sit below");
    check(await ev(`!!document.querySelector(".vg-hq-lead .vg-hq-leadrow") && !!document.querySelector(".vg-hq-lead .vg-hq-btn.is-primary")`), "no first task with its main action");
    check(!(await ev(`!!document.querySelector(".vg-hq-total, .vg-hq-chart, .vg-hq-lastday, .vg-hq-then")`)), "Today still shows what was done on other days");
    check(await ev(`document.querySelector(".vg-hq").dataset.paper === "night"`), "a fresh page does not start dark");
    check(await ev(`!document.querySelector(".vg-hq-panel.is-open") && getComputedStyle(document.querySelector(".vg-hq-panel")).display === "none"`), "an empty panel takes room");
    const first = await ev(`document.querySelector(".vg-hq-leadrow").dataset.key`);
    await ev(`document.querySelector(".vg-hq-lead .vg-hq-btn.is-primary").click()`); await sleep(900);
    check(await ev(`window.__log.length > 0`), "the main button did nothing");
    check(await ev(`(document.querySelector(".vg-hq-leadrow") || {}).dataset?.key !== ${JSON.stringify(first)}`), "the finished task stayed up front");
    const more = await ev(`!!document.querySelector(".vg-hq-also .vg-hq-item, .vg-hq-leadrow")`);
    if (more) { await ev(`document.querySelector(".vg-hq-leadrow, .vg-hq-also .vg-hq-item").click()`); await sleep(200); check(await ev(`getComputedStyle(document.querySelector(".vg-hq-panel")).display !== "none"`), "pressing a task opened no panel"); await ev(`window.vaultHQ.setScreen("work")`); }
    await ev(`window.vaultHQ.setScreen("work")`); await sleep(200);
    // one list by stage, in the order work moves, and a stage with nothing in it is not drawn
    check(await ev(`(() => { const order = ["Waiting on approval", "In progress", "Testing"], got = [...document.querySelectorAll(".vg-hq-stage > .vg-hq-kick")].map(h => h.firstChild.textContent.trim()); return got.length > 0 && got.every((g, i) => order.includes(g) && (!i || order.indexOf(g) > order.indexOf(got[i - 1]))) && [...document.querySelectorAll(".vg-hq-stage")].every(s => s.querySelector(".vg-hq-item")); })()`), "projects are not one list by stage");
    await ev(`window.vaultHQ.setScreen("past")`); await sleep(200);
    check(await ev(`document.querySelectorAll(".vg-hq-strip .vg-hq-link").length === 14 && !document.querySelector(".vg-hq-chart, .vg-hq-cal")`), "the past is not a 14-day strip");
    await ev(`(() => { const s = [...document.querySelectorAll(".vg-hq-picker")].find(x => [...x.options || []].some(o => o.value === "night")); s.value = "night"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`); await sleep(200);
    check(await ev(`document.querySelector(".vg-hq").dataset.paper === "night" && window.__log.some(l => l[0] === "paper")`), "choosing a page colour did nothing");
    // Obsidian shows a tooltip from a listener on the document for any aria-label: a row must not reach it
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(200);
    check(await ev(`(() => { let n = 0; const seen = () => n++; document.addEventListener("mouseover", seen); const r = document.querySelector(".vg-hq-item"); r.querySelector(".vg-hq-a").dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); document.removeEventListener("mouseover", seen); return !!r && n === 0; })()`), "hovering a task pops its text over the rows below");
    // a light page is easy on the eyes: nothing the size of a card is near white (white is 1 on this scale)
    for (const paper of ["warm", "white", "stone"]) {
      const bright = await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", paper: ${JSON.stringify(paper)} }); window.vaultHQ.setScreen("today");
        const lum = x => { const c = getComputedStyle(x).backgroundColor.match(/[0-9.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
        return Math.max(lum(document.querySelector(".vg-hq")), lum(document.querySelector(".vg-hq-sheet"))); })()`);
      check(bright <= 0.78, `the ${paper} page is too bright (${bright.toFixed(2)})`);
    }
    // ---- the 2026-12-08 persona round on this layout
    const fresh = (w, mobile) => tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile })
      .then(() => ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, openDaily: async () => {}, planLine: async () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => {}, finishTask: async () => false }, layout: "front", mobile: ${mobile} }); window.vaultHQ.setScreen("today"); })()`)).then(() => sleep(200));
    await fresh(1500, false);
    check(await ev(`!!document.querySelector(".vg-hq-lead .vg-hq-kick small")?.textContent`), "the first task gives no reason for being first");
    check(await ev(`(document.querySelector(".vg-hq-lead .vg-hq-btn.is-primary").getAttribute("aria-label") || "").includes(": ")`), "the first task's button does not say which task");
    check(await ev(`document.querySelectorAll(".vg-hq-lead .vg-hq-acts button").length >= 3`), "no way past the first task but finishing or cancelling it");
    check(await ev(`!document.querySelector(".vg-hq-cards [data-zone=done]")`), "the day's finished list is apart from the day's total");
    await ev(`document.querySelector(".vg-hq-also .vg-hq-item, .vg-hq-leadrow").click()`); await sleep(200);
    check(await ev(`document.querySelector(".vg-hq-col").getBoundingClientRect().right <= document.querySelector(".vg-hq-panel").getBoundingClientRect().left + 1`), "the open panel hides part of the page");
    await ev(`window.vaultHQ.setScreen("work"); window.vaultHQ.setScreen("today")`); await sleep(100);
    await ev(`(() => { const d = [...document.querySelectorAll(".vg-hq-nav details")].pop(); d.open = true; const s = d.querySelector("select, button, summary"); s.focus(); s.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); })()`); await sleep(150);
    check(await ev(`!document.querySelector(".vg-hq-nav details[open]")`), "Escape leaves the top menu open");
    await fresh(390, true);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 1, mobile: true }); await sleep(200);
    check(await ev(`(() => { const all = [...document.querySelectorAll(".vg-hq-nav > button")]; return all.length === 4 && all.every(b => { const s = b.querySelector("span"), r = s.getBoundingClientRect(), o = b.getBoundingClientRect(); return r.left >= o.left - 1 && r.right <= o.right + 1; }); })()`), "a phone tab is cut off");
    for (let i = 0; i < 3; i++) await ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
    check(await ev(`(() => { const a = document.querySelector(".vg-hq-plan details .vg-hq-a"); if (a) a.textContent = "a long unbroken task line ".repeat(20); return !!a; })()`), "no older tasks to open: the check below would prove nothing");
    await sleep(200);
    check(await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth - m.clientWidth <= 1; })()`), "opening the lists scrolls the phone sideways");
    await ev(`document.querySelector(".vg-hq-leadrow").click()`); await sleep(200);
    check(await ev(`document.querySelector(".vg-hq-col").inert === true`), "the keyboard can reach the page behind the panel");
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "todo" }); })()`); await sleep(150);
    // 2026-12-12: one design for every layout; only the arrangement of To do differs
    check(await ev(`document.querySelector(".vg-hq").classList.contains("is-front") && !!document.querySelector(".vg-hq").dataset.paper && document.querySelector(".vg-hq").dataset.layout === "todo" && !document.querySelector(".vg-hq-cards") && !!document.querySelector(".vg-hq-main .vg-hq-sheet")`), "To do does not share the front page's design");
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { fetchText: async () => "<rss><channel></channel></rss>", openNote: () => {} }, layout: "front" }); window.vaultHQ.setScreen("today"); })()`); await sleep(200);
    check(await ev(`document.querySelectorAll(".vg-hq-front > .vg-hq-column").length === 2 && document.querySelectorAll(".vg-hq-cards > .vg-hq-sheet").length >= 2`), "the first task and the news are not side by side with the cards below");
    // a mount whose writes are logged, so "opening Review all changed nothing" can fail
    await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { ${OPTS.replace(/`/g, "")} }); window.vaultHQ.setScreen("today"); })()`); await sleep(200);
    // each card's heading is a round marker with its character centred, the name, the count, and one "Review all"
    const badges = await ev(`[...document.querySelectorAll(".vg-hq-badge")].map(b => { const s = getComputedStyle(b), r = b.getBoundingClientRect(); return [s.display, s.placeItems, Math.abs(r.width - r.height) < 1.5, b.textContent.length]; })`);
    check(badges.length >= 2 && badges.every(x => /grid/.test(x[0]) && x[1].startsWith("center") && x[2] && x[3] === 1), `card markers are not centred circles: ${JSON.stringify(badges)}`);
    const all = await ev(`[...document.querySelectorAll('[data-key^="reviewall|"]')].map(b => [b.dataset.key.slice(10), +b.textContent.replace(/[^0-9]/g, "")])`);
    check(all.length >= 1, "no card offers Review all");
    await ev(`window.__log.length = 0`);
    for (const [name, n] of all) {
      await ev(`document.querySelector('[data-key="reviewall|${name}"]').click()`); await sleep(200);
      check(await ev(`(document.querySelector(".vg-hq-dialog small") || {}).textContent.startsWith("1 of")`), `Review all in ${name} did not open the first of the list`);
      check(await ev(`!window.__log.some(x => x[0] === "status" || x[0] === "batch")`), `opening Review all in ${name} changed something`);
      await ev(`document.querySelector(".vg-hq-dialog").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(150);
      check(await ev(`!document.querySelector(".vg-hq-dialog")`), `Escape did not close Review all in ${name}`);
    }
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "Front page: first task, cards, stages, calendar, page colour; other layouts untouched", "front page");
})();
