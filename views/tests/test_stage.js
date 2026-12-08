// The shared stage in a glow view: slanted edges are smoothed, and a flat colour reaches the screen as itself.
//   node tests/test_stage.js
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import cdp from "./cdp.cjs";
import { checks, skip } from "./kit.js";

const NAME = "stage", { ok, done } = checks(NAME);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// the real stage with one slanted, unlit square on it
const entry = `
  import { makeStage } from "./src/stage.js";
  import { Mesh, PlaneGeometry, BoxGeometry, SphereGeometry, MeshBasicMaterial, Matrix4, Vector3 } from "three";
  import { contactShade } from "./src/lit.js";
  // where the long side of a footprint's shade points, for a footprint turned a quarter
  window.turned = () => {
    const mesh = contactShade([{ x: 3, z: 5, w: 4, d: 1, a: Math.PI / 2 }]), m = new Matrix4();
    mesh.getMatrixAt(0, m);
    const side = new Vector3(0.5, 0, 0).applyMatrix4(m).sub(new Vector3().applyMatrix4(m));
    return [Math.abs(side.x), Math.abs(side.z)];
  };
  // a lit stage: a pale ground, a block standing on it and a ball of each material; read back as the picture's pixels
  window.lit = async (quality, kind) => {
    const el = document.createElement("div"); el.style.cssText = "width:400px;height:300px"; document.body.appendChild(el);
    const stage = makeStage(el, { bg: "#101014" }, { fog: false, quality, lit: true });
    const ground = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), stage.material("matte", "#b0b0b0"));
    const block = new Mesh(new BoxGeometry(4, 10, 4), stage.material("matte", "#b0b0b0")); block.position.y = 5;
    const ball = new Mesh(new SphereGeometry(3, 32, 24), stage.material(kind, "#c0c0c0")); ball.position.set(-9, 3, 4);
    ground.userData.backdrop = true; stage.scene.add(ground, block, ball, stage.contact([{ x: 0, z: 0, w: 4, d: 4 }]));
    stage.fit({ dist: 40, yaw: 0, pitch: 1.2 }); stage.orbit(0, 1.2, 40);
    const img = new Image(); img.src = stage.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    // the brightness where a point of the world is drawn
    const at = (px, py, pz) => { const v = block.position.clone().set(px, py, pz).project(stage.camera); const d = x.getImageData(Math.round((v.x + 1) / 2 * c.width) - 2, Math.round((1 - v.y) / 2 * c.height) - 2, 5, 5).data; let t = 0; for (let i = 0; i < d.length; i += 4) t += d[i] + d[i + 1] + d[i + 2]; return t / 75; };
    const out = { // the sun stands at (+x, up, +z): the shadow falls towards -x and -z
      shade: at(-4, 0, -4), open: at(0, 0, 6), near: at(0, 0, 2.4), far: at(0, 0, 6),
      ball: [at(-9, 6, 4), at(-9, 3, 7), at(-11, 3, 5)], shadows: stage.renderer.shadowMap.enabled, kinds: Object.keys(stage.kinds) };
    stage.dispose(); el.remove(); return out;
  };
  // a lit stage watching its own frames, each taking ms by the clock it is given: what it settles on after that many frames
  window.slow = (ms, frames) => {
    const el = document.createElement("div"); el.style.cssText = "width:200px;height:150px"; document.body.appendChild(el);
    let now = 0, odd = false;
    const stage = makeStage(el, { bg: "#101014" }, { fog: false, quality: "full", watch: true, lit: true, glow: { strength: 0.3, radius: 0.4, threshold: 0.85 }, clock: () => (now += (odd = !odd) ? 0 : ms) });
    stage.scene.add(new Mesh(new BoxGeometry(4, 4, 4), stage.material("matte", "#b0b0b0")));
    stage.fit({ dist: 20, yaw: 0.5, pitch: 0.4 }); stage.orbit(0.5, 0.4, 20);
    for (let i = 0; i < frames; i++) stage.render();
    const png = stage.snapshot(), out = { level: stage.quality, ratio: stage.renderer.getPixelRatio(), shadows: stage.renderer.shadowMap.enabled, drawn: png.length > 500 };
    stage.dispose(); el.remove(); return out;
  };
  window.draw = async (color, glow, quality = "full") => {
    const el = document.createElement("div"); el.style.cssText = "width:400px;height:300px"; document.body.appendChild(el);
    const stage = makeStage(el, { bg: "#101014" }, { fog: false, glow, quality });
    const square = new Mesh(new PlaneGeometry(10, 10), new MeshBasicMaterial({ color })); square.rotation.z = 0.3; stage.scene.add(square);
    stage.fit({ dist: 30, yaw: 0, pitch: 0 }); stage.orbit(0, 0, 30);
    const img = new Image(); img.src = stage.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, at = (i, y) => [0, 1, 2].map(k => d[(y * c.width + i) * 4 + k]);
    const far = (a, b) => Math.max(...a.map((v, k) => Math.abs(v - b[k])));
    const middle = at(c.width >> 1, c.height >> 1), bg = at(1, 1);
    let between = 0, rows = 0;   // pixels part way from the background to the square, over the rows that cross it
    for (let y = 0; y < c.height; y++) { let on = false; for (let i = 0; i < c.width; i++) { const p = at(i, y); if (far(p, middle) < 6) on = true; else if (far(p, bg) > 8) between++; } if (on) rows++; }
    const level = stage.quality; stage.dispose(); el.remove();
    return { middle, between, rows, level };
  };`;
