#!/usr/bin/env node
// One yard of the courtyard scene as a PNG, drawn in Node by the same picture() the scene uses: every layer flattened at
// rest (no drag), for looking at the scene by eye without a browser.
//   node views/scripts/courtyard_picture.js [--yard <n>] [--width <px> --height <px>] [--scale <n>] [--out <file.png>] [--vault [dir]]
//   --width/--height  the native size of the view (default the 480 x 270 core); default out: .out/courtyard-yard<n>.png
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { picture, CORE_W, CORE_H } from "../src/courtyard/picture.js";
import { Sprite } from "../src/courtyard/art/sprite.js";
import { vaultModel, ROOT } from "./courtyard_vault.js";

const require = createRequire(import.meta.url), { png } = require("./png.cjs");
const arg = (name, d) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : d; };
const yard = Number(arg("--yard", 0)), SCALE = Number(arg("--scale", 2)), VW = Number(arg("--width", CORE_W)), VH = Number(arg("--height", CORE_H));
const OUT = path.resolve(arg("--out", path.join(ROOT, ".out", `courtyard-yard${yard}.png`)));
const model = await vaultModel();
const side = Math.max(0, Math.ceil((VW - CORE_W) / 2)), ext = { left: side, right: side, top: Math.max(0, VH - CORE_H), bottom: 0 };
const t = performance.now(), pic = picture(model, yard, ext);
const W = pic.layers[0].sprite.w, H = pic.layers[0].sprite.h, flat = new Sprite(W, H);
for (const l of pic.layers) flat.blit(l.sprite, 0, 0);
const out = new Uint8ClampedArray(W * SCALE * H * SCALE * 4);
for (let y = 0; y < H * SCALE; y++) for (let x = 0; x < W * SCALE; x++) { const i = (Math.floor(y / SCALE) * W + Math.floor(x / SCALE)) * 4, o = (y * W * SCALE + x) * 4; out[o] = flat.data[i]; out[o + 1] = flat.data[i + 1]; out[o + 2] = flat.data[i + 2]; out[o + 3] = 255; }
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png(W * SCALE, H * SCALE, out));
console.log(`Wrote ${OUT}: yard ${yard + 1} of ${model.yards.length}, ${pic.placed.length} buildings, ${pic.anchors.length} things to press, composed in ${Math.round(performance.now() - t)} ms`);
