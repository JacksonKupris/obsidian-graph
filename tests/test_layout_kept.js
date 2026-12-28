#!/usr/bin/env node
// The 2D and 3D graphs keep their own layout: Cosmos lets go of the notes when you leave it, positions are saved with the
// people and unwritten-note layers on, topics come apart, and a settling layout is not drawn at every screen refresh.
//   node tests/test_layout_kept.js [--vault [dir]]        exit 0 = pass
const { sleep, checks, finish, openPage, settled } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
// share of notes whose nearest topic centre is their own topic's
const OWN = `(() => { const a = ${D}.active().filter(n => n.cluster >= 0), c = {};
  for (const n of a) { const q = c[n.cluster] || (c[n.cluster] = [0, 0, 0, 0]); q[0] += n.x; q[1] += n.y; q[2] += n.z; q[3]++; }
  const far = (n, q) => Math.hypot(n.x - q[0] / q[3], n.y - q[1] / q[3], n.z - q[2] / q[3]);
  return +(a.filter(n => Object.values(c).every(q => q[3] < 3 || far(n, c[n.cluster]) <= far(n, q))).length / a.length).toFixed(2); })()`;
(async () => {
  const { fails, ok } = checks();
  const tab = await openPage({ html: env.page() });
  const settle = async () => { if (!await settled(tab)) fails.push("the layout never stopped moving"); };
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`document.querySelectorAll('.vg-tour').forEach(x => x.remove()); document.hasFocus = () => true`);
    await tab.ev(`${D}.st.layers.people = true; ${D}.st.layers.wanted = true`);
    await tab.ev(`${D}.setView("2d")`); await settle();

    await tab.ev(`${D}.setView("cosmos")`); await sleep(1500);
    const held = await tab.ev(`${D}.nodes.filter(n => n.orb).length`);
    ok(held > 0, "Cosmos put no note in orbit, so letting go can't be checked");
    for (const view of ["3d", "2d"]) {
      await tab.ev(`${D}.setView("${view}")`); await sleep(1800); await settle();
      const left = await tab.ev(`${D}.nodes.filter(n => n.orb).length`);
      ok(left === 0, `${view} after Cosmos: ${left} notes are still held in orbit`);
    }

    await tab.ev(`Object.keys(${D}.layouts["2d"]).forEach(k => delete ${D}.layouts["2d"][k]); ${D}.reheat()`); await sleep(300); await settle();
    const saved = await tab.ev(`Object.keys(${D}.layouts["2d"]).length`);
    ok(saved > 0, "with the people and unwritten-note layers on, no position was saved");

    await tab.ev(`${D}.setView("3d")`); await sleep(1800); await tab.ev(`${D}.reheat()`); await settle();
    const own = await tab.ev(OWN);
    console.log(`  notes nearest their own topic: ${own}`);
    ok(own >= 0.9, `topics overlap: only ${own} of notes are nearest their own topic (needs 0.9)`);

    // a second of settling, counted as frames drawn
    const second = () => tab.ev(`(async () => { const P = CanvasRenderingContext2D.prototype, f = P.clearRect; let n = 0;
      P.clearRect = function (...a) { if (this.canvas.classList.contains("vg-cv")) n++; return f.apply(this, a); };
      ${D}.reheat(); await new Promise(r => setTimeout(r, 1000)); P.clearRect = f; return n; })()`);
    // a busy machine can draw fewer in one second, so a slow one is sampled again; none may pass the cap
    const seconds = [await second()];
    while (seconds.length < 3 && Math.max(...seconds) < 5) seconds.push(await second());
    console.log(`  frames drawn in a second of settling: ${seconds.join(", ")}`);
    ok(Math.max(...seconds) >= 5 && Math.max(...seconds) <= 36, `a settling layout drew ${seconds.join(", ")} frames in a second (30 is the rate for a view nobody is moving)`);

    // once settled, nothing is drawn and no frame is asked for, in front or behind another program
    for (const view of ["2d", "3d"]) {
      await tab.ev(`${D}.setView("${view}")`); await sleep(1800); await settle(); await sleep(1500);
      for (const front of [true, false]) {
        const turns = await tab.ev(`(async () => { document.hasFocus = () => ${front}; const raf = window.requestAnimationFrame; let n = 0;
          window.requestAnimationFrame = f => { n++; return raf.call(window, f); };
          await new Promise(r => setTimeout(r, 1000)); window.requestAnimationFrame = raf; return n; })()`);
        ok(turns <= 2, `${view} at rest${front ? "" : ", behind another program"}: ${turns} frames asked for in a second`);
      }
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "2D and 3D keep their own layout, topics come apart, and settling is paced", "layout kept");
})();
