#!/usr/bin/env node
// The View box in the toolbar names the open view in full, for every view, and the toolbar still fits its pane:
//   desktop, 1100 px wide with the side panel open ("What a wrong note…" was cut off and Tools and Zoom ran past the pane)
//   phone, 360 and 390 px (picture views such as City, Slime mould and Genome fold were cut to "Slime m"; persona round 2 found
//   the same for reports: "Attenti", "Topic r").
// On a phone the status line under the toolbar is read in full too (the Atom's and the Reactor's ended mid-word at 360 px).
// The box's tooltip names the view in full as well. A wide font stands in for CI's wider Linux fonts.
//   node tests/test_view_box_fit.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok } = checks();
const D = "window.vaultGraph._debug";
const measure = `(() => { const s = document.querySelector(".vg-viewsel"), cs = getComputedStyle(s), c = document.createElement("canvas").getContext("2d"); c.font = cs.fontSize + " " + cs.fontFamily;
  const o = s.options[s.selectedIndex], label = o ? o.text : "", need = c.measureText(label).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + (cs.appearance === "none" ? 0 : 18);   // the browser's own arrow; ours is drawn inside the padding
  const bar = document.querySelector(".vg-toolbar"), br = bar.getBoundingClientRect(), W = document.querySelector(".vg-root").getBoundingClientRect().right;
  const past = [...bar.children].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > Math.min(br.right, W) + 1); }).map(e => String(e.className).split(" ").slice(0, 2).join("."));
  const st = document.querySelector(".vg-status"), sr = st.getBoundingClientRect(), goal = document.querySelector(".vg-lib .vgv-line"), gr = goal && goal.getBoundingClientRect();
  const cut = sr.width > 0 && (st.scrollWidth > st.clientWidth + 1 || st.scrollHeight > st.clientHeight + 1), onGoal = !!gr && gr.width > 0 && sr.width > 0 && sr.bottom > gr.top + 1 && sr.top < gr.bottom - 1 && sr.right > gr.left + 1 && sr.left < gr.right - 1;
  return { status: st.textContent, says: !!gr && gr.width > 0, cut, onGoal, label, title: s.title, need: Math.round(need), have: Math.round(s.getBoundingClientRect().width), past, over: bar.scrollWidth > bar.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth }; })()`;
async function run(name, mobile, widths) {
  const tab = await openPage({ html: env.pageWith(mobile ? "mobile: true," : "", env.data()), mobile });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`(() => { const st = document.createElement("style"); st.textContent = "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }"; document.head.appendChild(st); })()`);
    const views = await tab.ev(`${D}.allViews().filter(v => !v.hidden).map(v => ({ key: v.key, name: { "3d": "Graph", cosmos3d: "Cosmos" }[v.key] || v.name }))`);   // a depth picture is listed under its flat one
    ok(views.length >= 30, `${name}: the graph lists its views (${views.length})`);
    let said = 0;   // views whose line was there to be covered
    for (const width of widths) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile }); await sleep(500);
      await tab.ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(e => e.remove())`);
      // the real vault shows the Next pill; the sample page doesn't, so show it as it is there
      await tab.ev(`(() => { const n = document.querySelector(".vg-nextbtn"); n.hidden = false; n.querySelector("b").textContent = "3"; })()`);
      for (const v of views) {
        await tab.ev(`${D}.openView(${JSON.stringify(v.key)})`); await sleep(v.key.startsWith("lens:") ? 250 : 700);
        const r = await tab.ev(measure);
        ok(r.have >= r.need, `${name} ${width}px, ${v.key}: the View box is ${r.have}px but "${r.label}" needs ${r.need}px`);
        ok(r.title.includes(v.name), `${name} ${width}px, ${v.key}: the View box's tooltip names "${v.name}" (it says "${r.title}")`);
        if (r.says) said++;
        if (mobile) ok(!r.cut, `${name} ${width}px, ${v.key}: the status line is cut off ("${r.status}")`);
        if (mobile) ok(!r.onGoal, `${name} ${width}px, ${v.key}: the status line covers what the view is for ("${r.status}")`);
        ok(!r.over && !r.past.length, `${name} ${width}px, ${v.key}: the toolbar runs past its pane (${JSON.stringify(r)})`);
      }
    }
    ok(said > 10, `${name}: too few views showed what they are for (${said})`);
  } catch (e) { fails.push(`${name} crashed: ${e.message}`); }
  await tab.close();
}
(async () => {
  await run("desktop", false, [1100, 1300]);
  await run("phone", true, [360, 390]);
  finish(fails, "the View box names every view in full, and the toolbar fits, on desktop and phone");
})();
