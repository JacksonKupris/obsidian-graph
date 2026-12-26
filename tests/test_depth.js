#!/usr/bin/env node
// The 3D layer and the science lenses in a real browser: a nearer thing really hides a farther one whatever order they're drawn in,
// the camera flies, clicks land on what's drawn, the brain has its shape, its neurons fire, and each lens opens with real content.
//   node tests/test_depth.js [--vault [dir]] [--shots dir]        exit 0 = pass; --shots saves what it checked as pictures
const { checks, openPage, tools } = require("./kit");
const env = require("./env");
const fs = require("fs"), path = require("path"), sleep = ms => new Promise(r => setTimeout(r, ms)), shotsAt = process.argv.indexOf("--shots"), SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
(async () => {
  // a task history for Work in progress: the page has no plugin to read journals with, so 80 tasks: half finished over time, half still open
  const ago = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);   // the last four weeks: fixed dates fell out of the lenses' windows as they aged
  const history = Array.from({ length: 80 }, (_, i) => { const born = 29 - i % 28, d = ago(born), done = ago(Math.max(1, born - 1 - i % 9)); return { date: d, path: "j.md", tasks: [{ mark: i % 2 ? " " : "x", text: `Task ${i}${i % 4 === 0 ? " with [[A link]]" : ""}${i % 2 ? "" : ` ✅ ${done}`}` }] }; });
  const links = env.data().links.filter(l => l.kind === "link"), out = {}; links.forEach(l => { (out[l.source] = out[l.source] || {})[l.target] = 1; });   // the page has no Obsidian index, so direction comes from the data's own order: enough to run the real path
  const tab = await openPage({ html: env.pageWith(`taskHistory: async () => ${JSON.stringify(history)}, writtenLinks: () => (window.__noDir ? null : ${JSON.stringify(out)}),`) });
  const { fails, ok: check } = checks(), shot = name => tools(tab, { shots: SHOTS }).shot(name);
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(1000);
    const D = "window.vaultGraph._debug"; await tab.ev(`document.querySelectorAll(".vg-tour").forEach(x => x.remove())`);
    const hasGl = await tab.ev(`typeof WebGL2RenderingContext !== "undefined" && !!document.createElement("canvas").getContext("webgl2")`);
    // the Graph, flat and 3D, is drawn by the library's star field; the plugin's own GL layer is for the brain
    for (const view of ["2d", "3d"]) {
      await tab.ev(`${D}.setView("${view}")`); await sleep(view === "3d" ? 2500 : 1200); await tab.ev(`${D}.drawNow()`);
      await shot(view);
      check(await tab.ev(`(() => { const g = document.querySelector(".vg-gl"); return !g || g.hidden; })()`), view + ": the brain's canvas shows over the graph");
      if (hasGl) { const s = await tab.ev(`${D}.gl.stars()`); check(s && !s.hidden && s.stars > 20 && s.links > 20, view + ": the star field should be showing the notes and links: " + JSON.stringify(s)); }
    }
    // a saved picture is what is on screen: the sky and its stars, not the names on a see-through sheet
    if (hasGl) for (const view of ["2d", "3d"]) {
      await tab.ev(`${D}.setView("${view}")`); await sleep(900);
      const shot = await tab.ev(`(async () => { const img = await createImageBitmap(await ${D}.picture()), c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let clear = 0, lit = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 255) clear++; if (d[i] + d[i + 1] + d[i + 2] > 120) lit++; } return { clear, lit }; })()`);
      check(shot.clear === 0 && shot.lit > 200, view + ": the saved picture should hold the sky and the stars: " + JSON.stringify(shot));
    }
    // without WebGL the same graph is drawn on the 2D canvas
    if (hasGl) {
      await tab.ev(`${D}.setView("2d")`); await sleep(600);
      const flat = await tab.ev(`(() => { ${D}.gl.noStars(); const c = document.querySelector(".vg-cv"); return { host: !!document.querySelector(".vg-stars"), corner: [...c.getContext("2d").getImageData(2, 2, 1, 1).data][3], ms: ${D}.drawNow() }; })()`);
      check(!flat.host && flat.corner === 255, "with no star field the 2D canvas should draw the whole graph: " + JSON.stringify(flat));
    }
    await tab.ev(`${D}.setView("neural")`); await sleep(600);
    check(await tab.ev(`(() => { const h = document.querySelector(".vg-stars"); return !h || h.hidden; })()`), "the star field stays over the brain");
    await tab.ev(`${D}.setView("neural")`); await sleep(1500); await tab.ev(`${D}.drawNow()`);
    if (!hasGl) { check(!process.env.CI, "GitHub's browser should have WebGL2 through SwiftShader, or none of this is tested there"); console.log("  (WebGL2 not available: the 3D layer wasn't tested)"); }
    else {
      // the point of a depth buffer: drawn far-then-near and near-then-far, the near one is what shows
      const order = await tab.ev(`${D}.gl.depthCheck()`); check(order.nearLast[0] > order.nearLast[2] + 80, `near drawn last should show (red): ${order.nearLast}`); check(order.nearFirst[0] > order.nearFirst[2] + 80, `near drawn first should still show, the far one hidden behind it (red): ${order.nearFirst}`);
      // a sphere is lit: bright towards the light, darker away from it, not a flat disc
      const shade = await tab.ev(`${D}.gl.shadeCheck()`); check(shade.lit > shade.away + 40, `a sphere should be lit from one side: ${JSON.stringify(shade)}`);
      await tab.ev(`${D}.setView("3d")`); await sleep(1500); await tab.ev(`${D}.drawNow()`);
      // the camera flies: a note nearer the camera grows and shifts more than a far one; zoom scale alone would change both alike
      const fly = await tab.ev(`(() => { const a = ${D}.active(), P = ${D}.P, cam = ${D}.cam; const seen = a.map(n => [n.id, P.get(n.id)]).filter(x => x[1]).sort((x, y) => x[1].depth - y[1].depth), near = seen[0], far = seen[seen.length - 1], s0 = [near[1].s, far[1].s]; cam.d = 300; ${D}.drawNow(); const s1 = [P.get(near[0]).s, P.get(far[0]).s]; cam.d = 0; ${D}.drawNow(); return { near: s1[0] / s0[0], far: s1[1] / s0[1] }; })()`);
      check(fly.near > fly.far + 0.02, `flying in should bring near things up faster than far ones: ${JSON.stringify(fly)}`);
      // a click lands on what's drawn: GL draws where the hit test looks, and each note has the size it was drawn at
      const placed = await tab.ev(`(() => { const a = ${D}.active(), P = ${D}.P, bad = a.filter(n => { const p = P.get(n.id); return p && !(p.r > 0); }).length; return { n: a.length, bad }; })()`); check(placed.n > 0 && placed.bad === 0, `notes with no drawn size: ${placed.bad}`);
      await tab.ev(`${D}.setView("neural")`); await sleep(900); await tab.ev(`${D}.drawNow()`);
      // a lost context drops back to the 2D canvas instead of a blank pane
      const lost = await tab.ev(`(() => { const x = document.querySelector(".vg-gl").getContext("webgl2").getExtension("WEBGL_lose_context"); if (!x) return "none"; window.__lose = x; x.loseContext(); return "lost"; })()`);
      if (lost === "lost") { await sleep(300); await tab.ev(`${D}.drawNow()`); check(await tab.ev(`document.querySelector(".vg-gl").hidden`), "after a lost context the GL canvas should step aside"); check(await tab.ev(`(() => { const c = document.querySelector(".vg-cv"), g = c.getContext("2d"), d = g.getImageData(c.width / 2 - 200, c.height / 2 - 200, 400, 400).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; })()`), "after a lost context the 2D canvas should be drawing"); await tab.ev(`window.__lose.restoreContext()`); await sleep(400);
        // a browser with too many open never gives the oldest back: the plugin makes a new one, or 3D is off until a reload
        await tab.ev(`document.querySelector(".vg-gl").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`); await sleep(300);
        check(!(await tab.ev(`${D}.gl.info().ok`)), "the context should be lost for this check to mean anything"); await sleep(2600); await tab.ev(`${D}.drawNow()`);
        const back = await tab.ev(`({ ...${D}.gl.info(), hidden: document.querySelector(".vg-gl").hidden, canvases: document.querySelectorAll(".vg-gl").length })`);
        check(back.ok && back.sprites > 0 && !back.hidden && back.canvases === 1, `the brain should come back on its own after a context that is never given back: ${JSON.stringify(back)}`); }
      // leaving another view, the 3D graph ends up framed, even when the window is slow (the frames that move the notes may lag any timer)
      await tab.ev(`${D}.setView("neural")`); await sleep(600); await tab.ev(`${D}.setView("3d")`); await sleep(4500);
      const frame = await tab.ev(`(() => { ${D}.drawNow(); const P = ${D}.P, W = document.querySelector(".vg-cv").clientWidth, H = document.querySelector(".vg-cv").clientHeight; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const n of ${D}.active()) { const p = P.get(n.id); if (!p) continue; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return { x0, x1, y0, y1, W, H }; })()`);
      check(frame.x0 > -60 && frame.x1 < frame.W + 60 && frame.y0 > -60 && frame.y1 < frame.H + 60, `the 3D graph should end up framed: ${JSON.stringify(frame)}`);
      // the brain
      await tab.ev(`${D}.setView("neural"); document.querySelector('.vg-visbtn[data-vision="nv"]').click()`); await sleep(2200); await tab.ev(`${D}.drawNow()`);
      const brain = await tab.ev(`${D}.gl.info()`); check(brain.mesh >= 2, `the brain's surface should draw behind and in front: ${brain.mesh}`);
      const shape = await tab.ev(`(() => { const a = ${D}.active().filter(n => !n.person && !n.ghost && !n.moc && n.cluster >= 0 && Math.abs(n.bx) > 0); const span = k => Math.max(...a.map(n => n[k])) - Math.min(...a.map(n => n[k])); return { x: span("bx"), y: span("by"), z: span("bz"), n: a.length, gap: a.filter(n => Math.hypot(n.bx, n.by, n.bz) > 150 && Math.abs(n.bx) < 8).length }; })()`);
      if (shape.n > 40) {   // the sample vault has too few notes to fill the shape
        check(shape.gap === 0, `${shape.gap} cortical notes in the fissure between the hemispheres`); }
      // the Hz and everything else on the readout are explained, one click away, and the card goes away again
      await tab.ev(`${D}.drawNow()`); await sleep(150);
      check(await tab.ev(`(() => { const b = document.querySelector(".vg-viewhelp"), r = b.getBoundingClientRect(); return !b.hidden && r.width > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; })()`), "the neural view's help button should be there to press");
      await tab.ev(`document.querySelector(".vg-viewhelp").click()`); const card = await tab.ev(`(() => { const c = document.querySelector(".vg-viewcard"); return !c.hidden && c.getBoundingClientRect().height > 40 ? c.textContent : ""; })()`); for (const w of ["Hz", "spikes per note", "80% of cells", "Slowed ×25", "thalamus"]) check(card.includes(w), `the help card should explain ${w}`);
      await tab.ev(`document.querySelector(".vg-viewhelp").click()`); check(await tab.ev(`document.querySelector(".vg-viewcard").hidden`), "the help card should close");
      const before = await tab.ev(`${D}.neuro().spikes`); for (let i = 0; i < 40; i++) { await tab.ev(`${D}.drawNow(performance.now())`); await sleep(50); } const after = await tab.ev(`${D}.neuro()`);
      check(after.spikes > before, `the network should fire: ${before} then ${after.spikes}`); check(after.ok, `a neuron broke the model's limits: ${JSON.stringify(after)}`);
    }
    // every picture of real results explains itself; a game doesn't need it
    const pressed = () => tab.ev(`document.querySelector("[data-dim='3d']").getAttribute("aria-pressed")`);
    await tab.ev(`${D}.setView("2d")`); await sleep(400); check(await tab.ev(`document.querySelector(".vg-viewhelp").hidden`), "the flat graph has nothing to explain");
    if (hasGl) { await tab.ev(`${D}.setView("neural")`); await sleep(300); check(await pressed() === "true", "going from the 2D graph to the 3D brain, the toggle should say 3D"); }
    for (const [v, word] of [["neural", "Hz"], ["foodweb", "trophic"], ["weather", "isobars"], ["cosmos", "Kepler"], ["subway", "one topic"], ["3d", "orbit"]]) { await tab.ev(`${D}.setView("${v}"); if ("${v}" === "neural") document.querySelector('.vg-visbtn[data-vision="nv"]').click()`); await sleep(350);
      check(await tab.ev(`!document.querySelector(".vg-viewhelp").hidden`), `${v}: no How to read this`); await tab.ev(`document.querySelector(".vg-viewhelp").click()`); const text = await tab.ev(`document.querySelector(".vg-viewcard").hidden ? "" : document.querySelector(".vg-viewcard").textContent.toLowerCase()`); check(text.includes(word.toLowerCase()), `${v}: the card should mention ${word}: ${text.slice(0, 60)}`); await tab.ev(`document.querySelector(".vg-viewhelp").click()`); }
    // Food web: real levels when direction is known, and a note that links to something sits above it
    await tab.ev(`${D}.setView("foodweb")`); await sleep(1800); await tab.ev(`${D}.drawNow()`);
    check(await tab.waitFor(`/mean level/.test(document.querySelector(".vg-status").textContent) ? 1 : 0`, 4000), "the Food web should report its real levels");
    const web = await tab.ev(`(() => { const a = ${D}.nodes.filter(n => !n.person && !n.ghost && !n.moc && !n.isolated), out = ${JSON.stringify(out)}; let up = 0, down = 0; const by = new Map(a.map(n => [n.id, n])); for (const [s, ts] of Object.entries(out)) for (const t of Object.keys(ts)) { const x = by.get(s), y = by.get(t); if (x && y && !(out[t] && out[t][s])) { if (x.y < y.y - 1) up++; else if (x.y > y.y + 1) down++; } } return { up, down }; })()`);
    { const stat = await tab.ev(`document.querySelector(".vg-status").textContent`), top = parseFloat((stat.match(/top ([\d.]+)/) || [])[1]); check(top > 0 && top < 25, `trophic levels should be believable, not run away round loops: ${stat}`); }
    await shot("foodweb");
    check(web.up > web.down * 3, `a note should mostly sit above what it links to: ${JSON.stringify(web)}`);
    // closing a view gives its WebGL context back: browsers allow only about 16, and the plugin's self-test opens a view every run
    if (hasGl) check(await tab.ev(`(() => { const root = document.createElement("div"); root.style.cssText = "position:absolute;width:900px;height:600px;left:-2000px"; document.body.appendChild(root); const before = document.querySelectorAll(".vg-gl").length, h = mountVaultGraph(root, structuredClone(DATA), { alwaysOn: true }); h.setView("neural"); h._debug.drawNow(); const made = root.querySelectorAll(".vg-gl").length; h.destroy(); root.remove(); return made >= 0 && document.querySelectorAll(".vg-gl").length === before; })()`), "a closed view should release its WebGL canvas");
    // a view from the library comes back too, on a new canvas
    if (hasGl) {
      await tab.ev(`${D}.setView("city")`); const live = `[...document.querySelectorAll(".vg-lib canvas")].filter(c => { const g = c.getContext("webgl2"); return g && !g.isContextLost(); }).length`;
      check(await tab.waitFor(live, 20000), "the City should have a 3D canvas"); await sleep(500);
      await tab.ev(`document.querySelector(".vg-lib canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`); await sleep(200);
      check(await tab.ev(live) === 0, "the City's canvas should be lost for this check to mean anything");
      check(await tab.waitFor(live, 10000), "the City should come back on its own after its 3D is taken away");
    }
    // the browser can give a lost context back after the view has closed: nothing may rebuild then
    if (hasGl) { const late = await tab.ev(`(() => { const root = document.createElement("div"); root.style.cssText = "position:absolute;width:900px;height:600px;left:-2000px"; document.body.appendChild(root); const h = mountVaultGraph(root, structuredClone(DATA), { alwaysOn: true }); h.setView("neural"); h._debug.drawNow(); const c = root.querySelector(".vg-gl"); if (!c) return "no canvas"; const errors = [], hear = e => { errors.push(e.message); e.preventDefault(); }; window.addEventListener("error", hear); h.destroy(); c.dispatchEvent(new Event("webglcontextrestored")); window.removeEventListener("error", hear); root.remove(); return errors.join("; "); })()`); check(late === "", `a context given back after the view closed should be ignored: ${late}`); }
    // the lenses, each with what makes it that lens; Work in progress computes after opening
    await tab.ev(`${D}.setView("2d")`); await sleep(300);
    for (const [k, words] of [["attention", ["topics last week", "How to read this", "Hill numbers"]], ["flowlens", ["open now", "Little's law"]], ["stale", ["note-years", "note-years owed"]]]) {
      await tab.ev(`${D}.openLens("${k}")`); const done = await tab.waitFor(`(() => { const t = document.querySelector(".vg-lens-body").textContent; return t.trim() && !/^Loading/.test(t.trim()) ? 1 : 0; })()`, 90000); check(done, `${k}: never finished`);
      const text = await tab.ev(`document.querySelector(".vg-lens-body").textContent`); if (!/needs/.test(text.slice(0, 100))) for (const w of words) check(text.includes(w), `${k}: no "${w}"`); check(!/NaN|undefined|Infinity/.test(text), `${k}: shows a broken number: ${(text.match(/.{30}(NaN|undefined|Infinity).{10}/) || [""])[0]}`);
      if (!/needs/.test(text.slice(0, 100))) { if (k !== "stale") check(await tab.ev(`!!document.querySelector(".vg-lens-body .vg-sci-chart path")`), `${k}: no chart`);
        // every number from real results says what it means, one press away, and every chart says how to read it
        const help = await tab.ev(`(() => { const b = document.querySelector(".vg-lens-body"), tiles = [...b.querySelectorAll(".ds-cards:not(.is-small) > .ds-card")]; return { tiles: tiles.length, bare: tiles.filter(t => !((t.dataset.cardHint || "").trim().length > 15)).map(t => t.textContent), charts: b.querySelectorAll(".vg-sci-chart").length, reads: [...b.querySelectorAll(".ds-more > summary")].filter(s => s.textContent === "How to read this").length }; })()`);
        check(help.tiles > 0 && !help.bare.length, `${k}: numbers with no helper text: ${help.bare.join(" | ")}`); check(help.reads >= help.charts, `${k}: ${help.charts} charts but ${help.reads} explanations`);
        // a tile with a list behind it opens the list: a panel of rows, not a sentence (the drill-down rule)
        const keyed = await tab.ev(`[...document.querySelectorAll('.vg-lens-body .ds-cards:not(.is-small) > .ds-card[data-card]')].filter(t => t.dataset.card && t.querySelector('b').textContent.trim() !== '0').map(t => t.dataset.card)`);
        for (const key of keyed) { const got = await tab.ev(`(() => { const t = document.querySelector('.vg-lens-body .ds-card[data-card="${key}"]'); t.click(); const p = document.querySelector('.vg-lens-body .ds-detail'); const rows = p ? p.querySelectorAll('.vg-sugg, .ds-row, .vg-item, .ds-rows').length : 0; t.click(); return rows; })()`); check(got > 0, `${k}: the '${key}' tile opens no rows`); } }
    }
    await tab.ev(`document.querySelector(".vg-lens-close").click()`);
    console.log(fails.length ? "FAIL - 3D and science lenses:\n  " + fails.join("\n  ") : `ok - depth: ${hasGl ? "occlusion, lighting, flying, the brain's shape, a firing network, a lost context" : "no WebGL here"}; the science lenses open with real content`);
  } finally { await tab.close(); }
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log("FAIL - " + (e && e.message || e)); process.exit(1); });
