#!/usr/bin/env node
// Every view says what it shows: a hint in the registry, and a legend on screen for each canvas view (survivors,
// triage and wikirace had none once). Reads the real page, one view at a time, so a new view without a legend fails here.
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    const D = "window.vaultGraph._debug";
    const views = await tab.ev(`${D}.allViews()`);
    assert.ok(views.length >= 30, "the registry must list the views (saw " + views.length + ")");
    const noHint = views.filter(v => !v.hint || v.hint.length < 9).map(v => v.key);
    assert.deepStrictEqual(noHint, [], "views with no hint: " + noHint);
    const bare = [], vague = []; let checked = 0;
    for (const v of views.filter(v => v.kind !== "lens")) {
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove()); ${D}.setView(${JSON.stringify(v.key)})`); await sleep(await tab.ev(`!!(${D}.scenes()[${JSON.stringify(v.key)}] || {}).lib`) ? 1900 : 500);
      await tab.ev(`${D}.drawNow && ${D}.drawNow()`); await sleep(100);
      // the key a person sees: a library view brings its own and the plugin's is hidden behind it; "needs attention" alone explains no picture
      const text = await tab.ev(`(() => { const own = document.querySelector(".vg-lib:not([hidden]) .vgv-legend"); return own ? [...own.children].filter(e => !e.classList.contains("vgv-mark")).map(e => e.textContent).join(" ").trim() : ((document.querySelector(".vg-legend") || {}).textContent || "").trim(); })()`);
      checked++; if (!text) bare.push(v.key);
      // the plugin's own keys read "what you see = what it means" too (the library's are held to it by views/tests/test_goals.js); a key to press names itself
      vague.push(...await tab.ev(`document.querySelector(".vg-lib:not([hidden]) .vgv-legend") ? [] : [...document.querySelectorAll(".vg-legend > .vg-lg-item")].filter(e => !e.querySelector("b:not([style])") && !/ ?= /.test(e.textContent)).map(e => ${JSON.stringify(v.key)} + ": " + e.textContent.trim())`));
    }
    assert.ok(checked > 20, "the canvas views must have been opened (checked " + checked + ")");
    assert.deepStrictEqual(bare, [], "canvas views with an empty legend: " + bare);
    assert.deepStrictEqual(vague, [], "key entries that don't say what the mark means: " + vague);
    console.log(`ok - every view has a hint and all ${checked} canvas views show a legend`);
  } finally { try { await tab.close(); } catch (e) { /* page already gone */ } }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
