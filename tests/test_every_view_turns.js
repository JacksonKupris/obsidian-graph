#!/usr/bin/env node
// Every view with a 2D/3D switch has a real 3D: after 3D, a real drag turns the view's own camera and moves what it draws
// by more than a flat slide. Nothing is faked by tilting the picture with CSS. A view added later is checked without
// being named here, and so is a view written in a note that asks to open flat. A view that is only ever flat (flat: true,
// the courtyard's pixel picture) has no 3D to turn.
//   node tests/test_every_view_turns.js [--vault <dir>] [--mobile]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, that } = checks();
const check = (what, pass, detail) => { if (process.env.SHOW) console.log(what, pass, detail); that(what, pass, detail); };
const note = (name, angle) => ({ path: `Views/${name}.md`, i: 0, raw: { name, angle, wall: "size", entity: [{ when: "tasks", as: "block" }, { else: "gem" }] } });
(async () => {
  const tab = await openPage({ html: env.pageWith("", { ...env.data(), scenes: [note("Yard", "iso"), note("Plan", "flat")] }), mobile: process.argv.includes("--mobile") });
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 60000)) throw new Error("the page did not mount");
    const D = "window.vaultGraph._debug", ev = async code => JSON.parse(await tab.ev(`(() => { const D = ${D}, cv = document.querySelector(".vg-cv"), host = document.querySelector(".vg-lib"); ${code} })()`));
    // what is on screen: the library's camera when its picture is up, else the plugin's camera and where each note is drawn
    const seen = () => ev(`const lib = !!host && !host.hidden, h = lib && D.scenes().city.api.handle(); if (!lib) D.drawNow();
      return JSON.stringify({ lib, yaw: lib ? h.turn().yaw : D.cam.yaw, spots: lib ? [] : [...D.P].map(([id, p]) => [id, p.x, p.y]),
        css: [...document.querySelectorAll(".vg-root canvas")].map(c => getComputedStyle(c).transform).filter(t => t !== "none") });`);
    const views = await ev(`return JSON.stringify(D.views().filter(v => !(D.scenes()[v] || {}).game && !(D.scenes()[v] || {}).flat));`);
    check("views to check, with both written in notes", views.length > 15 && views.filter(v => v.startsWith("note-")).length === 2, views.join(" "));
    const mouse = async (type, x, y, down) => { await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: down ? 1 : 0, clickCount: 1 }); await sleep(25); };
    for (const v of views) {
      await ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove()); D.setView(${JSON.stringify(v)}); return "0";`); await sleep(900);
      await ev(`document.querySelector('[data-dim="3d"]').click(); return "0";`); await sleep(2200);
      await ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove()); if (!D.st.paused) document.querySelector(".vg-pausebtn").click(); D.cam.spin = null; return "0";`); await sleep(300);
      // notes still settling drift under the pointer, and the drag would move the note: wait until they stand still
      for (let i = 0, was = await seen(); i < 100 && !was.lib; i++) {
        await sleep(200); const now = await seen(), at = new Map(was.spots.map(([id, px, py]) => [id, [px, py]])); was = now;
        if (now.spots.every(([id, px, py]) => at.has(id) && Math.hypot(px - at.get(id)[0], py - at.get(id)[1]) < 0.5)) break;
      }
      // an empty spot on whichever canvas is up
      const from = await ev(`D.drawNow(); const lib = !!host && !host.hidden, c = lib ? host.querySelector("canvas") : cv, r = c.getBoundingClientRect();
        for (let y = r.height * 0.35; y < r.height * 0.75; y += 11) for (let x = r.width * 0.3; x < r.width * 0.75; x += 11)
          if (document.elementFromPoint(r.left + x, r.top + y) === c && (lib || ![...D.P.values()].some(p => Math.hypot(p.x - x, p.y - y) < p.r + 20))) return JSON.stringify([r.left + x, r.top + y]);
        return "null";`);
      if (!from) { check(`${v}: somewhere to drag`, false, "no empty spot"); continue; }
      const before = await seen(), [x, y] = from, dx = -Math.min(140, x - 10);
      await mouse("mouseMoved", x, y, false); await mouse("mousePressed", x, y, true);
      for (let i = 1; i <= 8; i++) await mouse("mouseMoved", x + dx * i / 8, y, true);
      await sleep(250); await mouse("mouseReleased", x + dx, y, false); await ev(`D.cam.spin = null; return "0";`); await sleep(300);
      const after = await seen();
      check(`${v}: no picture is tilted by CSS`, !after.css.length, after.css.join(" "));
      check(`${v}: a drag in 3D turns it`, Math.abs(after.yaw - before.yaw) > 0.15, `${before.yaw} to ${after.yaw}`);
      if (!after.lib) {
        const was = new Map(before.spots.map(([id, px, py]) => [id, [px, py]])), moved = after.spots.filter(([id]) => was.has(id)).map(([id, px, py]) => [px - was.get(id)[0], py - was.get(id)[1]]);
        const mean = [0, 1].map(i => moved.reduce((s, m) => s + m[i], 0) / (moved.length || 1)), off = moved.reduce((s, m) => s + Math.hypot(m[0] - mean[0], m[1] - mean[1]), 0) / (moved.length || 1);
        check(`${v}: what it draws moves by more than a flat slide`, moved.length > 3 && off > 8, `${moved.length} notes, ${off.toFixed(1)} px apart from a slide`);
      }
      await ev(`D.st.selected = null; return "0";`);
    }
  } catch (e) { fails.push(e.stack || e.message); }
  await tab.close();
  finish(fails, "every view with a 3D button turns in 3D, and none tilts the picture", "every view turns");
})();
