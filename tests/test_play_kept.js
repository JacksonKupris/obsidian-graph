// Pause is kept for each moving view: going to another view and back finds it still paused.
//   node tests/test_play_kept.js
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
(async () => {
  const { fails, ok } = checks(), tab = await openPage({ html: env.pageWith("", env.data()) });
  const open = async v => { await tab.ev(`window.vaultGraph._debug.openView("${v}")`); await tab.waitFor(`[...document.querySelectorAll(".vg-lib .vgv-controls button")].some(b => /^(Pause|Play)$/.test(b.textContent)) ? 1 : 0`, 15000); await sleep(300); };
  const labels = () => tab.ev(`[...document.querySelectorAll(".vg-lib .vgv-controls button")].map(b => b.textContent)`);
  const press = async t => ok(await tab.ev(`(() => { const b = [...document.querySelectorAll(".vg-lib .vgv-controls button")].find(b => b.title === ${JSON.stringify(t)}); if (b) b.click(); return !!b; })()`), `"${t}" is there to press`);
  try {
    await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000);
    await open("atom"); await press("Hold the picture still");
    let l = await labels(); ok(l.includes("Play"), "Atom is paused: " + l.join(" | "));
    await open("reactor"); l = await labels(); ok(l.includes("Pause"), "another view has its own: " + l.join(" | "));
    await open("atom"); l = await labels(); ok(l.includes("Play"), "back in Atom, still paused: " + l.join(" | "));
  } catch (e) { fails.push("the test itself failed: " + e.message); }
  finally { await tab.close(); }
  finish(fails, "Pause is kept for each view");
})();
