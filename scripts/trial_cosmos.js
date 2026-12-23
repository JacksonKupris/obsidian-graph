// Trial: today's flat map against cosmos.gl drawing the same notes and links, while each settles. Opens a real window and
// uses the graphics card. Not part of the plugin.
//   node scripts/trial_cosmos.js --vault <dir> [--times 3] [--slow 4]     --times: the vault copied that many times over; --slow: processor slowed that much
process.env.VG_HEADED = "1"; process.env.VG_GPU = "1";
const { execFile } = require("child_process");
// how hard the graphics card's 3D engine works, all programs together, averaged over four one-second samples (Windows only)
const cardBusy = () => new Promise(done => {
  if (process.platform !== "win32") return done(null);
  const ps = "(Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -SampleInterval 1 -MaxSamples 4).CounterSamples | Measure-Object CookedValue -Sum | ForEach-Object { [math]::Round($_.Sum / 4) }";
  execFile("powershell", ["-NoProfile", "-Command", ps], (e, out) => done(e ? null : Number(out.trim())));
});
const esbuild = require("esbuild"), path = require("path"), fs = require("fs");
const env = require("../tests/env"), { openPage, noTour } = require("../tests/kit");
const i = process.argv.indexOf("--times"), times = i > 0 ? Number(process.argv[i + 1]) : 1;
const s = process.argv.indexOf("--slow"), slow = s > 0 ? Number(process.argv[s + 1]) : 1;

const real = env.data();
const data = { ...real, nodes: [], links: [] };
for (let c = 0; c < times; c++) {
  const id = x => (c ? `${c}/${x}` : x);
  data.nodes.push(...real.nodes.map(n => ({ ...n, id: id(n.id) })));
  data.links.push(...real.links.map(l => ({ ...l, source: id(l.source), target: id(l.target) })));
}

// frames drawn and the longest wait between two of them, over five seconds; hasFocus says whether the numbers can be trusted
const MEASURE = `new Promise(done => { const t0 = performance.now(); let last = t0, frames = 0, worst = 0;
  const step = t => { frames++; worst = Math.max(worst, t - last); last = t; if (t - t0 < 5000) requestAnimationFrame(step);
    else done({ fps: Math.round(frames / ((t - t0) / 1000)), worstMs: Math.round(worst), inFront: document.hasFocus() }); };
  requestAnimationFrame(step); })`;

async function measure(html, ready) {
  const tab = await openPage({ html });
  try {
    await tab.send("Page.bringToFront");
    if (!await tab.waitFor(ready, 60000)) throw new Error("the page did not start");
    if (ready.includes("vaultGraph")) {
      await noTour(tab);
      if (!await tab.waitFor('document.querySelector(".vg-tour, .vg-tour-card") ? 0 : 1', 5000)) throw new Error("the tutorial is still up");
    }
    await tab.send("Performance.enable");
    if (slow > 1) await tab.send("Emulation.setCPUThrottlingRate", { rate: slow });
    const busy = async () => (await tab.send("Performance.getMetrics")).result.metrics.find(m => m.name === "TaskDuration").value;
    // today's map is set moving again, so both are laying out while measured
    if (ready.includes("vaultGraph")) await tab.ev("window.vaultGraph._debug.reheat()");
    const before = await busy(), [settling, card] = await Promise.all([tab.ev(MEASURE), cardBusy()]);
    settling.cardPct = card;
    settling.busyPct = Math.round((await busy() - before) / 5 * 100);
    const shot = await tab.send("Page.captureScreenshot", { format: "png" }); fs.mkdirSync(env.out(), { recursive: true }); fs.writeFileSync(env.out(`trial-${ready.includes("ready") ? "cosmos" : "today"}-${times}.png`), Buffer.from(shot.result.data, "base64"));
    return settling;
  } finally { await tab.close(); }
}

(async () => {
  const entry = `import { Graph } from "@cosmos.gl/graph";
    const data = window.DATA, at = new Map(data.nodes.map((n, i) => [n.id, i]));
    const links = data.links.filter(l => at.has(l.source) && at.has(l.target));
    const graph = new Graph(document.getElementById("g"), { spaceSize: 4096, pointDefaultSize: 4, enableSimulation: true, fitViewOnInit: true, backgroundColor: "#111418" });
    graph.setPointPositions(new Float32Array(data.nodes.flatMap(() => [2048 + Math.random() * 400 - 200, 2048 + Math.random() * 400 - 200])));
    graph.setLinks(new Float32Array(links.flatMap(l => [at.get(l.source), at.get(l.target)])));
    graph.render();
    window.ready = 1;`;
  const bundle = (await esbuild.build({ stdin: { contents: entry, resolveDir: path.join(__dirname, "..") }, bundle: true, minify: true, format: "iife", write: false })).outputFiles[0].text;
  const trial = `<!doctype html><meta charset="utf-8"><body style="margin:0"><div id="g" style="width:100vw;height:100vh"></div><script>window.DATA=${env.inlineJson({ nodes: data.nodes.map(n => ({ id: n.id })), links: data.links })}</script><script>${bundle.replace(/<\/script/gi, "<\\/script")}</script>`;
  console.log(`${data.nodes.length} notes, ${data.links.length} links; cosmos.gl adds ${Math.round(bundle.length / 1024)} KB`);
  console.log("today    ", JSON.stringify(await measure(env.pageWith("", data), "window.vaultGraph && window.vaultGraph._debug ? 1 : 0")));
  console.log("cosmos.gl", JSON.stringify(await measure(trial, "window.ready || 0")));
})();
