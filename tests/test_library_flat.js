#!/usr/bin/env node
// The views that are only the graphs library's (City, Atom and the rest) follow the host's 2D/3D switch: 2D is a flat
// picture seen from straight above, 3D is tilted, the choice is kept when the view is opened again, and the view's own
// Tilt or Flat button moves the switch. A library view added later is checked without being named here; a flat one
// (flat: true, the courtyard: a pixel picture with no 3D) has no switch to follow.
//   node tests/test_library_flat.js [--vault <dir>] [--mobile]        exit 0 = pass
const { openPage, steady, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
(async () => {
  const tab = await openPage({ html: env.page(), mobile: process.argv.includes("--mobile") });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    const D = "window.vaultGraph._debug", H = v => `${D}.scenes()[${JSON.stringify(v)}].api.handle()`;
    // whether the view is tilted and how far: it holds still once a switch or an opening has played out (some views spin, so not yaw)
    const rest = () => steady(tab, `(() => { const d = window.vaultGraph._debug, s = d.scenes()[d.st.view]; const h = s && s.lib && s.api.handle(); d.drawNow(); return d.st.view + (s && s.lib ? (h ? JSON.stringify([h.tilt(), h.turn().pitch]) : "") : " map") || null; })()`);
    const open = async v => { await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove()); ${D}.setView(${JSON.stringify(v)})`); await rest(); };
    const click = async d => { await tab.ev(`document.querySelector('[data-dim="${d}"]').click()`); await rest(); };
    const seen = async v => JSON.parse(await tab.ev(`(() => { const h = ${H(v)}; return JSON.stringify({ tilted: h.tilt(), pitch: h.turn().pitch,
      pressed: (document.querySelector('[data-dim][aria-pressed="true"]') || { dataset: {} }).dataset.dim }); })()`));
    const views = JSON.parse(await tab.ev(`JSON.stringify(${D}.views().filter(v => { const d = ${D}.scenes()[v] || {}; return d.lib && !d.hidden && !d.flat; }))`));
    that("library views to check", views.length >= 8, views.join(" "));
    for (const v of views) {
      await open(v); await click("3d");
      const deep = await seen(v);
      that(`${v}: 3D is tilted`, deep.tilted && deep.pitch < 1.4 && deep.pressed === "3d", JSON.stringify(deep));
      await click("2d");
      const flat = await seen(v);
      that(`${v}: 2D looks straight down`, !flat.tilted && flat.pitch >= 1.49 && flat.pressed === "2d", JSON.stringify(flat));
      await open("2d"); await open(v);
      const again = await seen(v);
      that(`${v}: opened again it is still flat`, !again.tilted && again.pitch >= 1.49 && again.pressed === "2d", JSON.stringify(again));
      await click("3d");
      const back = await seen(v);
      that(`${v}: 3D comes back`, back.tilted && back.pitch < 1.4 && back.pressed === "3d", JSON.stringify(back));
      // the view's own button, where it has one
      const own = await tab.ev(`(() => { const b = [...document.querySelectorAll(".vg-lib button")].find(x => x.textContent.trim() === "Flat"); if (b) b.click(); return !!b; })()`);
      if (own) { await rest(); const s = await seen(v); that(`${v}: its own Flat button moves the switch`, !s.tilted && s.pressed === "2d", JSON.stringify(s)); await click("3d"); }
    }
  } catch (e) { fails.push(e.stack || e.message); }
  await tab.close();
  finish(fails, "every library view is flat in 2D, tilted in 3D, and remembers which", "library views follow the switch");
})();
