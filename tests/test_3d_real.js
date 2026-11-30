#!/usr/bin/env node
// A view whose 3D is a library scene is really three-dimensional: the 3D button puts a scene on screen that a real drag turns
// (not the flat picture leaned back), 2D gives the flat picture again, and what works on the picture (the saved image, the
// today strip, Time-lapse) follows what is shown.
//   node tests/test_3d_real.js [--vault [dir]] [--shots dir]        exit 0 = pass
const fs = require("fs"), path = require("path");
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const SHOTS = process.argv.includes("--shots") && process.argv[process.argv.indexOf("--shots") + 1];
const VIEWS = ["foodweb", "cyberpunk", "radar", "clock", "subway"];
const FLAT = ["radar", "clock"];   // scenes the library opens flat, with their own Tilt / Flat button
(async () => {
  const tab = await openPage({ html: env.page(), width: 1200, height: 800 });
  const { fails, ok } = checks();
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    const D = "window.vaultGraph._debug", q = s => `document.querySelector(${JSON.stringify(s)})`;
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message))); document.querySelectorAll('.vg-tour').forEach(x => x.remove())`);
    const handle = `${D}.scenes().city.api.handle()`;   // one library host: whichever view is on it
    const shown = () => tab.ev(`(() => { const host = ${q(".vg-lib")}, cv = ${q(".vg-cv")}; return { lib: !!host && !host.hidden, view: host && !host.hidden && ${handle} ? ${handle}.view : null, leans: cv.classList.contains("is-tilt3d"), flat: cv.style.visibility !== "hidden" }; })()`);
    const press = async d => { await tab.ev(`${q(`[data-dim="${d}"]`)}.click()`); await sleep(1500); };
    const mouse = (type, x, y) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const picture = () => tab.ev(`(async () => { const b = await ${D}.picture(); return b ? b.size + ":" + [...new Uint8Array(await b.arrayBuffer())].reduce((s, x, i) => (s + x * (i % 97 + 1)) % 1000000007, 0) : ""; })()`);
    for (const v of VIEWS) {
      await tab.ev(`${D}.setView(${JSON.stringify(v)})`); await sleep(1200);
      await press("2d");
      const flat = await shown();
      ok(!flat.lib && flat.flat && !flat.leans, `${v}: 2D shows the plugin's flat picture ${JSON.stringify(flat)}`);
      const flatPicture = await picture();
      const flatNotes = v === "subway" ? await tab.ev(`[...${D}.P.keys()]`) : null;
      const help = () => tab.ev(`(() => { const b = ${q(".vg-viewhelp")}; return !!b && !b.hidden && b.getClientRects().length > 0; })()`);
      const flatHelp = await help();
      await press("3d");
      const deep = await shown();
      ok(deep.lib && deep.view === v && !deep.leans && !deep.flat, `${v}: 3D shows a real 3D scene, not the leaning picture ${JSON.stringify(deep)}`);
      if (!deep.lib) continue;
      // the Subway's 3D is the flat map given depth: the same stations, each line on a level of its own
      if (v === "subway") {
        const got = await tab.ev(`(() => { const L = ${handle}.api.layout(); return { levels: new Set(L.lines.map(l => l.y)).size, lines: L.lines.length, names: L.lines.every(l => l.name && l.name !== "—"), stations: L.stations.map(s => s.id) }; })()`);
        ok(got.lines > 1 && got.levels === got.lines && got.names, `subway: each named line has its own level (${got.levels} levels, ${got.lines} lines)`);
        const drawn = new Set(flatNotes), lost = got.stations.filter(id => !drawn.has(id));
        ok(got.stations.length > 3 && !lost.length, `subway: its stations are the flat map's (${got.stations.length}, ${lost.length} not on the flat map)`);
      }
      // the 3D scene explains itself (its legend and Insights): the flat picture's help button would sit on that legend
      ok(!(await help()), `${v}: the flat picture's help button is not over the 3D scene`);
      const before = await tab.ev(`${handle}.turn()`);
      const [x, y] = await tab.ev(`(() => { const b = ${q(".vg-lib canvas")}.getBoundingClientRect(); return [b.left + b.width * 0.75, b.top + b.height * 0.75]; })()`);
      const over = await tab.ev(`!!(document.elementFromPoint(${x}, ${y}) || {}).closest?.(".vg-lib")`);
      ok(over, `${v}: the 3D scene is what the pointer is over`);
      await mouse("mousePressed", x, y); for (let i = 1; i <= 8; i++) await mouse("mouseMoved", x - i * 30, y); await mouse("mouseReleased", x - 240, y); await sleep(300);
      const after = await tab.ev(`${handle}.turn()`);
      ok(Math.abs(after.yaw - before.yaw) > 0.5, `${v}: a drag turns it (${before.yaw.toFixed(2)} to ${after.yaw.toFixed(2)})`);
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, v + "-3d.png"), Buffer.from(r.result.data, "base64")); }
      const deepPicture = await picture();
      ok(deepPicture && deepPicture !== flatPicture, `${v}: the saved image is of the 3D scene`);
      const stat = await tab.ev(`${handle}.stat()`);
      ok((await tab.ev(`${q(".vg-status")}.innerText`)).includes(stat), `${v}: the status is the 3D scene's: ${stat}`);
      // Time-lapse has no 3D scene of its own: it plays on the flat picture and the scene comes back after
      await tab.ev(`${q(".vg-maptime")}.click()`); await sleep(700);
      const playing = await shown();
      ok(!!(await tab.ev(`!!${D}.replay()`)) && !playing.lib && playing.flat, `${v}: Time-lapse is visible ${JSON.stringify(playing)}`);
      await tab.ev(`if (${D}.replay()) ${q(".vg-time-close")}.click()`); await sleep(900);
      ok((await shown()).view === v, `${v}: closing Time-lapse brings the 3D scene back`);
      // the scene's own Flat button is the same switch: the plugin goes to 2D with it
      if (FLAT.includes(v)) {
        const pressedFlat = await tab.ev(`(() => { const b = [...${q(".vg-lib")}.querySelectorAll("button")].find(x => x.textContent.trim() === "Flat"); if (b) b.click(); return !!b; })()`); await sleep(900);
        const after = await shown();
        ok(pressedFlat && !after.lib && after.flat && (await tab.ev(`${q('[data-dim="2d"]')}.getAttribute("aria-pressed")`)) === "true", `${v}: the scene's Flat button switches to 2D ${JSON.stringify({ pressedFlat, after })}`);
        await press("3d");
        const turnedAgain = await tab.ev(`${handle}.tilt()`);
        ok((await shown()).view === v && turnedAgain, `${v}: 3D again is lifted, not the flat dial`);
      }
      // leaving and coming back keeps 3D
      await tab.ev(`${D}.setView("2d")`); await sleep(900);
      ok(!(await shown()).lib, `${v}: the graph isn't under the 3D scene`);
      await tab.ev(`${D}.setView(${JSON.stringify(v)})`); await sleep(1500);
      ok((await shown()).view === v, `${v}: it comes back in 3D`);
      await press("2d");
      const back = await shown();
      ok(!back.lib && back.flat && !back.leans, `${v}: 2D gives the flat picture back ${JSON.stringify(back)}`);
      ok((await help()) === flatHelp, `${v}: and its help button, as before`);
      if (v === "foodweb") ok(flatHelp, `${v}: has a help button in 2D`);
      ok((await tab.ev(`[...${D}.P.values()].filter(p => p.a > 0).length`)) > 0, `${v}: the flat picture has notes to click again`);
    }
    // the Heat clock's dials are side by side in a wide pane and stacked in a tall one, also when the pane changes while it is open
    await tab.ev(`${D}.setView("clock")`); await sleep(900); await press("3d");
    const dials = () => tab.ev(`(() => { const h = ${handle}; return { stacked: h.api.vertical(), fits: h.fits(), lifted: h.tilt() }; })()`);
    for (const [w, h, stacked] of [[1200, 800, false], [400, 860, true], [1200, 800, false]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
      const got = await dials();
      ok(got.stacked === stacked && got.fits && got.lifted, `clock at ${w}x${h}: stacked ${stacked}, fits, still in 3D ${JSON.stringify(got)}`);
    }
    // left, resized while away, and opened again
    await tab.ev(`${D}.setView("2d")`); await sleep(700);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 400, height: 860, deviceScaleFactor: 1, mobile: false }); await sleep(900);
    await tab.ev(`${D}.setView("clock")`); await sleep(1500);
    ok((await dials()).stacked && (await dials()).fits, "clock opened again in a narrowed pane is stacked");

    const errs = await tab.ev("window.__errs");
    ok(!errs.length, "page errors: " + errs.join("; "));
  } catch (e) { fails.push(e.stack || e.message); }
  await tab.close();
  finish(fails, "Food web, Cyberpunk, Radar, Heat clock and Subway are really 3D: a drag turns them, 2D is the flat picture", "real 3D views");
})();
