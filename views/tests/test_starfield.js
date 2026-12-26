// The star field: a picture layer that draws what a host gives it (where each note is, the links between them) as lights in
// the black hole's sky. The host keeps positions, picking and every action.
//   node tests/test_starfield.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "starfield", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page;
try {
  await ev(`(() => { if (window.__views) window.__views.dispose(); window.__views = null; const host = document.getElementById("host"); host.textContent = "";
    window.__f = window.VaultGraphViews.starField(host);
    window.__draw = o => window.__f.draw({ w: 400, h: 300, yaw: 0, pitch: 0, stars: [], links: [], ...o });
    window.__lum = (x, y) => { const p = window.__f.pixel(x, y); return p[0] + p[1] + p[2]; }; return 1; })()`);
  const at = (o, x, y) => ev(`(() => { window.__draw(${JSON.stringify(o)}); return window.__f.pixel(${x}, ${y}); })()`);
  const star = { x: 100, y: 80, r: 12, color: [1, 0.2, 0.1], a: 1, kind: 0 };
  const mid = await at({ stars: [star] }, 100, 80);
  ok(mid[0] > 180 && mid[0] > mid[2] + 60, `a star is lit where the host put it, in its colour (${mid})`);
  const beside = await at({ stars: [star] }, 100, 80 + 17), none = await at({}, 100, 80 + 17);
  ok(beside[0] > none[0] + 8, `its light spills past its edge (${beside[0]} against ${none[0]})`);
  const up = await at({ stars: [star] }, 100, 220);
  ok(up[0] < 90, `and not at the mirrored point: y runs down, as on the host's canvas (${up})`);
  same("a faded star is dimmer than a full one", await ev(`(() => { window.__draw({ stars: [${JSON.stringify(star)}] }); const full = window.__lum(100, 80); window.__draw({ stars: [${JSON.stringify({ ...star, a: 0.15 })}] }); return window.__lum(100, 80) < full * 0.6; })()`), true);
  const link = { x1: 20, y1: 150, x2: 380, y2: 150, color: [0.4, 0.8, 1], a: 0.8 };
  const on = await at({ links: [link] }, 200, 150), off = await at({}, 200, 150);
  ok(on[2] > off[2] + 40, `a link is drawn between its two ends (${on[2]} against ${off[2]})`);
  const hollow = await at({ stars: [{ ...star, r: 20, kind: 1 }] }, 100, 80);
  ok(hollow[0] < 90, `a note not yet written is a ring, dark inside (${hollow})`);
  const haze = await at({ stars: [{ ...star, r: 40, a: 0.2, kind: 4 }] }, 100, 80);
  ok(haze[0] > none[0] + 10 && haze[0] < 120 && haze[0] > haze[2], `a topic's glow is a soft tint with no white heart (${haze})`);
  same("the host can ask whether the picture was lost", await ev(`window.__f.lost()`), false);
  // the whole picture is read at once: pixel() draws the frame again for each point, too slow for thousands without a graphics card
  const sky = await ev(`(() => { const count = yaw => { window.__draw({ yaw }); const from = window.__f.canvas, copy = document.createElement("canvas"); copy.width = from.width; copy.height = from.height;
    const g = copy.getContext("2d"); g.drawImage(from, 0, 0); const px = g.getImageData(0, 0, copy.width, copy.height).data, k = from.width / 400, lit = [];
    for (let y = 2; y < 300; y += 2) for (let x = 2; x < 400; x += 2) { const i = (Math.round(y * k) * copy.width + Math.round(x * k)) * 4; if (px[i] + px[i + 1] + px[i + 2] > 120) lit.push(x + "," + y); } return lit; };
    const a = count(0), b = count(0.5); return { stars: a.length, moved: a.join() !== b.join() }; })()`);
  ok(sky.stars > 3, `there are far stars behind (${sky.stars} points)`);
  ok(sky.moved, "and they swing as the host turns");
  same("many at once", await ev(`(() => { window.__draw({ stars: Array.from({ length: 5000 }, (_, i) => ({ x: i % 400, y: i % 300, r: 3, color: [1, 1, 1], a: 1, kind: 0 })) }); return window.__f.info().stars; })()`), 5000);
  same("disposed, it leaves no canvas", await ev(`(() => { window.__f.dispose(); return document.querySelectorAll("#host canvas").length; })()`), 0);
  same("no errors", await page.errors(), []);
} finally { await page.close(); }
done();
