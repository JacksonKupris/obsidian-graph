#!/usr/bin/env node
// A Display style restyles the graph's notes, which maps and lenses don't draw that way. Picking one there opens 2D with the
// style, and the menu says so (Subway persona round, 2026-11-28: "Recent work" changed nothing).
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks(), D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile: false });
  try {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    check(await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000), "the graph must mount");
    const read = () => tab.ev(`(() => { const s = document.querySelector(".vg-viewsel"), d = document.querySelector(".vg-displaysel"); return { view: ${D}.st.view, styles: d.querySelector("optgroup").label }; })()`);
    const pick = v => tab.ev(`(() => { const d = document.querySelector(".vg-displaysel"); d.value = ${JSON.stringify(v)}; d.dispatchEvent(new Event("change")); })()`);
    for (const k of ["weather", "2d", "3d"]) {
      await tab.ev(`${D}.openView("${k}")`); await sleep(1200);
      const before = await read(), map = k === "weather";
      check(before.styles === (map ? "Styles (open 2D)" : "Styles"), `${k}: the menu's heading: ${before.styles}`);
      await pick("preset:recent"); await sleep(1200);
      const after = await read();
      check(after.view === (map ? "2d" : k), `${k}: after picking a style the view is ${after.view}`);
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "A Display style always shows its effect", "display on maps");
})();
