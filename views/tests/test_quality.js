// The quality levels: one rule for how much drawing a computer can afford, and the stage following it.
//   node tests/test_quality.js
import { checks } from "./kit.js";
import { LEVELS, qualityOf, measured } from "../src/quality.js";

const { ok, same, done } = checks("quality");

same("a graphics card on a computer draws in full", qualityOf({ gpu: "ANGLE (NVIDIA GeForce RTX 3070 Direct3D11)" }), "full");
same("a phone draws lighter", qualityOf({ gpu: "Adreno (TM) 730", phone: true }), "light");
for (const gpu of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)", "llvmpipe (LLVM 15.0.7, 256 bits)", "Microsoft Basic Render Driver"]) same(`drawing in software is plain: ${gpu.slice(0, 40)}`, qualityOf({ gpu }), "plain");
ok(LEVELS.plain.samples === 0 && LEVELS.plain.shadows === 0 && LEVELS.plain.ratio === 1, "plain smooths nothing, casts no shadows and draws one pixel a pixel");
ok(LEVELS.full.samples > 0 && LEVELS.full.shadows > LEVELS.light.shadows && LEVELS.light.shadows > 0 && LEVELS.full.ratio > LEVELS.light.ratio, "each level up costs more");
const times = (ms, n = 30) => Array(n).fill(ms);
same("slow frames drop one level", measured("full", times(50)), "light");
same("and the next", measured("light", times(50)), "plain");
same("plain is the floor", measured("plain", times(50)), "plain");
same("quick frames keep the level", measured("full", times(12)), "full");
same("too few frames decide nothing", measured("full", times(50, 5)), "full");
same("a few long stalls decide nothing", measured("full", [...times(12), 400, 400, 400]), "full");
done();
