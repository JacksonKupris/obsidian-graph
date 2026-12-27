#!/usr/bin/env node
// Neural: the standard 3D look is the graphs library's brain, built from the notes showing; every other look, 2D, a focus and a
// time-lapse are the plugin's own drawing, and going back brings the library's brain back.
//   node tests/test_neural_library.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  // which brain is on screen: "library", "plugin", or "both" / "none" when something is wrong
  const up = () => tab.ev(`(() => { const h = document.querySelector(".vg-lib"), lib = !!h && !h.hidden && !!h.querySelector("canvas"), own = getComputedStyle(document.querySelector("canvas.vg-cv")).visibility !== "hidden"; return lib && own ? "both" : lib ? "library" : own ? "plugin" : "none"; })()`);
  const is = async (want, when) => { let got; for (let i = 0; i < 30; i++) { got = await up(); if (got === want) break; await sleep(200); } check(got === want, `${when}: the ${got} brain is up, wanted ${want}`); };
  const press = sel => tab.ev(`(b => { b.click(); return 1; })(document.querySelector(${JSON.stringify(sel)}))`);
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await sleep(1500);
    await tab.ev(`${D}.openView("neural")`);
    await is("library", "opened");
    check(await tab.ev(`getComputedStyle(document.querySelector(".vg-hud")).display`) === "none", "the plugin's heading is put away under the library's");
    // the look buttons stand clear of the library's own, and its heading follows the strip with no empty band, at both sizes
    for (const [w, h] of [[1280, 800], [820, 700], [360, 740]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
      const at = await tab.ev(`(() => { const box = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, one = q => box(document.querySelector(q));
        return { looks: one(".vg-vision"), strip: one(".vg-today"), line: one(".vg-lib .vgv-line"), own: [...document.querySelectorAll(".vg-lib .vgv-controls button")].map(box).filter(b => b.r > b.l) }; })()`);
      check(at.own.length > 0 && at.looks.r > at.looks.l, `${w}px: both sets of buttons are up (${at.own.length})`);
      check(at.own.every(b => b.r <= at.looks.l || b.l >= at.looks.r || b.b <= at.looks.t || b.t >= at.looks.b), `${w}px: the look buttons cover the library's: ${JSON.stringify(at)}`);
      const gap = at.line.t - at.strip.b; check(gap >= 0 && gap <= 30, `${w}px: ${Math.round(gap)}px between the strip and the heading`);
    }
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(600);
    const was = await tab.ev(`(document.querySelector(".vg-status") || {}).textContent || ""`);
    check(/lobe topic/.test(was), `the count line reads the library's brain: "${was}"`);
    for (const v of ["nv", "thermal", "crt"]) {
      await press(`.vg-visbtn[data-vision="${v}"]`); await is("plugin", `look ${v}`);
      await press(`.vg-visbtn[data-vision="std"]`); await is("library", `back from ${v}`);
    }
    await press('[data-dim="2d"]'); await is("plugin", "2D");
    await press('[data-dim="3d"]'); await is("library", "3D again");
    // colouring notes by recent mentions keeps the library's brain, which takes the same colours
    const colour = v => tab.ev(`(e => { e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("change", { bubbles: true })); return 1; })(document.querySelector(".vg-color"))`);
    await colour("recent"); await sleep(1500); await is("library", "coloured by recent mentions");
    const key = await tab.ev(`(() => { [...document.querySelectorAll(".vg-lib button")].find(b => b.textContent.trim() === "What is this?").click(); return document.querySelector(".vg-lib").innerText; })()`);
    check(["not named in daily notes", "named in daily notes", "named most, last"].every(x => key.includes(x)), "the brain's key says what the colours mean");
    const warm = await tab.ev(`(() => { const a = ${D}.library().handle().api, t = a.tissue(); return [...new Set(t.owner.filter(Boolean))].map(id => a.patch(id)).filter(([r, g, b]) => !(r > g && g >= b) && !(Math.abs(r - g) < 9 && Math.abs(g - b) < 40)).length; })()`);
    check(warm === 0, `every patch is grey, amber or red, never a topic's colour (${warm} aren't)`);
    await colour("cluster"); await sleep(1500); await is("library", "coloured by topic again");
    // another set of notes is another brain
    const ids = `${D}.library().handle().api.ids().length`, n0 = await tab.ev(ids);
    await press(".vg-l-people"); await sleep(1500);
    const n1 = await tab.ev(ids); check(n1 > n0, `people switched on join the brain (${n0} to ${n1} drawn)`);
    await is("library", "after a filter");
    await tab.ev(`${D}.openView("2d")`); await is("plugin", "the flat graph");
  } finally { await tab.close(); }
  finish(fails, "Neural shows the library's brain in its standard 3D and its own drawing otherwise");
})().catch(e => { console.error(e); process.exit(1); });
