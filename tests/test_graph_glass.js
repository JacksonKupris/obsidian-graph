#!/usr/bin/env node
// 2026-12-12: Jackson picked "Glass" (tokens.css: body[data-vg-paper="glass"]) for a sleek, futuristic look. The graph's own drawing
// follows it: a deep purple-to-teal glow behind the notes instead of a flat fill, a soft halo round each note (stronger on the
// picked one), links thin and tinted with the accent (brighter round the picked note), in 2D and in 3D. Without Glass the drawing
// is exactly as before: the flat background, no halos, the usual link colour.
//   node tests/test_graph_glass.js [--vault [dir]] [--shots dir]        exit 0 = pass
const fs = require("fs"), path = require("path");
const { sleep, checks, finish, openPage } = require("./kit");
const env = require("./env");
const SHOTS = process.argv.includes("--shots") && process.argv[process.argv.indexOf("--shots") + 1];
const D = "window.vaultGraph._debug";
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const near = (a, b, d = 3) => a && b && [0, 1, 2].every(i => Math.abs(a[i] - b[i]) <= d);

// in the page: count what one 2D frame draws on the graph's canvas. Glow sprites are the 64 px pre-rendered images (sprite() in 10-draw.js).
const SPY = `(() => { if (window.__spy) return; const cv = document.querySelector(".vg-cv"), C = CanvasRenderingContext2D.prototype, di = C.drawImage, st = C.stroke, rg = C.createRadialGradient;
  window.__spy = { glows: [], strokes: new Set(), big: 0 };
  C.drawImage = function (img, ...a) { if (this.canvas === cv && img && img.width === 64 && a.length === 4) __spy.glows.push([a[2], this.globalAlpha]); return di.call(this, img, ...a); };
  C.stroke = function (...a) { if (this.canvas === cv) __spy.strokes.add(String(this.strokeStyle)); return st.apply(this, a); };
  C.createRadialGradient = function (...a) { if (this.canvas === cv && a[5] >= 300) __spy.big++; return rg.apply(this, a); };
})()`;
const FRAME = `(() => { __spy.glows = []; __spy.strokes = new Set(); __spy.big = 0; const ms = ${D}.drawNow(); const cv = document.querySelector(".vg-cv"), g = cv.getContext("2d"), k = cv.width / cv.clientWidth;
  const px = (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data];
  const css = v => getComputedStyle(document.querySelector(".vg-root")).getPropertyValue(v).trim(), rgb = s => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  let bright = [0, 0, 0]; for (let i = 0; i < 8; i++) for (const [x, y] of [[4 + i * 6, 4], [4, 4 + i * 6], [cv.clientWidth - 4 - i * 6, cv.clientHeight - 4]]) { const p = px(x, y); if (p[0] + p[1] + p[2] > bright[0] + bright[1] + bright[2]) bright = p; }
  return { ms, glows: __spy.glows, strokes: [...__spy.strokes], big: __spy.big, corner: px(4, 4), far: px(cv.clientWidth - 4, cv.clientHeight - 4), bright, bg: rgb(css("--vg-bg")), fg: rgb(css("--vg-fg")), edge: css("--vg-graph-edge"), hot: css("--vg-graph-edge-hot"), nodes: ${D}.active().length }; })()`;

async function run(glass) {
  const tab = await openPage({ html: env.pageWith(glass ? `_glass: (document.body.dataset.vgPaper = "glass"),` : ""), width: 1200, height: 800 });
  const out = {};
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    await tab.ev(`document.querySelectorAll('.vg-tour').forEach(x => x.remove())`);
    const settle = async () => { for (let i = 0; i < 150; i++) { await sleep(200); if (!await tab.ev(`${D}.moving()`)) return; } };
    await tab.ev(`${D}.setView("2d")`); await settle(); await tab.ev(SPY);
    out.plain2d = await tab.ev(FRAME);
    const times = []; for (let i = 0; i < 15; i++) times.push(await tab.ev(`${D}.drawNow()`)); times.sort((a, b) => a - b); out.ms2d = times[7];
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `graph-${glass ? "glass" : "plain"}-2d.png`), Buffer.from(r.result.data, "base64")); }
    // pick the best-linked note: its halo is the strong one, its links the bright ones
    const id = await tab.ev(`(() => { const nb = ${D}.nb; return ${D}.active().filter(n => !n.ghost && ${D}.P.get(n.id)).sort((a, b) => (nb[b.id] ? nb[b.id].size ?? nb[b.id].length : 0) - (nb[a.id] ? nb[a.id].size ?? nb[a.id].length : 0))[0].id; })()`);
    await tab.ev(`${D}.select(${JSON.stringify(id)})`); await sleep(400);
    out.picked2d = await tab.ev(FRAME);
    if (SHOTS) { const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `graph-${glass ? "glass" : "plain"}-2d-picked.png`), Buffer.from(r.result.data, "base64")); }
    await tab.ev(`${D}.select(null)`);
    await tab.ev(`${D}.setView("3d")`); await sleep(400); await settle();
    out.gl = await tab.ev(`(() => { if (!${D}.gl.info().ok) return null; const corner = ${D}.gl.pixelAt(0.01, 0.01); return { corner, info: ${D}.gl.info() }; })()`);
    const t3 = []; for (let i = 0; i < 15; i++) t3.push(await tab.ev(`${D}.drawNow()`)); t3.sort((a, b) => a - b); out.ms3d = t3[7];
    if (SHOTS) { await sleep(300); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, `graph-${glass ? "glass" : "plain"}-3d.png`), Buffer.from(r.result.data, "base64")); }
    out.errs = await tab.ev(`(window.__errs || []).length`);
  } finally { await tab.close(); }
  return out;
}

