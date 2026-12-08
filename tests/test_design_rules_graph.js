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
      for (const view of ["2d", "3d", "subway", "city"]) {
        await tab.ev(`window.vaultGraph._debug.setView(${JSON.stringify(view)})`); await sleep(view === "city" ? 2200 : 900);
        for (const r of rules) { const bad = await tab.ev(r.js); if (bad.length > r.max) check(false, `${r.id} on ${view} ${w}px: ${bad.slice(0, 4).join(", ")}`); }
      }
    }
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "design rules hold on the graph at three widths", "design rules on the graph");
})();
