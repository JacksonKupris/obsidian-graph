#!/usr/bin/env node
// What every element on every HQ screen actually looks like, as text: for proving a stylesheet cleanup changed nothing.
//   node scripts/hq_styles.js before.txt   (change hq.css, npm run build)   node scripts/hq_styles.js after.txt
// then compare the two files. Uses the sample vault; needs a build and Chrome.
const fs = require("fs");
const env = require("../tests/env"), kit = require("../tests/kit");

const out = process.argv[2];
if (!out) { console.error("Say which file to write: node scripts/hq_styles.js <file>"); process.exit(1); }
const API = `{ openNote: () => {}, openDaily: async () => {}, openStandup: async () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => true, setTasksStatus: async r => r.length, setProjectNext: async () => {}, setProjectStatus: async () => {}, planLine: async () => {},
  fetchText: async () => "<rss><channel><item><title>A headline about servers</title><link>https://example.com/a</link></item></channel></rss>" }`;
const PROPS = ["display", "position", "top", "right", "bottom", "left", "width", "height", "min-height", "max-height", "max-width", "margin", "padding", "color", "background-color", "border", "border-radius", "box-shadow", "font-family", "font-size", "font-weight", "line-height", "text-align", "white-space", "overflow", "flex", "flex-wrap", "flex-direction", "align-items", "justify-content", "order", "gap", "grid-template-columns", "grid-column", "grid-row", "opacity", "text-indent", "scrollbar-width", "-webkit-line-clamp", "content"];
const DUMP = `(() => { const props = ${JSON.stringify(PROPS)}, lines = [];
  document.querySelectorAll(".vg-hq, .vg-hq *").forEach((e, i) => { for (const pseudo of [null, "::before", "::after"]) { const s = getComputedStyle(e, pseudo); if (pseudo && s.content === "none") continue;
    lines.push(i + " " + e.tagName + "." + (typeof e.className === "string" ? e.className : "") + (pseudo || "") + " " + props.map(p => p + "=" + s.getPropertyValue(p)).join(";")); } });
  return lines.join("\\n"); })()`;
const STATES = [["", ""], ["panel", `document.querySelector(".vg-hq-main .vg-hq-item")?.click()`], ["review", `[...document.querySelectorAll(".vg-hq button")].find(b => b.textContent.startsWith("Review ") && b.offsetWidth)?.click()`],
  ["wrap", `[...document.querySelectorAll(".vg-hq button")].find(b => b.textContent === "End of day")?.click()`], ["feeds", `[...document.querySelectorAll(".vg-hq button")].find(b => b.textContent === "Choose feeds")?.click()`]];

(async () => {
  const tab = await kit.openPage({ html: env.hqPage("") });
  const parts = [];
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 60000)) throw new Error("HQ did not mount: run npm run build first");
    await tab.ev(`(() => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}"; document.head.append(s); })()`);
    for (const [w, mobile] of [[390, true], [660, false], [860, false], [1100, false], [1700, false]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile });
      for (const screen of ["today", "work", "past"]) for (const [name, open] of STATES) {
        if (name && name !== "panel" && screen !== "today") continue;
        await tab.ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: ${API}, layout: "front", paper: "night", mobile: ${mobile}, now: new Date("2026-12-08T11:00"), world: { town: { name: "Springfield", lat: 1, lon: 1 } } }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`);
        await kit.sleep(250);
        if (!name) for (let i = 0; i < 3; i++) await tab.ev(`document.querySelectorAll(".vg-hq details").forEach(d => { d.open = true; })`);
        if (open) await tab.ev(`(() => { ${open}; })()`);
        await kit.sleep(250);
        parts.push(`#### ${w} ${screen} ${name || "opened"}\n` + await tab.ev(DUMP));
      }
    }
    fs.writeFileSync(out, parts.join("\n"));
    console.log(`${parts.length} states written to ${out}`);
  } finally { await tab.close(); }
})().catch(e => { console.error("Failed:", e.message); process.exit(1); });
