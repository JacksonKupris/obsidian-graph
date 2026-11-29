#!/usr/bin/env node
// The 3D graph has depth, however it was reached: from the 2D graph, from a saved layout that is flat (a thin slab when
// turned), from a saved state that opens in 3D, and in a small pane that opens straight into it. A saved layout that
// already has depth is left exactly where it was.
//   node tests/test_3d_depth.js [--vault [dir]]        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
// depth against the narrower of width and height, each taken over the middle 90% of notes so strays don't count
const DEPTH = `(() => { const a = ${D}.active(); const span = k => { const v = a.map(n => n[k]).sort((p, q) => p - q); return v[Math.floor(v.length * 0.95)] - v[Math.floor(v.length * 0.05)]; };
  return +(span("z") / Math.max(1, Math.min(span("x"), span("y")))).toFixed(2); })()`;
const MIN = 0.55;
(async () => {
  const { fails, ok } = checks();
  let tab = await openPage({ html: env.page() });
  const settle = async () => {
    for (let i = 0; i < 150; i++) { await sleep(200); if (await tab.ev(`${D}.alpha() <= 0.005`)) return; }
    fails.push("the layout never stopped moving");
  };
  const mounted = async () => {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`document.querySelectorAll('.vg-tour').forEach(x => x.remove())`);
  };
  const deep = async what => { const r = await tab.ev(DEPTH); ok(r >= MIN, `${what}: the 3D graph is ${r} as deep as it is narrow (needs ${MIN})`); console.log(`  ${what}: depth ${r}`); };
  const flatten = `(() => { const L = ${D}.layouts["3d"]; Object.keys(L).forEach(k => delete L[k]); ${D}.nodes.forEach((n, i) => L[n.id] = [Math.round(n.x * 10) / 10, Math.round(n.y * 10) / 10, (i % 7) - 3]); })()`;
  try {
    await mounted();
    await tab.ev(`${D}.setView("2d")`); await settle();
    await tab.ev(`${D}.setView("3d")`); await sleep(300); await settle(); await deep("first switch from 2D");

    // the layers that keep positions from being saved (people, unwritten notes) don't keep a flat one in place
    await tab.ev(`${D}.setView("2d")`); await settle(); await tab.ev(flatten);
    await tab.ev(`${D}.st.layers.people = true; ${D}.st.layers.wanted = true`);
    await tab.ev(`${D}.setView("3d")`); await sleep(1800); await settle(); await deep("a flat saved layout, from 2D");
    await tab.ev(`${D}.setView("2d")`); await settle();
    await tab.ev(`${D}.setView("3d")`); await sleep(1800); await settle(); await deep("the same, a second time");

    // the same flat layout coming from a scene (the morph path)
    await tab.ev(`${D}.setView("foodweb")`); await sleep(1500); await tab.ev(flatten);
    await tab.ev(`${D}.setView("3d")`); await sleep(1800); await settle(); await deep("a flat saved layout, from the Food web");

    // a saved layout with depth is applied as it is: read in the same turn as the switch, before the springs move anything
    await tab.ev(`${D}.setView("2d")`); await settle();
    const off = await tab.ev(`(() => { const L = ${D}.layouts["3d"]; Object.keys(L).forEach(k => delete L[k]);
      ${D}.nodes.forEach((n, i) => L[n.id] = [(i % 41) * 10 - 200, (i % 37) * 10 - 180, (i % 31) * 10 - 150]);
      const want = JSON.parse(JSON.stringify(L)); ${D}.setView("3d");
      return ${D}.nodes.filter(n => Math.hypot(n.x - want[n.id][0], n.y - want[n.id][1], n.z - want[n.id][2]) > 0.01).length; })()`);
    ok(off === 0, `a saved layout with depth was changed: ${off} notes moved`);

    // opened in 3D from a saved state whose layout is flat
    const saved = await tab.ev(`(() => { const L = {}; ${D}.nodes.forEach(n => L[n.id] = [Math.round(n.x), Math.round(n.y), 0]); return L; })()`);
    const html = env.page().replace("<script>", () => `<script>localStorage.setItem("vault-graph:" + ${env.inlineJson(env.data().vault)}, ${env.inlineJson(JSON.stringify({ v: 1, layouts: { "2d": {}, "3d": saved }, view: { view: "3d", three: true }, toured: true }))});</script><script>`);
    await tab.close(); tab = await openPage({ html });
    await mounted(); ok(await tab.ev(`${D}.st.view`) === "3d", "the saved state didn't open in 3D"); await settle(); await deep("opened on a flat saved layout");

    // a small pane that opens straight into 3D, with no layout to borrow
    const own = env.pageWith(`compact: true, initialView: "3d",`), pane = own.replace(/\n  store: \{[\s\S]*?\n  \},/, "");
    if (pane === own) throw new Error("couldn't take the saved state out of the page's mount");
    await tab.close(); tab = await openPage({ html: pane });
    await mounted(); ok(await tab.ev(`${D}.st.view`) === "3d", "the small pane didn't open in 3D"); await settle(); await deep("a small pane opening in 3D");
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "the 3D graph has depth from every way in, and a saved 3D layout with depth stays put", "3D depth");
})();
