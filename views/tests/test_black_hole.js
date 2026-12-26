// The black hole showcase page (showcase/black-hole.html) in headless Chrome: its shaders compile and draw, and the
// black circle is the size physics says: rays with impact parameter under 3*sqrt(3)/2 horizon radii never escape.
//   node tests/test_black_hole.js [--shots dir]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cdp from "./cdp.cjs";
import { checks, skip } from "./kit.js";

const NAME = "black hole", { ok, same, done } = checks(NAME);
const tab = await cdp.open({ html: fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "showcase", "black-hole.html"), "utf8") });
if (!tab) skip(NAME);
const { ev, send } = tab;
const shotsAt = process.argv.indexOf("--shots");
const shot = async name => {
  if (shotsAt < 0) return;
  const r = await send("Page.captureScreenshot", { format: "png" });
  fs.mkdirSync(process.argv[shotsAt + 1], { recursive: true });
  fs.writeFileSync(path.join(process.argv[shotsAt + 1], name + ".png"), Buffer.from((r.result || r).data, "base64"));
};

try {
  ok(await tab.waitFor("!!window.blackhole", 30000), "the page starts (shaders compile)");
  // white sky, no disc: what stays black is the hole's shadow
  const measure = bend => ev(`(() => { const b = window.blackhole; b.draw({ held: true, test: 1, scale: 1, yaw: 0, pitch: 0, dist: 20, bend: ${bend} });
    const { w, h, red } = b.row(); let n = 0; for (let x = w >> 1; x < w && red[x] < 128; x++) n++; let m = 0; for (let x = (w >> 1) - 1; x >= 0 && red[x] < 128; x--) m++;
    return { w, h, half: (n + m) / 2 }; })()`);
  const u = 1 / 20, sin = u / Math.sqrt(4 / 27 + u ** 3);
  const want = (p, angleTan) => (angleTan / (0.55 * Math.max(1, Math.min(2.1, (1.3 * p.h) / p.w)))) * (p.h / 2);
  const bent = await measure(1), shadow = want(bent, Math.tan(Math.asin(sin)));
  ok(Math.abs(bent.half - shadow) < shadow * 0.04 + 2, `the shadow is ${bent.half} px in radius, physics says ${shadow.toFixed(1)}`);
  const straight = await measure(0), bare = want(straight, Math.tan(Math.asin(1 / 20)));
  ok(Math.abs(straight.half - bare) < bare * 0.08 + 2, `with bending off the hole is its own size: ${straight.half} px, want ${bare.toFixed(1)}`);

  // the real picture: lit, and brighter on the side coming toward the eye
  const sides = beam => ev(`(() => { const b = window.blackhole; b.draw({ held: true, test: 0, bend: 1, beam: ${beam}, yaw: 0.4, pitch: 0.12, dist: 22 }); const { red } = b.row(), half = red.length >> 1;
    const sum = a => a.reduce((s, v) => s + v, 0); return [sum(red.slice(0, half)), sum(red.slice(half))]; })()`);
  const [left, right] = await sides(1), [l0, r0] = await sides(0);
  ok(left + right > 2000, `the disc is drawn (${left + right})`);
  ok(right / left > (r0 / l0) * 1.5, `the side coming toward you (right) is brighter: ${(right / left).toFixed(2)} against ${(r0 / l0).toFixed(2)} without`);
  same("the facts for the default mass", await ev("document.getElementById('facts').textContent.startsWith('4.0 million Suns')"), true);
  await ev("window.blackhole.draw({ beam: 1, scale: 1 })"); await shot("black-hole");
  await ev("window.blackhole.draw({ pitch: 0.55, dist: 26 })"); await shot("black-hole-above");
  await ev("window.blackhole.draw({ bend: 0, pitch: 0.12 })"); await shot("black-hole-flat");
} catch (e) { ok(false, "threw: " + e.message); }
await tab.close();
done();
