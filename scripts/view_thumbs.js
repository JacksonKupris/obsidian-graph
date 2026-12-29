#!/usr/bin/env node
// The small pictures on the view sheet (src/graph/view/15-thumbs.js). Each is the view itself, drawn from the sample vault
// (never from anyone's notes), with the bars and cards over it hidden. Run after adding a view or changing how one looks:
//   npm run build:views && node scripts/view_thumbs.js && node tests/test_view_sheet.js
const fs = require("fs"), path = require("path");
const { sleep, openPage } = require("../tests/kit"), env = require("../tests/env");
const OUT = path.join(__dirname, "..", "src", "graph", "view", "15-thumbs.js");
const W = 192, H = 120;
const HIDE = ".vg-toolbar, .vg-today, .vg-zoom, .vg-toast, .vg-tour, .vg-tour-card, .vg-legend, .vg-legend-key, .vgv-controls, .vgv-legend, .vgv-head, .vgv-insights, .vgv-key, .vgv-stat, .vg-status { visibility: hidden !important; }";
(async () => {
  const tab = await openPage({ html: env.page(), width: 1280, height: 800 });
  const ev = e => tab.ev(e);
  const thumbs = {};
  try {
    if (!await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000)) throw new Error("the graph didn't mount");
    await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await ev(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(HIDE)}; document.head.appendChild(s); })()`);
    const keys = await ev(`[...new Set([...document.querySelector(".vg-viewsel").options].map(o => o.value).filter(Boolean))]`);
    for (const k of keys) {
      await ev(`window.vaultGraph._debug.openView(${JSON.stringify(k)})`); await sleep(3500);
      await ev(`document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove())`);
      // the middle of the pane (a report: the report itself), cut to the picture's shape
      const r = await ev(`(() => { const lens = document.querySelector(".vg-lens:not([hidden])"), b = (lens || document.querySelector(".vg-canvas-wrap, .vg-main") || document.querySelector(".vg-root")).getBoundingClientRect();
        const w = lens ? b.width : Math.min(b.width, 720), h = w * ${H} / ${W}; return { x: b.x + (b.width - w) / 2, y: lens ? b.y : b.y + Math.max(0, (b.height - h) / 2), width: w, height: Math.min(h, b.height) }; })()`);
      const shot = await tab.send("Page.captureScreenshot", { format: "png", clip: Object.assign({ scale: 1 }, r) });
      thumbs[k] = await ev(`(async () => { const i = new Image(); i.src = "data:image/png;base64,${shot.result.data}"; await i.decode();
        const c = document.createElement("canvas"); c.width = ${W}; c.height = ${H}; const g = c.getContext("2d"); g.fillStyle = "#14161a"; g.fillRect(0, 0, ${W}, ${H}); g.drawImage(i, 0, 0, ${W}, ${H}); return c.toDataURL("image/webp", 0.72); })()`);
      console.log(k, Math.round(thumbs[k].length / 1024) + " KB");
    }
    fs.writeFileSync(OUT, "  // Made by scripts/view_thumbs.js from the sample vault; do not edit by hand.\n  const VIEW_THUMBS = {\n"
      + Object.keys(thumbs).sort().map(k => `    ${JSON.stringify(k)}: ${JSON.stringify(thumbs[k])},`).join("\n") + "\n  };\n");
    console.log("wrote", path.relative(process.cwd(), OUT), Object.keys(thumbs).length, "pictures");
  } finally { await tab.close(); }
})().catch(e => { console.error("view_thumbs failed:", e.message, "\nNext: npm install, npm run build:views, then run it again."); process.exit(1); });
