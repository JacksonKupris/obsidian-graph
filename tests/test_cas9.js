#!/usr/bin/env node
// Cas9 in the plugin: it is in the view menu, a Find and replace scan reaches the library's view as the same matches,
// a real click on a match selects that note, Escape comes back, a scan that finds nothing says so, and it draws in 2D and 3D.
// What the view itself draws and does is tested with it: views/tests/test_cas9.js.
//   node tests/test_cas9.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const { fails, ok } = checks(), D = "window.vaultGraph._debug", A = `${D}.scenes().cas9.api`, V = `${A}.handle()`;
  const tab = await openPage({ html: env.pageWith(`guideScan: async g => { const s = VGScience.guideSurvey(g); for (const [p, t] of window.__guideNotes) s.add(p, t); return s.done(); },`) });
  const drawn = async () => { await tab.ev(`${D}.drawNow()`); await sleep(400); };
  const scan = async word => {
    await tab.ev(`${D}.openLens("guide")`); await sleep(300);
    await tab.ev(`(() => { const f = document.querySelector(".vg-guide"); f.querySelector('[data-guide="seq"]').value = ${JSON.stringify(word)}; f.querySelector('[data-guide="mismatches"]').value = "1"; f.requestSubmit(); })()`); await sleep(600);
    await tab.ev(`${D}.closeLens()`); await sleep(200); await drawn();
  };
  const sites = () => tab.ev(`${V}.api.layout().sites.map(s => s.id || s)`), stat = () => tab.ev(`${V}.stat()`);
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    ok((await tab.ev(`${D}.allViews()`)).filter(v => v.name === "Cas9" && v.menu === "see").length === 1, "Cas9 is in the view menu once");
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove()); ${D}.setView("cas9")`);
    if (!await tab.waitFor(`${V} ? 1 : 0`, 15000)) throw new Error("the library's Cas9 didn't mount");
    await drawn();
    ok(/no words yet/.test(await stat()), `before a scan it says there are no words yet: ${await stat()}`);
    ok((await tab.ev(`${A}.scanForViews(null)`)) === null, "before a scan there is nothing to hand over");
    // every ninth note says the word, two say nearly it
    const ids = await tab.ev(`(() => { const ids = ${V}.api.layout().all.map(n => n.id || n); window.__guideNotes = ids.map((id, i) => [id, i % 9 === 4 ? "the fleet word" : i === 7 || i === 30 ? "a fleat" : "nothing"]); return ids; })()`);
    const want = ids.filter((_, i) => i % 9 === 4); ok(want.length > 3, `enough notes on the strand to scan (${ids.length})`);
    await scan("fleet");
    ok(JSON.stringify([...await sites()].sort()) === JSON.stringify([...want].sort()), `the cut sites are the ${want.length} notes that say the word (got ${(await sites()).length})`);
    ok(/fleet/.test(await stat()), `the stat line names what was searched for: ${await stat()}`);
    // a real click on a match
    const hit = await tab.ev(`(() => { const h = ${V}, S = new Set(${JSON.stringify(want)}); for (let y = 90; y < innerHeight - 90; y += 5) for (let x = 40; x < innerWidth - 40; x += 5) { const k = h.keyAt(x, y); if (k && S.has(k.id) && (document.elementFromPoint(x, y) || {}).tagName === "CANVAS") return { id: k.id, x, y }; } return null; })()`);
    ok(!!hit, "a match is on screen to click");
    if (hit) {
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) { await tab.send("Input.dispatchMouseEvent", { type, x: hit.x, y: hit.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 }); await sleep(60); }
      await sleep(400);
      ok((await tab.ev(`${D}.st.selected`)) === hit.id, `a click on a match selects its note (${await tab.ev(`${D}.st.selected`)})`);
      await tab.ev(`document.querySelector(".vg-root").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await sleep(300);
      ok((await tab.ev(`${D}.st.selected`)) == null && (await tab.ev(`${D}.st.view`)) === "cas9", "Escape lets the note go and stays in the view");
    }
    await scan("zzqqxx"); ok((await sites()).length === 0 && /no match/.test(await stat()), `a scan that finds nothing says so: ${await stat()}`);
    for (const dim of ["2d", "3d"]) { await tab.ev(`${D}.setDim("${dim}")`); await sleep(900); ok((await tab.ev(`${V}.api.drew().atoms`)) > 1000, `the molecule is drawn in ${dim}`); }
    const errs = await tab.ev("window.__errs"); ok(!errs.length, "page errors: " + errs.join("; "));
  } catch (e) { fails.push(String(e.stack || e)); }
  await tab.close();
  finish(fails, "Cas9: in the menu once, a scan's matches are its cut sites, a click selects, Escape returns, nothing found is said, 2D and 3D", "cas9");
})();