const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: root }, bundle: true, write: false, format: "iife", logLevel: "silent" });
const code = bundle.outputFiles[0].text.split("</script").join("<" + String.fromCharCode(92) + "/script");
const page = await cdp.open({ html: `<!doctype html><meta charset="utf-8"><body><script>${code}</script>` });
if (!page) skip(NAME);
const GLOW = { strength: 0.6, radius: 0.5, threshold: 0.85 };
// topic colours, a bright accent among them
const COLOURS = ["#4e79a7", "#f28e2b", "#59a14f", "#e15759", "#b07aa1", "#facc15"];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
try {
  for (const colour of COLOURS) {
    const m = await page.ev(`window.draw("${colour}", ${JSON.stringify(GLOW)})`);
    ok(m.rows > 100, `${colour}: the square is drawn (${m.rows} rows)`);
    const off = Math.max(...m.middle.map((v, k) => Math.abs(v - rgb(colour)[k])));
    ok(off <= 12, `${colour}: reaches the screen as itself (drawn ${m.middle.join(",")}, ${off} levels off)`);
    ok(m.between > m.rows, `${colour}: slanted edges are smoothed (${m.between} part-way pixels over ${m.rows} rows)`);
  }
  // the headless browser draws in software: left to choose, the stage is plain and smooths nothing
  const own = await page.ev(`window.draw("${COLOURS[0]}", ${JSON.stringify(GLOW)}, null)`);
  ok(own.level === "plain" && own.between < own.rows / 4, `in software the stage chooses plain, with no smoothing (${own.level}, ${own.between} part-way pixels over ${own.rows} rows)`);
  const full = await page.ev('window.lit("full", "matte")'), plain = await page.ev('window.lit("plain", "matte")');
  ok(full.shadows && full.shade < full.open * 0.8, `the block casts a shadow on the ground (${full.shade.toFixed(0)} in it, ${full.open.toFixed(0)} in the open)`);
  ok(!plain.shadows && Math.abs(plain.shade - plain.open) < plain.open * 0.1, `plain casts none (${plain.shade.toFixed(0)} against ${plain.open.toFixed(0)})`);
  ok(full.near < full.far * 0.92, `the ground darkens where the block meets it (${full.near.toFixed(0)} beside it, ${full.far.toFixed(0)} away)`);
  ok(["matte", "metal", "glass", "light"].every(k => full.kinds.includes(k)), `the material kit has matte, metal, glass and light (${full.kinds.join(", ")})`);
  const [alongX, alongZ] = await page.ev("window.turned()");
  ok(alongZ > 1 && alongX < 0.01, `a turned building's shade turns with it (${alongX.toFixed(2)} across, ${alongZ.toFixed(2)} along)`);
  const metal = await page.ev('window.lit("full", "metal")'), lamp = await page.ev('window.lit("full", "light")');
  ok(metal.ball.some((v, i) => Math.abs(v - full.ball[i]) > 20), `metal reflects its surroundings, unlike matte (${metal.ball.map(Math.round)} against ${full.ball.map(Math.round)})`);
  ok(Math.max(...lamp.ball) - Math.min(...lamp.ball) < 8, `a light is the same bright on every side (${lamp.ball.map(Math.round)})`);
  const quick = await page.ev("window.slow(8, 60)"), once = await page.ev("window.slow(50, 25)"), twice = await page.ev("window.slow(50, 45)");
  ok(quick.level === "full" && quick.shadows, `quick frames keep the full quality (${quick.level})`);
  ok(once.level === "light" && once.shadows && once.drawn, `slow frames step down once (${once.level})`);
  ok(twice.level === "plain" && !twice.shadows && twice.ratio === 1 && twice.drawn, `still slow, they step down to plain: no shadows, one pixel a pixel (${twice.level}, ${twice.ratio})`);
  const night = "#14161e", sky = await page.ev(`window.draw("${night}", ${JSON.stringify(GLOW)})`);
  ok(sky.middle.every((v, k) => v < rgb(night)[k]), `${night}: a night colour stays deep, not greyed (drawn ${sky.middle.join(",")})`);
} catch (e) {
  ok(false, "the test itself failed: " + e.message);
} finally {
  await page.close();
}
done();
