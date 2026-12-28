#!/usr/bin/env node
// Neural: in 3D the picture is the graphs library's brain, built from the notes showing; notes picked out light in it. 2D and a
// time-lapse are the plugin's own drawing, and going back brings the library's brain back.
//   node tests/test_neural_library.js        exit 0 = pass
const { sleep, checks, finish, openPage } = require("./kit"), env = require("./env");
const { fails, ok: check } = checks();
const D = "window.vaultGraph._debug";
(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  // which brain is on screen: "library", "plugin", or "both" / "none" when something is wrong
  const up = () => tab.ev(`(() => { const h = document.querySelector(".vg-lib"), lib = !!h && !h.hidden && !!h.querySelector("canvas"), own = getComputedStyle(document.querySelector("canvas.vg-cv")).visibility !== "hidden"; return lib && own ? "both" : lib ? "library" : own ? "plugin" : "none"; })()`);
  const is = async (want, when) => { let got; for (let i = 0; i < 30; i++) { got = await up(); if (got === want) break; await sleep(200); } check(got === want, `${when}: the ${got} brain is up, wanted ${want}`); };
  const press = sel => tab.ev(`(b => { b.click(); return 1; })(document.querySelector(${JSON.stringify(sel)}))`);
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await sleep(1500);
    await tab.ev(`${D}.openView("neural")`);
    await is("library", "opened");
    // the top of the library view follows the strip with no empty band, at both sizes
    for (const [w, h] of [[1280, 800], [820, 700], [360, 740]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
      const at = await tab.ev(`(() => { const box = e => { const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom }; }, one = q => box(document.querySelector(q));
        return { strip: one(".vg-today"), line: one(".vg-lib .vgv-head"), own: [...document.querySelectorAll(".vg-lib .vgv-controls button")].map(box).filter(b => b.r > b.l) }; })()`);
      check(at.own.length > 0, `${w}px: the library's buttons are up (${at.own.length})`);
      const gap = at.line.t - at.strip.b; check(gap >= 0 && gap <= 30, `${w}px: ${Math.round(gap)}px between the strip and the top of the view`);
    }
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(600);
    const was = await tab.ev(`(document.querySelector(".vg-status") || {}).textContent || ""`);
    check(/lobe topic/.test(was), `the count line reads the library's brain: "${was}"`);
    // notes picked out stay in the library's brain, lit: several picked, a traced path, a highlight and an overlay
    const lit = () => tab.ev(`(s => s && s.slice().sort())(${D}.library().handle().api.lit())`), three = await tab.ev(`${D}.active().filter(n => !n.person && !n.ghost && !n.moc).slice(0, 3).map(n => n.id).sort()`);
    const after = async (set, want, when) => { await tab.ev(`(${set}, ${D}.drawNow(), 1)`); await is("library", when); const got = await lit(); check(JSON.stringify(got) === JSON.stringify(want), `${when}: lit ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
    const ids3 = JSON.stringify(three);
    await after(`${D}.st.multi = new Set(${ids3})`, three, "notes picked");
    await after(`${D}.st.multi = null`, null, "pick cleared");
    await after(`${D}.st.path = { ids: ${ids3}, set: new Set(${ids3}) }`, three, "a path traced");
    await after(`${D}.st.path = null, ${D}.st.highlight = new Set(${ids3})`, three, "a list highlighted");
    await after(`${D}.st.highlight = null`, null, "highlight cleared");
    const on = await tab.ev(`(k => (${D}.st.overlays.add(k), ${D}.drawNow(), k))("orphans")`); await is("library", "an overlay on");
    const orphans = await tab.ev(`${D}.active().filter(n => !n.person && !n.ghost && !n.moc && n.inlinks === 0).map(n => n.id).sort()`), shown = await lit();
    check(orphans.length > 0 && !!shown && orphans.every(id => shown.includes(id)) && shown.length < (await tab.ev(`${D}.active().length`)), `the ${on} overlay lights its notes: ${JSON.stringify(shown)}, orphans ${JSON.stringify(orphans)}`);
    await after(`${D}.st.overlays.clear()`, null, "overlay off");
    // a time-lapse plays in the library's brain: the same picture, leaving out the notes not there yet
    { const drawn = () => tab.ev(`(m => (m ? [+m[1], +m[2]] : null))(${D}.library().handle().stat().match(/^([0-9]+) of ([0-9]+) notes/))`), to = v => tab.ev(`(r => { r.value = ${v}; r.dispatchEvent(new Event("input", { bubbles: true })); ${D}.drawNow(); return 1; })(document.querySelector(".vg-timebar input"))`);
      const all = await drawn();
      await tab.ev(`(window.__brain = ${D}.library().handle(), document.querySelector(".vg-maptime").click(), 1)`); await sleep(300);
      await tab.ev(`(document.querySelector(".vg-time-play").click(), 1)`); await to("Math.floor(r.max / 3)"); await sleep(300);
      await is("library", "part way through a time-lapse");
      const part = await drawn(); check(!!all && !!part && part[0] < all[0], "part way through, notes are left out: " + JSON.stringify({ all, part }) + " | " + await tab.ev(`${D}.library().handle().stat() + " | value " + document.querySelector(".vg-timebar input").value + "/" + document.querySelector(".vg-timebar input").max + " | shown " + ${D}.library().handle().api.shown().length + " | built " + (window.__brain === ${D}.library().handle())`));
      check(await tab.ev(`window.__brain === ${D}.library().handle()`), "the brain is not built again at each step");
      await to("r.max"); await sleep(300); const back = await drawn(); check(JSON.stringify(back) === JSON.stringify(all), "at the end every note is back: " + JSON.stringify({ all, back }));
      await tab.ev(`(document.querySelector(".vg-time-close").click(), ${D}.drawNow(), 1)`); await sleep(300); await is("library", "time-lapse closed"); }
    await press('[data-dim="2d"]'); await is("plugin", "2D");
    await press('[data-dim="3d"]'); await is("library", "3D again");
    // colouring notes by recent mentions keeps the library's brain, which takes the same colours
    const colour = v => tab.ev(`(e => { e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("change", { bubbles: true })); return 1; })(document.querySelector(".vg-color"))`);
    await colour("recent"); await sleep(1500); await is("library", "coloured by recent mentions");
    const key = await tab.ev(`(() => { [...document.querySelectorAll(".vg-lib button")].find(b => b.textContent.trim() === "What is this?").click(); return document.querySelector(".vg-lib").innerText; })()`);
    check(["not named in daily notes", "named in daily notes", "named most, last"].every(x => key.includes(x)), "the brain's key says what the colours mean");
    const warm = await tab.ev(`(() => { const a = ${D}.library().handle().api, t = a.tissue(); return [...new Set(t.owner.filter(Boolean))].map(id => a.patch(id)).filter(([r, g, b]) => !(r > g && g >= b) && !(Math.abs(r - g) < 9 && Math.abs(g - b) < 40)).length; })()`);
    check(warm === 0, `every patch is grey, amber or red, never a topic's colour (${warm} aren't)`);
    await colour("cluster"); await sleep(1500); await is("library", "coloured by topic again");
    // another set of notes is another brain
    const ids = `${D}.library().handle().api.ids().length`, n0 = await tab.ev(ids);
    await press(".vg-l-people"); await sleep(1500);
    const n1 = await tab.ev(ids); check(n1 > n0, `people switched on join the brain (${n0} to ${n1} drawn)`);
    await is("library", "after a filter");
    await tab.ev(`${D}.openView("2d")`); await is("plugin", "the flat graph");
  } finally { await tab.close(); }
  finish(fails, "Neural shows the library's brain in its standard 3D and its own drawing otherwise");
})().catch(e => { console.error(e); process.exit(1); });
