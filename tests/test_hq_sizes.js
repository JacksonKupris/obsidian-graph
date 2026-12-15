#!/usr/bin/env node
// 2026-12-12: a row that scrolls sideways on purpose (filters on a phone) keeps what is past its edge, as long as the row itself fits.
// The front page at many sizes, scrolled and with its lists open: nothing leaves its card, nothing runs on for ever.
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const LONG = "Cloudflare-Kiosk-and-Server-Connection-Commands-with-a-very-long-note-name-that-cannot-wrap-anywhere 2026-12-08";
const MOUNT = `(() => { if (window.vaultHQ) window.vaultHQ.destroy(); DATA.hq.recent = [{ title: ${JSON.stringify(LONG)}, path: "a.md" }];
  window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { fetchText: async () => "<rss><channel></channel></rss>", openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => {}, planLine: async () => {} }, layout: "front" }); window.vaultHQ.setScreen("today"); })()`;
(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    for (const w of [390, 660, 760, 860, 960, 1100, 1150, 1366, 1600, 2400]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 800, deviceScaleFactor: 1, mobile: w < 500 });
      await ev(MOUNT); await sleep(200);
      for (let i = 0; i < 3; i++) await ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
      await sleep(150);
      check(await ev(`!!document.querySelector('[data-key="recent|a.md"]')`), `${w}: the long recent note is not there to check`);
      const out = await ev(`[...document.querySelectorAll(".vg-hq-sheet")].flatMap(s => { const box = s.getBoundingClientRect(); return [...s.querySelectorAll("*")].filter(x => x.offsetWidth && x.getBoundingClientRect().right > box.right + 1 && !(x.parentElement && ["auto", "scroll"].includes(getComputedStyle(x.parentElement).overflowX) && x.parentElement.getBoundingClientRect().right <= box.right + 1)).slice(0, 2).map(x => x.className || x.tagName); })`);
      check(!out.length, `${w}: something leaves its card: ${out.join(", ")}`);
      const tall = await ev(`[...document.querySelectorAll(".vg-hq-sheet > .vg-hq-fold > .ds-more-body, .vg-hq-plan > .vg-hq-fold > .ds-more-body")].map(b => b.clientHeight).filter(h => h > 440)`);
      check(w <= 640 || !tall.length, `${w}: an opened list runs on: ${tall.join(", ")}`);
      const side = await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth - m.clientWidth; })()`);
      check(side <= 1, `${w}: sideways scroll of ${side}`);
      // the cards use the room: no more than a third of a wide page left empty at the sides
      const used = await ev(`(() => { const m = document.querySelector(".vg-hq-main"), f = document.querySelector(".vg-hq-front"); return f.getBoundingClientRect().width / m.clientWidth; })()`);
      check(used >= 0.66 || w > 2000, `${w}: the cards use only ${Math.round(used * 100)}% of the width`);
      const cols = await ev(`new Set([...document.querySelectorAll(".vg-hq-sheet")].map(s => Math.round(s.getBoundingClientRect().left))).size`);
      const narrowest = await ev(`Math.min(...[...document.querySelectorAll(".vg-hq-cards > .vg-hq-sheet")].map(s => Math.round(s.getBoundingClientRect().width)))`);
      check(w > 640 || cols === 1, `${w}: ${cols} columns on a phone`);
      check(narrowest >= 280 || w <= 640, `${w}: a card is only ${narrowest}px wide, so the columns do not follow the room`);
      // a desktop pane narrowed by Obsidian's sidebars keeps its tabs on top; only a phone-sized one moves them down
      const tabsLow = await ev(`document.querySelector(".vg-hq-nav").getBoundingClientRect().top > innerHeight / 2`);
      check(tabsLow === w <= 640, `${w}: tabs ${tabsLow ? "at the bottom" : "on top"}`);
      const rowTop = () => ev(`document.querySelector(".vg-hq-cards .vg-hq-item").getBoundingClientRect().top`);
      if (w > 640) {
        const widths = await ev(`(() => { const g = document.querySelector(".vg-hq-cards"); return getComputedStyle(g).gridTemplateColumns.split(" ").length > 1 ? [] : [...g.querySelectorAll(".vg-hq-sheet")].map(s => Math.round(s.getBoundingClientRect().width)); })()`);
        check(!widths.length || Math.max(...widths) - Math.min(...widths) <= 2, `${w}: one column, uneven cards ${widths}`);
      }
      check(w <= 640 || await ev(`!!document.querySelector(".vg-hq-cards .vg-hq-item")`), `${w}: no row in the cards to press`);
      const before = await rowTop();
      await ev(`document.querySelector(".vg-hq-cards .vg-hq-item").click()`); await sleep(150);
      const moved = Math.abs(await rowTop() - before);
      check(w <= 640 || moved < 200, `${w}: opening the panel moves the pressed row ${Math.round(moved)}px`);
      const room = await ev(`(() => { const p = document.querySelector(".vg-hq-panel"), c = document.querySelector(".vg-hq-col"); return { over: p.getBoundingClientRect().left < c.getBoundingClientRect().right - 1, inert: c.inert === true }; })()`);
      const wide = await ev(`document.querySelector(".vg-hq-panel").getBoundingClientRect().width`);
      check(wide >= 300, `${w}: the panel is ${Math.round(wide)}px wide`);
      check(!room.over || room.inert, `${w}: the panel covers a page the keyboard can still reach`);
    }
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
    await ev(MOUNT);
    // two days of finished work: the sample vault's journals are older than a month
    await ev(`(() => { DATA.hq.journals.push({ path: "Daily/a.md", tasks: [{ mark: "x", line: 1, text: "Fixed the label printer ✅ 2026-12-07" }, { mark: "x", line: 2, text: "Wrote the install guide ✅ 2026-12-05" }, { mark: "x", line: 3, text: "Replaced the dead scanner ✅ 2026-12-01" }] });
      window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: {}, layout: "front", now: new Date("2026-12-08T12:00") }); window.vaultHQ.setScreen("past"); })()`); await sleep(200);
    check(await ev(`!!document.querySelector(".vg-hq-pasttop .vg-hq-then")`), "Past has no Earlier card");
    check(await ev(`document.querySelectorAll(".vg-hq-daylist > .vg-hq-h2").length === 1`), "Past lists every day under the day strip");
    check(await ev(`!!document.querySelector(".vg-hq-strip .is-shown")`), "the day strip does not mark the day being listed");
    // the next-step box says what it wants, offers the usual answers, and a stage change changes the stage
    await ev(`(() => { window.vaultHQ.destroy(); window.__log = []; window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { setProjectNext: async (p, t) => window.__log.push(["next", t]), setProjectStatus: async (p, s) => window.__log.push(["status", s]) }, layout: "front" }); window.vaultHQ.setScreen("work"); })()`); await sleep(200);
    const press = label => ev(`(() => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.focus(); b.click(); return true; })()`);
    // a project in progress: the one the lead card asks to unblock, or the first in the In progress card
    const openBox = async () => { for (const s of [".vg-hq-unblock .vg-hq-item", ".vg-hq-columns section:nth-child(2) .vg-hq-item"]) { if (!await ev(`(() => { const r = document.querySelector(${JSON.stringify(s)}); if (r) r.click(); return !!r; })()`)) continue; await sleep(150); if (await press("Add next step") || await press("Change next step")) { await sleep(150); return true; } await press("Close"); await sleep(100); } return false; };
    check(await openBox(), "no next step action on a project in progress");
    check(await ev(`/What has to happen next/.test((document.querySelector(".vg-hq-dialog") || {}).textContent || "")`), "the box does not say what it is asking");
    check(await press("Test it"), "no fixed choices"); await sleep(200);
    check(await ev(`window.__log.some(l => l[0] === "next" && l[1] === "Test it") && !document.querySelector(".vg-hq-dialog")`), "a choice was not saved");
    await press("Close"); await openBox();
    check(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-dialog button")].find(x => x.textContent.trim() === "Finished"); if (!b) return false; b.click(); return true; })()`), "no way to say it is finished"); await sleep(200);
    check(await ev(`window.__log.some(l => l[0] === "status" && l[1] === "complete") && !window.__log.some(l => l[0] !== "status" && l[1] === "Finished")`), "finished was written as a next step instead of changing the stage");
    const next = await ev(`(() => { const p = VGRules.hqGather([{ path: "Systems/Kiosk/Tasks/A Job.md", text: "# A Job", fm: { type: "project", status: "in-progress", next: "Done" } }, { path: "Systems/Kiosk/Tasks/B Job.md", text: "# B Job", fm: { type: "project", status: "in-progress", next: "Ship the script" } }], { today: "2026-12-08" }).projects; return p.map(x => x.next).sort().join("|"); })()`);
    check(next === "|Ship the script", `a stage name shows as the next step: ${next}`);
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "front page at seven widths: inside its cards, lists capped, one day in Past, real next steps", "sizes");
})();
