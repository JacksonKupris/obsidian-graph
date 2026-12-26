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
  // notes: the lights are painted into the disc, and pointing at one names it, also where gravity has moved its image
  const found = await ev(`(() => { const b = window.blackhole, files = Array.from({ length: 300 }, (_, i) => ({ path: (i % 3 ? "Work/" : "Home/") + "Note " + i + ".md", changed: Date.now() - i * 3600000, text: "[[Note " + (i % 7) + "]]" }));
    const at = { held: true, test: 0, bend: 1, beam: 1, yaw: 0.4, pitch: 0.5, dist: 22, scale: 1 };
    b.draw({ ...at, notes: 0 }); const off = b.pixels(); b.load(files, "Vault"); b.draw({ ...at, notes: 1 }); const on = b.pixels();
    const cv = document.getElementById("view"), spots = [];
    for (let y = 0; y < on.h; y += 3) for (let x = 0; x < on.w; x += 3) { const i = (y * on.w + x) * 4; if (on.px[i + 2] - off.px[i + 2] > 90) spots.push([x * cv.clientWidth / on.w, (on.h - 1 - y) * cv.clientHeight / on.h]); }
    const named = spots.filter(([x, y]) => b.pick(x, y)).length;
    b.draw({ notes: 0 }); const none = spots.length ? b.pick(...spots[0]) : "no spots";
    b.draw({ notes: 1 });
    return { spots: spots.length, named, none, count: document.getElementById("count").textContent.slice(0, 16) }; })()`);
  ok(found.spots > 100, `note lights show in the disc (${found.spots} points)`);
  ok(found.named > found.spots * 0.8, `pointing at a light names its note (${found.named} of ${found.spots})`);
  same("with notes off nothing is named", found.none, null);
  same("the count line", found.count, "300 of 300 notes");
  await shot("black-hole-notes");
  await ev("window.blackhole.draw({ notes: 0 })");
  same("the facts for the default mass", await ev("document.getElementById('facts').textContent.startsWith('4.0 million Suns')"), true);
  same("the switches and sliders wait behind Settings", await ev("[document.getElementById('settings').hidden, document.getElementById('set').click(), document.getElementById('settings').hidden, document.getElementById('mass').getBoundingClientRect().width > 0]"), [true, null, false, true]);
  await ev("document.getElementById('set').click()");
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 560, deviceScaleFactor: 1, mobile: true });
  await ev("document.getElementById('what').click()");
  same("on a small phone, About stops above the buttons and its last line can be reached", await ev("(() => { const a = document.getElementById('about'), b = document.getElementById('bar').getBoundingClientRect(); a.scrollTop = 1e6; const last = a.lastElementChild.getBoundingClientRect(); return [a.getBoundingClientRect().bottom <= b.top, last.bottom <= b.top]; })()"), [true, true]);
  await ev("document.getElementById('what').click()"); await send("Emulation.clearDeviceMetricsOverride");
  await ev("window.blackhole.draw({ beam: 1, scale: 1 })"); await shot("black-hole");
  await ev("window.blackhole.draw({ pitch: 0.55, dist: 26 })"); await shot("black-hole-above");
  await ev("window.blackhole.draw({ bend: 0, pitch: 0.12 })"); await shot("black-hole-flat");
} catch (e) { ok(false, "threw: " + e.message); }
await tab.close();
done();
