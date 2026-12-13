#!/usr/bin/env node
// 2026-12-12 layout overhaul, Phase B: To do is the default screen. One reading column (Do this first, Today, Needs you,
// Later) with the week chart, the news and Jump back in beside it; on a phone the side column falls below. Waiting on
// approval lives on Projects, not here. List, Board and One at a time are retired: a saved one opens To do, and the
// Customise picker offers only To do and Front page.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const API = `{ openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true,
  fetchText: async () => "<rss><channel><item><title>A headline</title><link>https://example.com/a</link></item></channel></rss>" }`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  // layout === undefined: nothing saved
  // the sample vault stamps its ticks with [completion::], so one ✅ line gives the week chart a bar to draw
  const mount = layout => ev(`(() => { window.vaultHQ.destroy(); DATA.hq.recent = [{ path: "Notes/Printer Fault.md", title: "Printer Fault" }];
    if (!DATA.hq.journals.some(j => j.path === "test/done.md")) DATA.hq.journals.push({ date: "2026-12-07", path: "test/done.md", tasks: [{ line: 1, text: "Fixed the printer ✅ 2026-12-07", mark: "x", section: "Tasks" }] });
    window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: ${API}, ${layout === undefined ? "" : `layout: ${JSON.stringify(layout)},`} paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("today"); })()`).then(() => sleep(400));
  const width = w => tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 }).then(() => sleep(250));
  // each section of a column, by the words of its heading (marker and count left out)
  const sections = n => ev(`[...document.querySelectorAll(".vg-hq-front > .vg-hq-column:nth-child(${n}) > *")].filter(s => s.offsetHeight).map(s => { const k = s.querySelector(".vg-hq-kick"); if (!k) return "?"; const c = k.cloneNode(true); c.querySelectorAll(".vg-hq-badge, small, button").forEach(x => x.remove()); return c.textContent.trim(); })`);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await width(1300);
    // the page's data has something waiting on approval, so "not shown on To do" can fail
    await mount("front");
    check(await ev(`document.body.textContent.includes("Waiting on approval")`), "the Front page no longer shows Waiting on approval (the check below would prove nothing)");

    await mount(undefined);
    check(await ev(`document.querySelector(".vg-hq").dataset.layout`) === "todo", `with nothing saved the layout is "${await ev(`document.querySelector(".vg-hq").dataset.layout`)}", not To do`);
    check(await ev(`document.querySelectorAll(".vg-hq-front > .vg-hq-column").length`) === 2, "To do is not two columns");
    const main = await sections(1);
    check(JSON.stringify(main) === JSON.stringify(["Do this first", "Today", "Needs you", "Later"]), `the reading column is ${JSON.stringify(main)}, not Do this first, Today, Needs you, Later`);
    check(await ev(`document.querySelectorAll(".vg-hq-main .vg-hq-lead").length === 1 && !!document.querySelector(".vg-hq-front > .vg-hq-column:first-child > .vg-hq-lead")`), "Do this first is not the one lead block at the top of the reading column");
    check(await ev(`!!document.querySelector('.vg-hq-front > .vg-hq-column:first-child > [data-zone="today"]')`), "Today is not a drop zone");
    check(await ev(`!document.querySelector(".vg-hq-main").textContent.includes("Waiting on approval")`), "To do shows Waiting on approval (it lives on Projects)");
    const side = await sections(2);
    check(side.includes("Done this week") && side.includes("News") && side.includes("Jump back in"), `the side column is ${JSON.stringify(side)}: the week, the news and Jump back in belong there`);
    check(await ev(`!!document.querySelector(".vg-hq-front > .vg-hq-column:nth-child(2) .vg-hq-chart") && !!document.querySelector(".vg-hq-front > .vg-hq-column:nth-child(2) .vg-hq-news")`), "the week chart and the news are not in the side column");
    check(await ev(`(() => { const [a, b] = document.querySelectorAll(".vg-hq-front > .vg-hq-column"); return b.getBoundingClientRect().left >= a.getBoundingClientRect().right - 1; })()`), "on a wide pane the side column is not beside the reading column");
    check(await ev(`(() => { const a = document.querySelector(".vg-hq-front > .vg-hq-column").getBoundingClientRect().width; return a <= 740; })()`), "the reading column is wider than a reading width");
    check(await ev(`[...document.querySelectorAll('[data-key^="recent|"]')].some(b => b.textContent === "Printer Fault")`), "Jump back in does not list the recent note");
    // every row keeps the panel's actions: a Later pick offers + Today
    check(await ev(`[...document.querySelectorAll(".vg-hq-later .vg-hq-item button")].some(b => b.textContent === "+ Today")`), "a pick under Later has no + Today");

    // a phone: one column, the side column below the reading one, and the sections still in order
    await width(390);
    check(await ev(`(() => { const [a, b] = document.querySelectorAll(".vg-hq-front > .vg-hq-column"); return b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom - 1; })()`), "at 390px the side column is not below the reading column");
    check(await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth - m.clientWidth <= 1; })()`), "at 390px To do scrolls sideways");
    const order = await ev(`[...document.querySelectorAll(".vg-hq-front > .vg-hq-column:first-child > *")].filter(s => s.offsetHeight).map(s => s.getBoundingClientRect().top)`);
    check(order.every((t, i) => !i || t >= order[i - 1]), "at 390px the reading column's sections are drawn out of order");
    await width(1300);

    // a quiet day: nothing else on Today is one muted line, and an empty section is not shown
    const ONE = [{ path: `${env.rules.folders.daily}/2026/12-December/Journal/2026-12-08.md`, text: ["## Today's Tasks", "- [ ] The only task"].join(String.fromCharCode(10)) }];
    await ev(`(() => { window.vaultHQ.destroy(); const d = Object.assign({}, DATA, { hq: VGRules.hqGather(${JSON.stringify(ONE)}, { today: "2026-12-08" }) }); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), d, { api: ${API}, paper: "night", now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen("today"); })()`); await sleep(300);
    const quiet = await sections(1);
    check(JSON.stringify(quiet) === JSON.stringify(["Do this first", "Today"]), `a day with one task shows ${JSON.stringify(quiet)}, not Do this first and Today (an empty section is not shown)`);
    check(await ev(`[...document.querySelectorAll('[data-zone="today"] .vg-hq-rest')].map(p => p.textContent).join() === "Nothing else today."`), "an empty Today is not the one muted line");

    // retired layouts open To do
    for (const old of ["list", "board", "one", "day", "compact", "systems", "queue", "nonsense"]) {
      await mount(old);
      check(await ev(`document.querySelector(".vg-hq").dataset.layout`) === "todo", `a saved "${old}" layout does not open To do`);
    }
    const offered = await ev(`[...document.querySelector(".vg-hq-picker").options].map(o => o.value + "=" + o.textContent.trim()).join()`);
    check(offered === "todo=To do,front=Front page", `the layout picker offers ${offered}, not To do and Front page`);
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "To do: lead, Today, Needs you, Later; the week, news and recent notes beside it; retired layouts open it", "to do");
})();
