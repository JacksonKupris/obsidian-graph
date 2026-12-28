#!/usr/bin/env node
// The graph and Cosmos are one entry each in the View box; the 2D / 3D switch beside it moves between their two pictures, the
// entry opens in whichever was last chosen, and a phone keeps the switch.
//   node tests/test_one_entry.js [--vault <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
async function run(name, mobile) {
  const tab = await openPage({ html: env.pageWith(mobile ? "mobile: true," : "", env.data()), mobile });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 60000)) throw new Error("the graph didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: mobile ? 360 : 1300, height: 800, deviceScaleFactor: 1, mobile });
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(e => e.remove())`); await sleep(400);
    const box = () => tab.ev(`(() => { const s = document.querySelector(".vg-viewsel"), d = document.querySelector(".vg-dimseg"), on = d.querySelector('[aria-pressed="true"]');
      return { view: ${D}.st.view, label: s.selectedOptions[0] ? s.selectedOptions[0].textContent : "", options: [...s.options].filter(o => !o.disabled || !o.hidden).map(o => o.value),
        names: [...s.options].map(o => o.textContent), dim: on ? on.dataset.dim : "", switch: d.getBoundingClientRect().width > 0 }; })()`);
    const pick = async v => { await tab.ev(`(s => { s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change")); })(document.querySelector(".vg-viewsel"))`); await sleep(1500); };
    const press = async d => { await tab.ev(`document.querySelector('.vg-dimseg [data-dim="${d}"]').click()`); await sleep(1800); };
    const start = await box();
    for (const gone of ["3d", "cosmos3d"]) ok(!start.options.includes(gone), `${name}: "${gone}" has no entry of its own`);
    for (const [key, deep, label] of [["2d", "3d", "Graph"], ["cosmos", "cosmos3d", "Cosmos"]]) {
      await pick(key);
      let b = await box();
      ok(b.names.filter(n => n.replace(/^✓ /, "").startsWith(label)).length >= 1 && !b.names.some(n => /3D$/.test(n)), `${name}: ${label} is named once, without a 3D twin`);
      ok(b.view === key && b.label === label && b.dim === "2d" && b.switch, `${name}: ${label} opens flat with the switch showing (${JSON.stringify([b.view, b.label, b.dim, b.switch])})`);
      await press("3d"); b = await box();
      ok(b.view === deep && b.label === label && b.dim === "3d" && b.switch, `${name}: 3D shows ${label} in depth under the same entry (${JSON.stringify([b.view, b.label, b.dim, b.switch])})`);
      await pick("weather"); await pick(key); b = await box();
      ok(b.view === deep && b.label === label, `${name}: ${label} opens in the 3D chosen last (${b.view})`);
      await press("2d"); b = await box();
      ok(b.view === key && b.dim === "2d", `${name}: 2D goes back to the flat ${label} (${b.view})`);
      await pick("weather"); await pick(key);
      ok((await box()).view === key, `${name}: and it opens flat again`);
    }
  } finally { await tab.close(); }
}
(async () => {
  await run("desktop", false);
  await run("phone", true);
  finish(fails, "one entry each for the graph and Cosmos, switched between 2D and 3D", "one entry fails");
})().catch(e => { console.log("FAIL - one entry: " + e.message); process.exit(1); });
