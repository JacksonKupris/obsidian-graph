#!/usr/bin/env node
// Pictures of the courtyard at set times and weathers, to look at (the polish passes): the real graph page in headless
// Chrome, the vault's HQ notes included (so the weather and the speech bubbles are the vault's own), the clock fixed.
//   node scripts/courtyard_looks.js [--vault dir] [--out dir] [--only name]
// Writes <out>/<name>-<width>.png for each look at 1100 x 800 and 390 x 844. Default out: .out/courtyard-looks.
const fs = require("fs"), path = require("path");
const { openPage, sleep, noTour } = require("../tests/kit");
const env = require("../tests/env");
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg("--out") || env.out("courtyard-looks"), ONLY = arg("--only");
const year = new Date().getFullYear();
// name, the clock, the weather (null: the vault's own)
const LOOKS = [
  ["noon", new Date(year, 6, 15, 12, 30), "clear"],
  ["golden-hour", new Date(year, 9, 20, 16, 15), "clear"],
  ["night", new Date(year, 6, 15, 22, 30), "clear"],
  ["rain", new Date(year, 3, 20, 11, 0), "rain"],
  ["winter", new Date(year, 11, 14, 19, 20), "clouds"],
  ["today", null, null],
].filter(l => !ONLY || l[0] === ONLY);
const SIZES = [[1100, 800, false], [390, 844, true]];
const H = "window.vaultGraph._debug.scenes().courtyard.api.handle()";
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const data = { ...env.data(), hq: env.hqData() };
  for (const [w, h, mobile] of SIZES) {
    const tab = await openPage({ html: env.pageSaved({ view: "courtyard" }, mobile ? "mobile: true," : "", data), mobile });
    try {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
      if (!await tab.waitFor(`window.vaultGraph && window.vaultGraph._debug && window.vaultGraph._debug.scenes().courtyard && ${H} ? 1 : 0`, 30000)) throw new Error("the courtyard didn't mount");
      await noTour(tab); await sleep(800);
      for (const [name, at, weather] of LOOKS) {
        const got = await tab.ev(`${H}.api.freeze({ now: ${at ? +at : "null"}, weather: ${JSON.stringify(weather)}, still: false })`);
        await sleep(2500);   // let the residents and the weather move a little
        const r = await tab.send("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(OUT, `${name}-${w}.png`), Buffer.from(r.data || r.result.data, "base64"));
        console.log(`${name} ${w}: ${JSON.stringify(got)}; frame ${(await tab.ev(`${H}.api.time(30)`)).frame.toFixed(2)} ms`);
      }
    } finally { await tab.close(); }
  }
  console.log(`pictures in ${OUT}`);
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
