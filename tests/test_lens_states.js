#!/usr/bin/env node
// A lens state found on the real vault (audit:views, named and next), at desktop and phone size:
//   - A lens that takes a while to load said "Loading…" with nothing to press. It now names the lens and offers the way back.
//   node tests/test_lens_states.js [--vault [dir]]        exit 0 = pass
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env"), { VGRules: R } = env.notes();


const look = async mobile => {
  const tab = await openPage({ html: env.pageWith("", env.data()), mobile });
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
    // a slow lens: its loading state names it and has a button that goes back to the graph
    const had = await tab.ev(`(() => { const L = window.vaultGraph._debug.lensDefs(); L.flowlens.__load = L.flowlens.load; L.flowlens.load = () => new Promise(() => {}); return typeof L.flowlens.__load; })()`);
    assert.strictEqual(had, "function", "the Work in progress report must have a load() to hold open");
    await tab.ev(`window.vaultGraph._debug.openView("lens:flowlens")`); await sleep(500);
    const state = await tab.ev(`(() => { const e = document.querySelector(".vg-lens-body .vg-empty"), b = document.querySelector(".vg-lens-body .vg-empty-next button"); return e && { text: e.textContent, btn: b ? b.textContent.trim() : null }; })()`);
    assert.ok(state && /Loading Work in progress/.test(state.text), "the loading state names the lens: " + JSON.stringify(state));
    assert.ok(state.btn, "the loading state has a button");
    await tab.ev(`document.querySelector(".vg-lens-body .vg-empty-next button").click()`); await sleep(400);
    assert.strictEqual(await tab.ev(`document.querySelector(".vg-lens").hidden`), true, "its button goes back to the graph");
    await tab.ev(`(() => { const L = window.vaultGraph._debug.lensDefs(); L.flowlens.load = L.flowlens.__load; })()`);
    // on a phone the side panel is a drawer: the topics card switches its tab, so the drawer has to stay open to show it
    if (mobile) {
      await tab.ev(`(() => { const r = document.querySelector(".vg-root"); r.classList.add("vg-side-open"); window.vaultGraph._debug.setTab && window.vaultGraph._debug.setTab("insights"); })()`);
      const card = await tab.ev(`(() => { const b = document.querySelector('.vg-panel [data-stat="topics"]'); if (!b) return null; b.click(); const r = document.querySelector(".vg-root"), t = document.querySelector('.vg-tab[aria-selected="true"]'); return { open: r.classList.contains("vg-side-open"), tab: t && t.dataset.tab }; })()`);
      assert.ok(card, "the Insights panel must have a topics card");
      assert.deepStrictEqual(card, { open: true, tab: "clusters" }, "the topics card shows the Topics tab, in a drawer that is still open");
    }
  } finally { try { await tab.close(); } catch (e) { /* page already gone */ } }
};
(async () => {
  await look(false); await look(true);
  console.log("ok - a loading lens names itself and offers the way back, at desktop and phone size");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
