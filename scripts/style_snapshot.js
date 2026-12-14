#!/usr/bin/env node
// Records how Vault HQ looks, as computed styles, so a CSS reorganisation can be proved to change nothing.
//
//   node scripts/style_snapshot.js save <file.json>      every screen and layout at 390, 1100 and 1700 px, from the current dist/
//   node scripts/style_snapshot.js diff <a.json> <b.json> what differs (element, property, before, after); exits 1 when anything does
//
// Run `npm run build` first. Why it works: the browser's computed style is the final answer after every rule and override,
// so two builds with the same computed styles on every element look the same, whatever order their CSS is written in.
const fs = require("fs");
const { openPage, sleep } = require("../tests/kit");
const env = require("../tests/env");

const PROPS = ["display", "position", "width", "height", "margin", "padding", "font-size", "font-weight", "font-family", "line-height", "color",
  "background-color", "border-top", "border-bottom", "border-left", "border-right", "border-radius", "box-shadow", "flex", "flex-wrap", "flex-direction",
  "grid-template-columns", "gap", "justify-content", "align-items", "visibility", "opacity", "overflow", "white-space", "text-transform", "letter-spacing", "order", "min-height"];
const WIDTHS = [390, 1100, 1700];
// [screen, layout, what to open]: the screens, then the task panel, a dialog and the Customise menu, whose rules are styled apart
const OPEN = {
  panel: `document.querySelector(".vg-hq-main .vg-hq-item").click()`,
  dialog: `[...document.querySelectorAll(".vg-hq-main button")].find(b => b.textContent.trim() === "Plan my day").click()`,
  custom: `document.querySelector(".vg-hq-custom").open = true`,
  editor: `document.querySelector(".vg-hq-custom").open = true; const s = document.querySelector('.vg-hq-custom select[data-key="Colour"]'); s.value = "obsidian"; s.dispatchEvent(new Event("change", { bubbles: true })); setTimeout(() => document.querySelector("[data-editcolors]").click(), 100)`,
};
const VIEWS = [["today", "todo"], ["today", "front"], ["work", "front"], ["past", "front"],
  ["today", "front", "panel"], ["work", "front", "panel"], ["today", "front", "dialog"], ["today", "front", "custom"], ["today", "front", "editor"]];

async function save(out) {
  const tab = await openPage({ html: env.hqPage("") });
  if (!tab) throw new Error("no Chrome: the snapshot needs it");
  if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
  const all = {};
  for (const w of WIDTHS) for (const [screen, layout, open] of VIEWS) {
    const mobile = w < 600;
    await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile });
    await tab.ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { now: new Date("2026-10-28T12:00:00"), api: { fetchText: async () => "" }, layout: ${JSON.stringify(layout)}, paper: "night", screen: ${JSON.stringify(screen)} }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); document.querySelectorAll(".vg-hq details").forEach(d => { d.open = true; }); })()`);
    await sleep(300);
    if (open) { await tab.ev(`(() => { ${OPEN[open]}; })()`); await sleep(350); }
    all[`${w}/${screen}/${layout}${open ? "/" + open : ""}`] = await tab.ev(`(() => {
      const props = ${JSON.stringify(PROPS)}, out = {};
      const path = e => { const p = []; for (let x = e; x && !x.classList?.contains("vg-hq-root") && x.id !== "hq"; x = x.parentElement) { const i = x.parentElement ? [...x.parentElement.children].indexOf(x) : 0; p.unshift(x.tagName.toLowerCase() + (x.className && typeof x.className === "string" ? "." + x.className.trim().split(/\\s+/).join(".") : "") + ":" + i); } return p.join(">"); };
      const root = document.querySelector(".vg-hq");
      [root, ...root.querySelectorAll("*")].forEach(e => { const s = getComputedStyle(e); out[path(e)] = props.map(k => s.getPropertyValue(k)).join("|"); });
      return out;
    })()`);
  }
  await tab.close();
  fs.writeFileSync(out, JSON.stringify(all));
  console.log(`saved ${Object.values(all).reduce((n, v) => n + Object.keys(v).length, 0)} elements in ${Object.keys(all).length} views to ${out}`);
}

function diff(a, b) {
  const A = JSON.parse(fs.readFileSync(a, "utf8")), B = JSON.parse(fs.readFileSync(b, "utf8")), lines = [];
  for (const view of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const x = A[view] || {}, y = B[view] || {};
    for (const el of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (x[el] === y[el] || el.includes("vg-hq-colourideas")) continue;   // the editor's ideas are random each time it opens
      if (!x[el] || !y[el]) { lines.push(`${view}  ${el.split(">").slice(-2).join(">")}  ${x[el] ? "gone" : "new"}`); continue; }
      const p = x[el].split("|"), q = y[el].split("|");
      PROPS.forEach((k, i) => { if (p[i] !== q[i]) lines.push(`${view}  ${el.split(">").slice(-2).join(">")}  ${k}: ${p[i]} -> ${q[i]}`); });
    }
  }
  console.log(lines.length ? lines.slice(0, 200).join("\n") + (lines.length > 200 ? `\n... and ${lines.length - 200} more` : "") : "no difference");
  process.exitCode = lines.length ? 1 : 0;
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === "save" && args[0]) save(args[0]).catch(e => { console.error("snapshot failed: " + e.message); process.exit(2); });
else if (cmd === "diff" && args[1]) diff(args[0], args[1]);
else { console.error("usage: node scripts/style_snapshot.js save <file.json> | diff <a.json> <b.json>"); process.exit(2); }
