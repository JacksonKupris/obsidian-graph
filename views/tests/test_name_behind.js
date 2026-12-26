// A note's name goes while something solid stands between it and the camera: the real stage and the real label layer, with a
// wall in front of one of two named points. The picked note's name (strong) and a group's name stay.
//   node tests/test_name_behind.js
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import cdp from "./cdp.cjs";
import { checks, skip } from "./kit.js";

const NAME = "name behind", { ok, same, done } = checks(NAME);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = `
  import { makeStage } from "./src/stage.js";
  import { makeFrame } from "./src/frame.js";
  import { Mesh, BoxGeometry, MeshBasicMaterial } from "three";
  window.shown = () => {
    const el = document.createElement("div"); el.style.cssText = "position:relative;width:800px;height:600px"; document.body.appendChild(el);
    const theme = { bg: "#101014", fg: "#eeeeee", muted: "#999999", accent: "#77aaff", warn: "#ffaa44" };
    const stage = makeStage(el, theme, { fog: false }), frame = makeFrame(el, theme);
    const wall = new Mesh(new BoxGeometry(3, 6, 1), new MeshBasicMaterial({ color: "#888888" })); wall.position.set(-6, 0, 4); stage.scene.add(wall);
    stage.fit({ dist: 40, yaw: 0, pitch: 0 }); stage.orbit(0, 0, 40); stage.render();
    frame.labels([
      { note: "open", text: "In the open", at: [-1, 0, 0] },
      { note: "hidden", text: "Behind the wall", at: [-6, 0, 0] },
      { note: "picked", text: "Picked one", at: [-6, 1.5, 0], strong: true },
      { text: "A group", at: [-6, -1.5, 0] },
    ]);
    frame.place(stage);
    return [...el.querySelectorAll(".vgv-frame *")].filter(n => n.style.transform && n.style.whiteSpace === "nowrap" && n.style.display !== "none").map(n => n.textContent).sort();
  };`;
const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: root }, bundle: true, write: false, format: "iife", logLevel: "silent" });
const code = bundle.outputFiles[0].text.split("</script").join("<" + String.fromCharCode(92) + "/script");
const page = await cdp.open({ html: `<!doctype html><meta charset="utf-8"><body><script>${code}</script>` });
if (!page) skip(NAME);
try {
  same("only the note behind the wall loses its name", await page.ev("window.shown()"), ["A group", "In the open", "Picked one"]);
} finally { await page.close(); }
done();
