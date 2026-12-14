#!/usr/bin/env node
// The courtyard sprite sheet: every part, interior and state, care detail, yard feature, litter, resident and animal the
// art kit draws, labelled, on one PNG, plus every building of the vault under test put together by the kit (its care step
// and window states from the model). For looking at the art by eye, round by round.
//   node views/scripts/courtyard_sheet.js [--out <file.png>] [--scale <n>] [--only <group words>] [--vault [dir]]
//   --only windows,litter   just the groups whose names hold one of the words (a close-up)
//   default out: .out/courtyard-sheet.png (repo root), scale 3
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as kit from "../src/courtyard/art/kit.js";
import { Sprite, text, textWidth } from "../src/courtyard/art/sprite.js";
import { PALETTE } from "../src/courtyard/art/palette.js";

const require = createRequire(import.meta.url), { png } = require("./png.cjs");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg("--out", path.join(ROOT, ".out", "courtyard-sheet.png"))), SCALE = Number(arg("--scale", 3));

// the vault's buildings through the real model (the sample vault unless --vault), so the sheet shows what the scene will
async function vaultBuildings() {
  try {
    const env = require(path.join(ROOT, "tests", "env.js")), build = require(path.join(ROOT, "build.js"));
    const { courtyardModel } = await import("../src/courtyard/model.js"), { vaultGraphHost } = await import("../src/courtyard/host.js");
    const R = new Function(`${build.rulesSource(env.rules)}\n${fs.readFileSync(path.join(ROOT, "src", "core", "actions.js"), "utf8")}; return { VGRules, VGActions };`)();
    const data = env.data(), rules = env.rules.courtyard ? env.rules : { ...env.rules, courtyard: build.loadRules().courtyard };
    if (!env.rules.courtyard) console.log("(the vault's rules have no courtyard block yet: its buildings use the one in config/rules.json)");
    return courtyardModel({ data, rules, host: vaultGraphHost({ ...R, data }) }).buildings;
  } catch (e) { console.warn(`(no vault buildings on the sheet: ${e.message.split("\n")[0]})`); return []; }
}

const W = 600, PAD = 6, LABEL = 8, BG = "slate";
function layout(items) {
  // rows of labelled cells, a header line per group
  const cells = []; let x = PAD, y = PAD, rowH = 0, group = null, row = null;
  for (const it of items) {
    if (it.group !== group) { if (group !== null) { y += rowH + PAD; } x = PAD; rowH = 0; cells.push({ header: it.group, x, y }); y += 10; group = it.group; }
    if (it.row && it.row !== row) { if (row !== null) { y += rowH + 4; rowH = 0; } cells.push({ header: it.row, x: PAD, y: y + 4, small: true }); x = PAD + 70; }
    row = it.row || null;
    const cw = Math.max(it.sprite.w, textWidth(it.label)), ch = it.sprite.h + LABEL;
    if (x + cw > W - PAD) { x = PAD; y += rowH + 4; rowH = 0; }
    cells.push({ it, x, y, cw }); x += cw + 8; rowH = Math.max(rowH, ch);
  }
  return { cells, h: y + rowH + PAD };
}

const items = kit.catalogue();
for (const [name] of Object.entries(PALETTE)) { const s = new Sprite(14, 10).rect(0, 0, 14, 10, name); items.unshift({ group: "Palette", label: name.replace(/([A-Z])/g, " $1").slice(0, 10), sprite: s }); }
items.sort((a, b) => (a.group === "Palette" ? -1 : 0) - (b.group === "Palette" ? -1 : 0));
for (let step = 0; step < 5; step++) items.push({ group: "Care steps (low to high)", label: `care ${step}`, sprite: kit.building({ name: `Step ${step}`, look: { accent: "#3a8c80", material: "brick", roofShape: "gable", ground: "lobby", props: [] }, floors: 3, width: 3, careStep: step, door: { lit: step > 2 },
  windows: Array.from({ length: 9 }, (_, i) => ({ floor: Math.floor(i / 3), bay: i % 3, interior: ["bookshelf", "desk-lamp", "filing-cabinet"][i % 3], state: ["week", "month", "older", "year"][(i + step) % 4] })) }) });
for (const b of await vaultBuildings()) items.push({ group: "The vault's buildings", label: `${b.name} ${Math.round(b.care * 100)}%`, sprite: kit.building(b) });

const only = arg("--only", "").toLowerCase().split(",").filter(Boolean);
const shown = only.length ? items.filter(it => only.some(w => it.group.toLowerCase().includes(w))) : items;
const { cells, h } = layout(shown), sheet = new Sprite(W, h).rect(0, 0, W, h, BG);
for (const c of cells) {
  if (c.header) { text(sheet, c.header, c.x, c.y, c.small ? "greyLight" : "lampLight"); continue; }
  sheet.blit(c.it.sprite, c.x, c.y); text(sheet, c.it.label, c.x, c.y + c.it.sprite.h + 2, "chalk");
}
// scaled up by whole pixels, so each sprite pixel stays a crisp square
const out = new Uint8ClampedArray(W * SCALE * h * SCALE * 4);
for (let y = 0; y < h * SCALE; y++) for (let x = 0; x < W * SCALE; x++) { const i = (Math.floor(y / SCALE) * W + Math.floor(x / SCALE)) * 4, o = (y * W * SCALE + x) * 4; out[o] = sheet.data[i]; out[o + 1] = sheet.data[i + 1]; out[o + 2] = sheet.data[i + 2]; out[o + 3] = 255; }
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png(W * SCALE, h * SCALE, out));
console.log(`Wrote ${OUT} (${shown.length} sprites, ${W * SCALE} x ${h * SCALE})`);
