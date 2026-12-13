#!/usr/bin/env node
// Photograph the whole of Vault HQ: every screen, one picture per screenful all the way down, then with the lists
// opened, and every panel and dialog, at phone, laptop and wide sizes. For looking at it, and for persona runs: a
// problem below the first screenful is invisible in a top-of-page screenshot.
//   node scripts/hq_tour.js <out folder> [--vault <vault>] [--paper warm|white|stone|night] [--sizes 390,1100,1700] [--layout front|list|day|one|board|compact|systems]
// Needs a build (npm run build) and Chrome. Without --vault it uses the sample vault. Nothing is written to a vault.
const path = require("path"), fs = require("fs");
const env = require("../tests/env"), kit = require("../tests/kit");

const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : process.argv[i + 1]; };
const out = process.argv[2];
if (!out || out.startsWith("--")) { console.error("Say where the pictures go: node scripts/hq_tour.js <out folder> [--vault <vault>]"); process.exit(1); }
const paper = arg("paper", "warm"), sizes = arg("sizes", "390,1100,1700").split(",").map(Number);
const DEEPEST = 5;   // screenfuls per view; a longer one also gets its last

// every action HQ may call, doing nothing; the news is a made-up feed so no site is asked
const API = `{ openNote: () => {}, openDaily: async () => {}, openStandup: async () => {}, planLine: async () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {},
  setTaskStatus: async () => {}, setTasksStatus: async rows => rows.length, setProjectStatus: async () => {}, setProjectNext: async () => {},
  fetchText: async url => url.includes("api.open-meteo")
    ? JSON.stringify({ current: { temperature_2m: 41, weather_code: 3 }, daily: { time: ["2026-12-08", "2026-12-09"], weather_code: [3, 61], temperature_2m_max: [45, 40], temperature_2m_min: [33, 30], precipitation_probability_max: [10, 70] } })
    : "<rss><channel>" + [1, 2].map(n => "<item><title>A made-up headline about databases and servers, part " + n + "</title><link>https://example.com/" + encodeURIComponent(url) + n + "</link><pubDate>Tue, 08 Dec 2026 0" + n + ":00:00 GMT</pubDate></item>").join("") + "</channel></rss>" }`;
const layout = arg("layout", "front");   // --layout list|day|one|board|compact|systems photographs another To do layout
const OPTS = `api: ${API}, layout: ${JSON.stringify(layout)}, paper: ${JSON.stringify(paper)}, world: { town: { name: "Springfield", lat: 39.8, lon: -89.6 } },`;

// what can be opened on Today: [picture name, how to open it]
const OPENED = [
  ["panel-task", `document.querySelector(".vg-hq-also .vg-hq-item, .vg-hq-leadrow")?.click()`],
  ["panel-news", `document.querySelector(".vg-hq-news .vg-hq-item")?.click()`],
  ["dialog-focus", `press("Focus")`], ["dialog-plan", `press("Plan my day")`], ["dialog-wrap", `press("Wrap up")`],
  ["dialog-feeds", `press("Choose feeds")`], ["dialog-weather", `document.querySelector(".vg-hq-weather")?.click()`],
  ["menu-customise", `document.querySelectorAll(".vg-hq-custom").forEach(d => { d.open = true; })`],
  ["menu-search", `(() => { const s = document.querySelector(".vg-hq-search"); s.focus(); s.value = "a"; s.dispatchEvent(new Event("input")); })()`],
];
const PRESS = `const press = label => { const b = [...document.querySelectorAll(".vg-hq button")].find(x => x.textContent.trim() === label && x.offsetWidth); if (b) { b.focus(); b.click(); } };`;

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const tab = await kit.openPage({ html: env.hqPage(OPTS) });
  const made = [];
  const snap = async name => {
    await kit.sleep(400);
    const shot = await tab.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(out, name + ".png"), Buffer.from(shot.data || shot.result.data, "base64"));
    made.push(name);
  };
  const mount = screen => tab.ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { ${OPTS} mobile: innerWidth < 500 }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`);
  const scrollDown = async tag => {
    const [height, view] = await tab.ev(`(() => { const m = document.querySelector(".vg-hq-main"); m.scrollTop = 0; return [m.scrollHeight, m.clientHeight]; })()`);
    const pages = Math.max(1, Math.ceil(height / view));
    for (let n = 0; n < Math.min(pages, DEEPEST); n++) { await tab.ev(`document.querySelector(".vg-hq-main").scrollTop = ${n * (view - 60)}`); await snap(`${tag}-${n + 1}`); }
    if (pages > DEEPEST) { await tab.ev(`document.querySelector(".vg-hq-main").scrollTop = 1e9`); await snap(`${tag}-end`); }
    console.log(`${tag}: ${pages} screenful${pages === 1 ? "" : "s"}`);
  };
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 60000)) throw new Error("HQ did not mount: run npm run build first");
    for (const w of sizes) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: w < 500 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 500 });
      for (const screen of ["today", "work", "past"]) {
        await mount(screen); await kit.sleep(300);
        await scrollDown(`${w}-${screen}`);
        for (let i = 0; i < 3; i++) await tab.ev(`document.querySelectorAll(".vg-hq-main details").forEach(d => { d.open = true; })`);
        await scrollDown(`${w}-${screen}-opened`);
      }
      for (const [name, open] of OPENED) {
        await mount("today"); await kit.sleep(400);
        await tab.ev(`(() => { ${PRESS} ${open}; })()`);
        await snap(`${w}-${name}`);
      }
      await mount("work"); await tab.ev(`document.querySelector(".vg-hq-columns .vg-hq-item, .vg-hq-main .vg-hq-item")?.click()`); await snap(`${w}-panel-project`);
    }
    console.log(`${made.length} pictures in ${out}`);
  } finally { await tab.close(); }
})().catch(e => { console.error("Tour failed:", e.message); process.exit(1); });
