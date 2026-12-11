// npm run look3d: every view photographed in 3D (as it opens and turned) and flat, at desktop and phone size, on one sheet,
// with the pass rules it breaks.
//   npm run look3d                              -> .out/look3d/now/sheet.html
//   npm run look3d -- --label after --before now   the two side by side
//   npm run look3d -- --data <vault-graph.json>    on a vault's own graph (views that need the plugin's extra data are listed as skipped)
// Needs Chrome. The test browser draws without a graphics card: judge the final look in Obsidian and on a phone.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDev } from "../tests/kit.js";
import { measure, judge, RULES, SIZES } from "../tests/pass.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const opt = name => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : null; };
const label = opt("label") || "now", before = opt("before"), file = opt("data");
const at = l => path.join(root, ".out", "look3d", l);
const stop = why => { console.error("look3d: " + why); process.exit(1); };
if (file && !fs.existsSync(file)) stop(`no graph data at ${file}`);
if (before && !fs.existsSync(path.join(at(before), "result.json"))) stop(`no earlier run called "${before}". Make it first: npm run look3d -- --label ${before}`);
const data = file ? fs.readFileSync(file, "utf8") : null;

// the pictures taken of each view, in this order: 3D as it opens, 3D a quarter turn on, and flat
const POSES = [
  { id: "3D", suffix: "", go: "1" },
  { id: "3D turned", suffix: "-turned", go: "(() => { const v = window.__views; v.turn({ yaw: v.turn().yaw + 1.4 }); })()" },
  { id: "2D", suffix: "-flat", go: "(() => { window.__views.tilt(false); })()" },
];
fs.mkdirSync(at(label), { recursive: true });
const result = {};
for (const size of SIZES) {
  const page = await openDev({ mobile: size.mobile });
  if (!page) stop("no Chrome found (set CHROME_PATH)");
  try {
    if (data) await page.ev(`window.__DATA = ${data}; 1`);
    const needs = await page.ev("window.__needs");
    for (const view of await page.ev("VaultGraphViews.VIEWS.map(v => v.id)")) {
      const row = (result[view] ||= {});
      try {
        if (data && needs[view]) throw new Error(`needs the plugin's ${needs[view].input} data for this graph`);
        const m = await measure(page, view);
        await page.drawn();
        for (const pose of POSES) {
          await page.ev(pose.go); await page.drawn(); await page.drawn();
          const shot = await page.send("Page.captureScreenshot", { format: "png" });
          fs.writeFileSync(path.join(at(label), `${size.id}-${view}${pose.suffix}.png`), Buffer.from(shot.result.data, "base64"));
        }
        row[size.id] = { broken: judge(m).map(id => `${id}: ${RULES[id].said(m)}`), calls: m.calls, triangles: m.triangles, ms: Math.round(m.ms) };
      } catch (e) { row[size.id] = { skipped: e.message }; }
      console.log(`${size.id} ${view}: ${row[size.id].skipped ? "skipped, " + row[size.id].skipped : row[size.id].broken.length ? row[size.id].broken.length + " rules broken" : "passes"}`);
    }
  } finally { await page.close(); }
}
fs.writeFileSync(path.join(at(label), "result.json"), JSON.stringify(result, null, 1));

const old = before ? JSON.parse(fs.readFileSync(path.join(at(before), "result.json"), "utf8")) : null;
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const cell = (run, results, view, size) => {
  const r = (results[view] || {})[size.id];
  if (!r || r.skipped) return `<figure><figcaption>${esc(run)}: ${esc(r ? r.skipped : "not there")}</figcaption></figure>`;
  const shots = POSES.filter(p => fs.existsSync(path.join(at(run), `${size.id}-${view}${p.suffix}.png`))).map(p => `<img loading="lazy" alt="${p.id}" title="${p.id}" src="../${encodeURIComponent(run)}/${size.id}-${view}${p.suffix}.png" style="width:${size.mobile ? 160 : 420}px">`).join(" ");
  return `<figure>${shots}<figcaption>${esc(run)} · ${r.calls} draw calls · ${r.triangles} triangles<br>${r.broken.length ? esc(r.broken.join(" | ")) : "passes every rule"}</figcaption></figure>`;
};
const sheet = `<!doctype html><meta charset="utf-8"><title>3D views: ${esc(label)}</title><style>body{background:#111;color:#ddd;font:13px system-ui;margin:16px}section{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start}figure{margin:0}figcaption{max-width:1280px;color:#999;padding:4px 0}</style>
<h1>3D views</h1><p>Every view in 3D, turned and flat, on ${esc(file ? path.basename(file) : "the sample vault")}, with the pass rules it breaks.</p>
${Object.keys(result).map(view => `<h2>${view}</h2>${SIZES.map(size => `<section>${old ? cell(before, old, view, size) : ""}${cell(label, result, view, size)}</section>`).join("")}`).join("\n")}\n`;
fs.writeFileSync(path.join(at(label), "sheet.html"), sheet);
console.log("\nSheet: " + path.join(at(label), "sheet.html"));
