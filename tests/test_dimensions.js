#!/usr/bin/env node
// 2D and 3D are one control in every view: the same switch in the same place, the same key, and in 3D a real click still
// lands on the note under the pointer. Time-lapse runs the same way in 2D and 3D. A retired view in a saved state or a
// link opens the map instead of a blank page; the game and flat pictures (the courtyard) have no switch.
//   node tests/test_dimensions.js [--vault [dir]]        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const NO_TIME = ["cas9", "clock", "modes"];
(async () => {
  const tab = await openPage({ html: env.page() });
  const { fails, ok: check } = checks();
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    const D = "window.vaultGraph._debug", q = s => `document.querySelector(${JSON.stringify(s)})`;
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    await tab.ev(`document.querySelectorAll('.vg-tour').forEach(x => x.remove())`);
    const pressed = () => tab.ev(`(document.querySelector('[data-dim][aria-pressed="true"]') || {dataset: {}}).dataset.dim`);
    const key = k => tab.ev(`${q(".vg-root")}.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(k)}, bubbles: true }))`);
    const views = await tab.ev(`${D}.views()`), out = [];
    let spot = null;
    for (const v of views) {
      await tab.ev(`document.querySelectorAll('.vg-tour').forEach(x => x.remove()); ${D}.setView(${JSON.stringify(v)})`); await sleep(v === "2d" || v === "3d" ? 500 : 1100); await tab.ev(`${D}.drawNow()`);
      const shows = await tab.ev(`!${q(".vg-dimseg")}.hidden && !!${q(".vg-dimseg")}.offsetParent`);
      const kind = await tab.ev(`(s => s.game ? "a game" : s.flat ? "a flat picture" : "")(${D}.scenes()[${JSON.stringify(v)}] || {})`);
      if (kind) { if (shows) out.push(`${v}: ${kind} has no 2D/3D switch`); continue; }
      if (!shows) { out.push(`${v}: no 2D/3D switch`); continue; }
      const first = await pressed(), other = first === "3d" ? "2d" : "3d";
      await tab.ev(`${q(`[data-dim="${other}"]`)}.click()`); await sleep(v === "2d" || v === "3d" ? 400 : 120);
      const now = await tab.ev(`${D}.st.view`);
      if (v === "2d" || v === "3d") { if (now !== other) out.push(`${v}: the switch didn't change the layout`); }
      else if (await pressed() !== other) out.push(`${v}: the switch stayed on ${first}`);
      await tab.ev(`${D}.drawNow()`);
      // Time-lapse plays in either, except in the pictures with no note to leave out: there it says so, and no bar opens over a picture that wouldn't change
      await tab.ev(`${q(".vg-maptime")}.click()`); const r = await tab.ev(`!!${D}.replay()`); await tab.ev(`if (${D}.replay()) ${q(".vg-time-close")}.click()`); if (r === NO_TIME.includes(v)) out.push(`${v}: ${r ? "a time-lapse that changes nothing" : "no time-lapse"} in ${other}`);
      await key("3"); await sleep(v === "2d" || v === "3d" ? 400 : 120); if (v !== "2d" && v !== "3d" && await pressed() !== first) out.push(`${v}: the 3 key didn't switch back`);
      if (v === "2d" || v === "3d") await tab.ev(`${D}.setView(${JSON.stringify(v)})`);
    }
    out.forEach(x => fails.push(x));
    // in 3D a real click lands on the note under the pointer, in a turned sky too
    await tab.ev(`${D}.setView("cosmos")`); await sleep(1200); await tab.ev(`if (!${D}.st.paused) ${q(".vg-pausebtn")}.click()`);   // its bodies orbit: hold them still to aim
    await tab.ev(`${q('[data-dim="3d"]')}.click()`); await sleep(500); await tab.ev(`${D}.saved.bodies().length = 0; ${D}.st.layers.attention = false; ${D}.drawNow()`); await sleep(2500);   // no planets, stars or ring count badges in front of the notes
    check(await tab.ev(`${D}.st.three`), "Cosmos in 3D isn't real depth");
    // The bodies stop wherever they had got to, so which notes are near the middle differs from run to run: take the clear note
    // nearest the middle from anywhere on the canvas
    const clear = () => tab.ev(`(() => { const cv = ${q(".vg-cv")}, r = cv.getBoundingClientRect(), all = []; ${D}.drawNow(); ${D}.P.forEach((p, id) => { if (p.a > 0.5 && p.r > 3 && document.elementFromPoint(r.left + p.x, r.top + p.y) === cv && ![...${D}.P].some(([o, q]) => o !== id && q.depth < p.depth && Math.hypot(q.x - p.x, q.y - p.y) < q.r + 8)) all.push({ id, x: r.left + p.x, y: r.top + p.y, off: Math.hypot(p.x - cv.clientWidth / 2, p.y - cv.clientHeight / 2) }); }); return all.sort((a, b) => a.off - b.off)[0] || null; })()`);
    // from where they stopped, notes can all stand in front of one another: turn the sky and look again
    let target = await clear();
    for (let turns = 0; !target && turns < 8; turns++) { await tab.ev(`${D}.cam.yaw += 0.8`); target = await clear(); }
    check(target, "no clear note in Cosmos to click");
    if (target) {
      await tab.ev(`${D}.st.selected = null`);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: target.x, y: target.y, button: "left", clickCount: 1 });
      await sleep(200); check(await tab.ev(`${D}.st.selected`) === target.id, `a click in 3D selected ${await tab.ev(`${D}.st.selected`)}, not the note under the pointer ${target.id}`);
    }
    await tab.ev(`${D}.st.selected = null; ${q('[data-dim="2d"]')}.click()`);
    // a retired view opens the map
    await tab.ev(`${D}.setView("garden")`); await sleep(300); check(await tab.ev(`${D}.st.view`) === "2d", "a retired view didn't open the map");
    const errs = await tab.ev("window.__errs");
    check(!errs.length, "page errors: " + errs.join("; "));
    console.log(`  dimensions: ${views.length} views`);
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "2D/3D: one switch in every view, the 3 key, Time-lapse in both, clicks land in 3D, retired views open the map", "dimensions");
})();
