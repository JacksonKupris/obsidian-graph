#!/usr/bin/env node
// Weather's 3D is real ground drawn with WebGL, in a full tab. Where that can't run (no WebGL, a side pane), the 3D button says
// why and the map stays flat: it never leans the flat picture and calls it 3D.
//   node tests/test_weather_3d.js        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
const NO_GL = `const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); };`;
const pane = env.pageWith(`compact: true, initialView: "2d",`).replace(/\n  store: \{[\s\S]*?\n  \},/, "");
(async () => {
  for (const [where, html, before, says] of [
    ["without WebGL", env.page(), NO_GL, /WebGL/],
    ["in a side pane", pane, "", /own tab/],
  ]) {
    const tab = await openPage({ html: before ? html.replace("<head>", `<head><script>${before}</script>`) : html });
    try {
      that(`${where}: the graph mounts`, await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000));
      await sleep(800);
      if (before) that(`${where}: the page really has no WebGL`, await tab.ev(`!document.createElement("canvas").getContext("webgl2")`));
      const got = JSON.parse(await tab.ev(`(async () => { const D = window.vaultGraph._debug, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.querySelector(".vg-cv");
        document.querySelectorAll(".vg-tour").forEach(x => x.remove());
        D.setView("weather"); await wait(1500); const b = document.querySelector("[data-dim='3d']"); if (!b) return JSON.stringify({ button: false });
        b.click(); await wait(900); D.drawNow();
        return JSON.stringify({ button: true, view: D.st.view, three: D.st.three, lean: cv.classList.contains("is-tilt3d"), pressed: b.getAttribute("aria-pressed"),
          said: [...document.querySelectorAll(".vg-toast")].map(t => t.textContent).join(" | ") }); })()`));
      that(`${where}: Weather has its 3D button`, got.button && got.view === "weather", JSON.stringify(got));
      that(`${where}: the flat map is not leaned back`, got.lean === false && got.three === false, JSON.stringify(got));
      that(`${where}: the switch stays on 2D`, got.pressed === "false", JSON.stringify(got));
      that(`${where}: it says why`, says.test(got.said || ""), JSON.stringify(got));
    } finally { await tab.close(); }
  }
  finish(fails, "weather 3d: where real 3D can't run, the button says why and the map stays flat", "weather 3d");
})().catch(e => { console.log("FAIL - weather 3d: " + e.message); process.exit(1); });