(async () => {
  const { fails, ok } = checks();
  try {
    const plain = await run(false), glass = await run(true);
    const p = plain.plain2d, g = glass.plain2d;
    // without Glass: nothing changes
    ok(!p.edge, `without Glass the page has a Glass link colour (${p.edge})`);
    ok(near(p.corner, p.bg) && near(p.far, p.bg), `without Glass the 2D background is the flat --vg-bg (${p.corner} / ${p.far}, bg ${p.bg})`);
    ok(p.glows.length === 0 && plain.picked2d.glows.length === 0, `without Glass the 2D graph draws ${p.glows.length} halos`);
    ok(p.big === 0, "without Glass the 2D graph paints a glow");
    // Glass, 2D: the glow, a halo on the notes, accent-tinted links
    ok(g.edge && g.hot, "Glass has no graph link colours (--vg-graph-edge, --vg-graph-edge-hot in tokens.css)");
    ok(!near(g.corner, g.bg, 6) && g.corner[2] > g.corner[1], `under Glass the top-left of the 2D graph is the flat background, not the violet glow (${g.corner}, bg ${g.bg})`);
    ok(!near(g.far, g.bg, 6) && g.far[2] > g.far[0], `under Glass the bottom-right of the 2D graph is not the teal glow (${g.far}, bg ${g.bg})`);
    ok(g.glows.length >= Math.min(g.nodes, 1500) * 0.5, `under Glass only ${g.glows.length} of ${g.nodes} notes have a halo`);
    const top = glass.picked2d.glows.reduce((m, [w, a]) => Math.max(m, a), 0), usual = g.glows.reduce((m, [w, a]) => Math.max(m, a), 0);
    ok(top > usual + 0.2, `under Glass the picked note's halo is no stronger than the others (${top.toFixed(2)} vs ${usual.toFixed(2)})`);
    const hex = s => { const c = s.replace("#", ""); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
    const has = (list, col) => list.some(s => s.startsWith("#") && near(hex(s), hex(col), 1));
    ok(has(g.strokes, g.edge), `under Glass the 2D links aren't the accent tint ${g.edge} (${g.strokes.join(" ")})`);
    ok(has(glass.picked2d.strokes, g.hot), `under Glass the picked note's links aren't brighter (${g.hot}; ${glass.picked2d.strokes.join(" ")})`);
    ok(!has(p.strokes, "#a896ff"), "without Glass the links use the Glass tint");
    // labels: the label ink reads on the brightest part of the glow
    const c = contrast(g.fg, g.bright);
    ok(c >= 4.5, `under Glass note names have ${c.toFixed(1)}:1 on the glow (needs 4.5)`);
    // 3D: the same glow behind the scene and a halo per note
    if (plain.gl && glass.gl) {
      ok(near(plain.gl.corner, p.bg), `without Glass the 3D background is the flat --vg-bg (${plain.gl.corner}, bg ${p.bg})`);
      ok(!near(glass.gl.corner, g.bg, 6) && glass.gl.corner[2] > glass.gl.corner[1], `under Glass the 3D background has no violet glow (${glass.gl.corner}, bg ${g.bg})`);
      const extra = glass.gl.info.sprites - plain.gl.info.sprites;
      ok(extra >= Math.min(g.nodes, 1500) * 0.5, `under Glass the 3D graph draws ${extra} more sprites than without it, for ${g.nodes} notes (halos missing)`);
    } else console.log("  (3D skipped: no WebGL)");
    ok(!plain.errs && !glass.errs, "errors on the page");
    console.log(`  frame, median of 15: 2D ${plain.ms2d.toFixed(1)} ms plain, ${glass.ms2d.toFixed(1)} ms Glass; 3D ${plain.ms3d.toFixed(1)} ms plain, ${glass.ms3d.toFixed(1)} ms Glass (${g.nodes} notes)`);
    ok(glass.ms2d < plain.ms2d * 2 + 6, `under Glass a 2D frame takes ${glass.ms2d.toFixed(1)} ms against ${plain.ms2d.toFixed(1)} ms`);
  } catch (e) { fails.push("crashed: " + e.message); }
  finish(fails, "graph views in Glass: a glow behind, halos on notes, tinted links; other looks unchanged", "graph glass");
})();
