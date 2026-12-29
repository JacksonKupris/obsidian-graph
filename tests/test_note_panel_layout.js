#!/usr/bin/env node
// A note's panel leads with one step: the name, what is wrong with its fix, and the way to the next note.
// Numbers, links and the rest are folded until asked for, so a person is not choosing among 40 buttons.
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok: check } = checks();
  const data = env.data(), plain = data.nodes.filter(n => !n.ghost && !n.person && !n.moc && !n.isolated);
  const note = plain[0];
  note.broken = 2; note.mentions = 6; note.tasks = 3;
  const tab = await openPage({ html: env.pageWith("", data), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`${D}.openView("2d")`); await sleep(2000);
    await tab.ev(`${D}.select(${JSON.stringify(note.id)})`); await sleep(400);
    const read = () => tab.ev(`(() => { const box = document.querySelector(".vg-inspector"), top = s => { const e = box.querySelector(s); return e && e.getClientRects().length ? Math.round(e.getBoundingClientRect().top) : null; };
      const seen = [...box.querySelectorAll("button, summary")].filter(e => e.getClientRects().length && !e.closest("details:not([open]) > :not(summary)") && getComputedStyle(e).visibility !== "hidden");
      return { title: top(".vg-ins-title"), need: top(".vg-need"), next: top(".vg-next"), acts: top(".vg-noteacts"),
        needs: [...box.querySelectorAll(".vg-need")].filter(e => !e.closest("details:not([open])")).length,
        folds: [...box.querySelectorAll(":scope > details.ds-more > summary")].map(s => s.textContent.trim()),
        open: box.querySelectorAll(":scope > details.ds-more[open]").length, buttons: seen.length, labels: seen.map(e => e.textContent.trim().slice(0, 30)) }; })()`);
    const at = await read();
    check(at.title !== null && at.need !== null && at.next !== null && at.title < at.need && at.need < at.next && at.next < at.acts, "name, then the step, then the next note, then the actions: " + JSON.stringify(at));
    check(at.needs === 1, "one problem at a time: " + at.needs);
    check(at.folds.some(t => /^Details/.test(t)) && at.folds.some(t => /^Links/.test(t)) && at.open === 0, "the rest is folded under Details and Links: " + JSON.stringify(at.folds));
    check(at.buttons <= 9, `the panel opens with ${at.buttons} things to press: ${at.labels.join(" | ")}`);
    // a fold a person opens stays open while the same note is redrawn
    await tab.ev(`document.querySelector(".vg-inspector > details.ds-more > summary").click()`); await sleep(200);
    await tab.ev(`${D}.select(${JSON.stringify(note.id)})`); await sleep(300);
    check((await read()).open === 1, "an opened fold stays open");
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "a note's panel leads with one step and folds the rest", "note panel layout");
})();
