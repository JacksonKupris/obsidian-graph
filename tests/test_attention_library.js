#!/usr/bin/env node
// The attention ring reaches the views the graphs library draws (slime mould, load paths, normal modes, light cones): the
// plugin hands the flagged notes to the library (handle.mark), which adds one legend item and, once the marked-notes button is pressed, rings them. The Show switch
// (Display tab, "Needs attention") is the same one the plugin's own views use, so turning it off clears these too.
const assert = require("assert");
const { sleep, openPage } = require("./kit");
const env = require("./env");
const rings = `[...document.querySelectorAll(".vg-lib .vgv-rings > div")].filter(e => e.style.display !== "none" && e.style.width).length`;
const legend = `[...document.querySelectorAll(".vg-lib .vgv-mark")].length`;
const button = `[...document.querySelectorAll(".vg-lib button")].find(b => / (marked|to fix)$/.test(b.textContent.trim()))`;
(async () => {
  // some notes with two faults that share one remedy (nothing links here, links nowhere: both Link to…)
  const data = env.data();
  for (const n of data.nodes.filter(n => !n.moc && !n.ghost && !n.person)) { n.inlinks = 0; n.outlinks = 0; }
  const tab = await openPage({ html: env.pageWith("linkNotes: async () => {}, addToMap: async () => {}, openNote() {},", data) });
  try {
    assert.ok(await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000), "the graph must mount");
    await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
    const flagged = await tab.ev(`window.vaultGraph._debug.attention().length`);
    assert.ok(flagged > 0, "the sample vault must have flagged notes");
    const seen = [];
    for (const view of ["slime", "loadpaths", "modes", "cones"]) {
      await tab.ev(`window.vaultGraph._debug.openView(${JSON.stringify(view)})`); assert.ok(await tab.waitFor(`${button} ? 1 : 0`, 30000), view + ": a button offers the flagged notes"); await sleep(1200);   // a slow computer takes longer to draw the first frame; then let the view settle
      assert.strictEqual(await tab.ev(rings), 0, view + ": no ring until asked");
      await tab.ev(`${button}.click()`); await tab.waitFor(`${rings} > 0 ? 1 : 0`, 30000); await sleep(600);
      const n = await tab.ev(rings);
      assert.ok(n > 0, view + ": flagged notes must be ringed by the library (saw " + n + " of " + flagged + " flagged)");
      assert.strictEqual(await tab.ev(legend), 1, view + ": one legend item explains the ring");
      // each ring sits on its note in the real layout (the overlay sits below the toolbar): the library's own pick at its centre names a flagged note
      const off = await tab.ev(`(() => { const flagged = new Set(window.vaultGraph._debug.attention().map(x => x.id)), h = window.vaultGraph._debug.scenes()[${JSON.stringify(view)}].api.handle(); let off = 0, n = 0;
        for (const e of document.querySelectorAll(".vg-lib .vgv-rings > div")) { if (e.style.display === "none" || !e.style.width) continue; const r = e.getBoundingClientRect(), k = h.keyAt(r.left + r.width / 2, r.top + r.height / 2); n++; if (!(k && flagged.has(k.id))) off++; } return { n, off }; })()`);
      assert.ok(off.off <= Math.ceil(off.n * 0.1), view + ": rings must sit on their notes (" + off.off + " of " + off.n + " are off)");
      seen.push(view + " " + n);
    }
    // two faults can have one remedy (nothing links here, links nowhere: Link to…): the list offers it once
    const list = await tab.ev(`(() => {
      const rows = [...document.querySelectorAll(".vg-lib button")].filter(b => b.textContent === "Open").map(b => [...b.parentElement.querySelectorAll("button")].map(x => x.textContent));
      return { rows: rows.length, twice: rows.filter(r => new Set(r).size !== r.length).slice(0, 3), linking: rows.filter(r => r.includes("Link to…")).length }; })()`);
    assert.ok(list.rows > 0, "the list must be open with its rows");
    assert.ok(list.linking > 0, "some listed note offers Link to…");
    assert.deepStrictEqual(list.twice, [], "no row offers the same action twice");
    await tab.ev(`(() => { const cb = document.querySelector(".vg-l-attention"); cb.checked = false; cb.dispatchEvent(new Event("change", { bubbles: true })); })()`); await sleep(900);
    assert.strictEqual(await tab.ev(rings), 0, "with the switch off the library draws no ring");
    assert.strictEqual(await tab.ev(legend), 0, "and drops the legend item");
    console.log("ok - the attention ring reaches the library views (" + seen.join(", ") + "), and the switch clears it");
  } finally { try { await tab.close(); } catch (e) { /* page already gone */ } }
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
