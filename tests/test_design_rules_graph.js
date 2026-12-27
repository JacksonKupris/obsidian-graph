#!/usr/bin/env node
// The design rulebook's page rules that apply anywhere (tests/design_rules.js), run on the graph: its main views at
// phone, tablet and desktop widths. HQ's own rules are run by test_design_rules.js.
//   node tests/test_design_rules_graph.js        exit 0 = pass
const { sleep, noTour, checks, finish, openPage } = require("./kit");
const env = require("./env"), RULES = require("./design_rules");
const ANYWHERE = ["no-sideways-scroll", "touch-target", "readable-text", "named-controls", "text-contrast"];
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  const { fails, ok: check } = checks();
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    const rules = RULES.filter(r => ANYWHERE.includes(r.id));
    check(rules.length === ANYWHERE.length, "a rule went missing: " + rules.map(r => r.id));
    // said outright, so a PC in dark mode checks what GitHub's light one does
    await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
    for (const [w, mobile] of [[390, true], [820, false], [1500, false]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile });
      await noTour(tab);
      for (const view of ["2d", "3d", "weather", "city"]) {
        await tab.ev(`window.vaultGraph._debug.setView(${JSON.stringify(view)})`); await sleep(view === "city" ? 2200 : 900);
        for (const r of rules) { const bad = await tab.ev(r.js); if (bad.length > r.max) check(false, `${r.id} on ${view} ${w}px: ${bad.slice(0, 4).join(", ")}`); }
      }
    }
    // the suggestion banner sits above a view's own heading and legend, never over them
    await tab.ev(`window.vaultGraph._debug.setView("city")`); await sleep(2200);
    for (const w of [820, 1500]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(600);
      await tab.ev(`(() => { const bar = document.querySelector(".vg-today"); bar.hidden = false; bar.querySelector(".vg-today-text").textContent = "A suggestion long enough to run across the view's heading and its legend"; })()`);
      await sleep(400);   // the room under the banner is measured once it is laid out
      const m = await tab.ev(`(() => { const bar = document.querySelector(".vg-today"), frame = document.querySelector(".vg-lib .vgv-frame"); if (!bar || !frame) return null;
        return { bar: Math.round(bar.getBoundingClientRect().bottom), frame: Math.round(frame.getBoundingClientRect().top), shown: bar.getBoundingClientRect().height > 0 }; })()`);
      check(m && m.shown && m.frame >= m.bar, `the banner covers the view's heading at ${w}px: ${JSON.stringify(m)}`);
    }
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "design rules hold on the graph at three widths", "design rules on the graph");
})();
