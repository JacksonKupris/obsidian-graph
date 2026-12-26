// The one light (light.js): the Black hole's glow and star sky, which every view with stars draws through.
//   node tests/test_light.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import cdp from "./cdp.cjs";
import { checks, skip } from "./kit.js";
import { GLOW } from "../src/light.js";
import { blackhole } from "../src/scenes/blackhole.js";
import { cosmos } from "../src/scenes/cosmos.js";

const NAME = "light", { ok, same, done } = checks(NAME);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

ok(blackhole.stage.glow === GLOW && cosmos.stage.glow === GLOW, "the Black hole and Cosmos glow the same way");
const src = path.join(root, "src"), copies = fs.readdirSync(src, { recursive: true })
  .filter(f => f.endsWith(".js") && fs.readFileSync(path.join(src, f), "utf8").includes("vec3 stars("));
same("the star sky is written once", copies, ["light.js"]);

// the real stage with nothing but its sky, seen level, read back above and below the horizon
const entry = `
  import { makeStage } from "./src/stage.js";
  window.stars = (stars, allRound) => {
    const el = document.createElement("div"); el.style.cssText = "width:600px;height:400px"; document.body.appendChild(el);
    const stage = makeStage(el, { bg: "#101014" }, { fog: false, quality: "full" });
    stage.sky({ top: "#02030a", haze: "#070b18", stars, allRound });
    stage.camera.position.set(0, 0, 10); stage.camera.lookAt(0, 0, 0);
    stage.render();
    const c = document.createElement("canvas"); c.width = 600; c.height = 400;
    const g = c.getContext("2d"); g.drawImage(stage.renderer.domElement, 0, 0, 600, 400);
    const d = g.getImageData(0, 0, 600, 400).data;
    const bright = (from, to) => { let n = 0; for (let i = from * 600 * 4; i < to * 600 * 4; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 150) n++; return n; };
    const out = { above: bright(0, 190), below: bright(210, 400), corner: [...d.slice(d.length - 4, d.length - 1)] };
    stage.dispose(); el.remove();
    return out;
  };`;
const { outputFiles } = await esbuild.build({ stdin: { contents: entry, resolveDir: root }, bundle: true, write: false, format: "iife", logLevel: "silent" });
const page = await cdp.open({ html: `<!doctype html><meta charset="utf-8"><body><script>${outputFiles[0].text}</script>` });
if (!page) { done(); skip(NAME); }
try {
  const none = await page.ev("window.stars(false, true)"), all = await page.ev("window.stars(true, true)"), upper = await page.ev("window.stars(true, false)");
  same("a sky without stars has none", [none.above, none.below], [0, 0]);
  ok(all.above > 30 && all.below > 30, `a sky in open space has stars all round (${all.above} above, ${all.below} below)`);
  ok(upper.above > 30 && upper.below === 0, `a sky over ground keeps them overhead (${upper.above} above, ${upper.below} below)`);
  same("and the haze reaches the screen as itself", none.corner, [7, 11, 24]);
} finally { await page.close(); }
done();
