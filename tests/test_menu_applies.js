#!/usr/bin/env node
// Display and Tools hold only what changes the open view: the graph's styles, size and colour, health overlays and lasso are
// left out of maps and reports (Slime mould listed the 2D styles, 2026-12-28). Theme and Shown notes are everywhere.
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok } = checks(), D = "window.vaultGraph._debug";
(async () => {
  for (const [width, mobile] of [[1280, false], [390, true]]) {
    const tab = await openPage({ html: env.pageWith("", env.data()) });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile });
      ok(await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000), "the graph must mount");
      const menu = () => tab.ev(`[...document.querySelectorAll(".vg-displaysel option${width < 760 ? ", .vg-toolsel option" : ""}, .vg-toolsel option")].map(o => o.value).filter(Boolean)`);
      for (const [k, graph, lens] of [["2d", true], ["3d", true], ["slime", false], ["weather", false], ["lens:stale", false, true], ["2d", true]]) {
        await tab.ev(`${D}.openView("${k}")`); await sleep(1200);
        const m = await menu(), at = `${width}px ${k}: `, has = p => m.some(v => v.startsWith(p));
        for (const p of ["preset:", "panel:style", "panel:health"]) ok(has(p) === graph, `${at}${p} ${graph ? "is missing" : "changes nothing here and is listed"}`);
        ok(has("palette:") && has("panel:shown"), at + "Theme and Shown notes are always there");
        if (graph) ok(has("vg-lassobtn"), at + "lasso is there");
        else ok(!has("vg-lassobtn"), at + "lasso has nothing to draw around here");
        if (lens) ok(!has("vg-timebtn"), at + "time-lapse does not play a report");
      }
    } catch (e) { fails.push(e.message); }
    await tab.close();
  }
  finish(fails, "Display and Tools hold only what changes the open view", "menu");
})();
