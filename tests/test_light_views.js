#!/usr/bin/env node
// What the plugin lights (a search's matches, a Find and replace scan's, a chain of links) glows in the view that is open,
// all of the matches and not only the ones the search lists. The Cas9 view it replaced is out of the menu, and its saved
// name opens the map.
//   node tests/test_light_views.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const { fails, ok } = checks(), D = "window.vaultGraph._debug";
  const tab = await openPage({ html: env.pageWith(`guideScan: async g => { const s = VGScience.guideSurvey(g); for (const [p, t] of window.__guideNotes) s.add(p, t); return s.done(); },`) });
  const drawn = async () => { await tab.ev(`${D}.drawNow()`); await sleep(400); };
  // the glows in the library's picture, by note, and whether the rest is dimmed
  const lit = () => tab.ev(`[...document.querySelectorAll(".vg-lib .vgv-lit")].filter(e => e.style.display !== "none").map(e => e.dataset.note)`);
  const dim = () => tab.ev(`document.querySelector(".vg-lib canvas").style.filter`);
  const out = async what => { ok((await lit()).length === 0 && (await dim()) === "", `${what}: the lights are out (${(await lit()).length}, "${await dim()}")`); };
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`window.__errs = []; addEventListener("error", e => __errs.push(String(e.message)))`);
    const all = await tab.ev(`${D}.allViews()`);
    ok(all.length > 10 && !all.some(v => v.name === "Cas9"), "Cas9 is out of the view menu");
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove()); ${D}.setView("cas9")`); await sleep(400);
    ok((await tab.ev(`${D}.st.view`)) === "2d", `a saved Cas9 view opens the map (${await tab.ev(`${D}.st.view`)})`);

    await tab.ev(`${D}.setView("neural")`);
    if (!await tab.waitFor(`document.querySelector(".vg-lib canvas") ? 1 : 0`, 15000)) throw new Error("the library's view didn't mount");
    await drawn(); await out("before a search");
    // a search for a letter most names hold, so that there are more matches than the list shows
    const q = "e";
    const want = await tab.ev(`${D}.nodes.filter(x => !x.ghost && !x.person && (x.folder + "/" + x.name).toLowerCase().includes(${JSON.stringify(q)})).map(x => x.id)`);
    ok(want.length > 40, `the sample vault has more matches than the search lists (${want.length} for "${q}")`);
    await tab.ev(`(() => { document.querySelector(".vg-searchbtn").click(); const i = document.querySelector(".vg-pq"); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event("input")); document.querySelector(".vg-pal-all").click(); })()`);
    await drawn();
    const picked = await tab.ev(`[...${D}.st.highlight || []]`), missed = want.filter(id => !picked.includes(id));
    ok(!missed.length, `Highlight all takes every match, not the 40 listed (${picked.length}; missed ${missed.length} of ${want.length})`);
    const glow = await lit();
    ok(glow.length > 4 && glow.every(id => picked.includes(id)), `the matches glow in the open view and nothing else does (${glow.length})`);
    ok(/brightness/.test(await dim()), "the rest is dimmed");
    ok((await tab.ev(`${D}.st.view`)) === "neural", "the search stays in the view");
    ok(new RegExp(q).test(await tab.ev(`document.querySelector(".vg-status").textContent`)), "the status line says what is lit");
    // carried to another view
    await tab.ev(`${D}.setView("cosmos3d")`); await sleep(900); await drawn();
    ok((await lit()).length > 4, `and in the next view opened (${(await lit()).length})`);
    await tab.ev(`document.querySelector(".vg-status [data-clear]").click()`); await drawn(); await out("after Clear");
    await tab.ev(`${D}.setView("neural")`); await sleep(900); await drawn(); await out("back in the first view");

    // a Find and replace scan, shown from its report
    const said = await tab.ev(`(() => { const ids = ${D}.nodes.filter(x => !x.ghost && !x.person).map(x => x.id).filter((_, i) => i % 9 === 4); window.__guideNotes = ids.map(id => [id, "the fleet word"]); return ids; })()`);
    await tab.ev(`${D}.openLens("guide")`); await sleep(300);
    await tab.ev(`(() => { const f = document.querySelector(".vg-guide"); f.querySelector('[data-guide="seq"]').value = "fleet"; f.requestSubmit(); })()`); await sleep(700);
    ok((await tab.ev(`!!document.querySelector('[data-guide-show="hits"]')`)) && !(await tab.ev(`!!document.querySelector('[data-toview="cas9"]')`)), "the report offers to show its matches, and no Cas9 model");
    await tab.ev(`document.querySelector('[data-guide-show="hits"]').click()`); await sleep(300); await tab.ev(`${D}.closeLens()`); await sleep(200); await drawn();
    const hits = await lit();
    ok(hits.length > 0 && hits.every(id => said.includes(id)), `a scan's matches glow in the view (${hits.length} of ${said.length})`);
    await tab.ev(`${D}.clearHighlight()`); await drawn(); await out("after the scan is cleared");

    // a chain of links
    const pair = await tab.ev(`(() => { const a = ${D}.nodes.find(x => x.outlinks > 2 && !x.ghost && !x.person), b = ${D}.nodes.find(x => x.id !== a.id && x.inlinks > 2 && !x.ghost && !x.person); return [a.id, b.id]; })()`);
    await tab.ev(`${D}.findPath(${JSON.stringify(pair[0])}, ${JSON.stringify(pair[1])})`); await sleep(600); await drawn();
    const chain = await tab.ev(`${D}.st.path ? ${D}.st.path.ids : []`), on = await lit();
    ok(chain.length > 1 && on.length > 0 && on.every(id => chain.includes(id)), `a chain of links glows (${on.length} of ${chain.length})`);
    await tab.ev(`document.querySelector(".vg-pexit").click()`); await drawn(); await out("after the chain is cleared");
    const errs = await tab.ev("window.__errs"); ok(!errs.length, "page errors: " + errs.join("; "));
  } catch (e) { fails.push(String(e.stack || e)); }
  await tab.close();
  finish(fails, "a search, a scan and a chain of links light the open view; every match, not only the listed ones; Cas9 gone", "light views");
})();
