// The shared surfaces and land: textures that keep their size on any shape, and a landscape that leaves a view's ground clear.
//   node tests/test_surfaces.js
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import cdp from "./cdp.cjs";
import { checks, skip } from "./kit.js";
import { landLayout } from "../src/terrain.js";

const NAME = "surfaces", { ok, same, done } = checks(NAME);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// the land, as plain numbers
const core = { x: [-30, 30], z: [-20, 25] }, land = landLayout(core);
const grid = [];
for (let x = -200; x <= 200; x += 4) for (let z = -200; z <= 200; z += 4) grid.push([x, z]);
const inCore = ([x, z]) => x >= core.x[0] - 2 && x <= core.x[1] + 2 && z >= core.z[0] - 2 && z <= core.z[1] + 2;
same("the ground under the view is flat", grid.filter(p => inCore(p) && land.height(...p) !== 0), []);
const far = grid.filter(([x, z]) => Math.hypot(x, z) > 110).map(p => land.height(...p));
ok(Math.max(...far) > 4, `hills rise around it (${Math.max(...far).toFixed(1)})`);
ok(Math.max(...far) < 20, `and stay low enough to see over (${Math.max(...far).toFixed(1)})`);
const { lake } = land;
ok(!!lake && !inCore([lake.x - lake.r, lake.z]) && !inCore([lake.x + lake.r, lake.z]) && !inCore([lake.x, lake.z - lake.r]) && !inCore([lake.x, lake.z + lake.r]), "there is a lake, clear of the view's ground");
ok(land.height(lake.x, lake.z) < lake.level, "its bed lies under the water");
ok(land.trees.length > 100, `woods grow on it (${land.trees.length} trees)`);
same("no tree stands on the view's ground", land.trees.filter(t => inCore([t.x, t.z])).length, 0);
same("or in the water", land.trees.filter(t => Math.hypot(t.x - lake.x, t.z - lake.z) < lake.r).length, 0);
same("every tree stands on the ground", land.trees.filter(t => Math.abs(t.y - land.height(t.x, t.z)) > 0.01).length, 0);
ok(land.rocks.length > 10, `with rocks among them (${land.rocks.length})`);
// close to the view's ground: bushes and farm fields, so the near land is not bare, and a shore in sight
const away = (x, z) => Math.hypot(Math.max(core.x[0] - x, 0, x - core.x[1]), Math.max(core.z[0] - z, 0, z - core.z[1]));
const bushes = land.bushes || [], fields = land.fields || [];
ok(bushes.filter(b => away(b.x, b.z) < 20).length > 60, `bushes grow close by (${bushes.filter(b => away(b.x, b.z) < 20).length})`);
same("none on the view's ground or in the water", bushes.filter(b => inCore([b.x, b.z]) || Math.hypot(b.x - lake.x, b.z - lake.z) < lake.r).length, 0);
ok(fields.length >= 8, `farm fields lie round it (${fields.length})`);
same("no field reaches the view's ground or the lake", fields.filter(f => { const half = Math.hypot(f.w, f.d) / 2; return away(f.x, f.z) < half || Math.hypot(f.x - lake.x, f.z - lake.z) < half + lake.r; }).length, 0);
ok(away(lake.x, lake.z) - lake.r < 16, `the shore is near enough to see (${(away(lake.x, lake.z) - lake.r).toFixed(1)})`);
same("the same ground gets the same land",JSON.stringify(landLayout(core)) === JSON.stringify(land), true);

// the surfaces, drawn
const entry = `
  import { makeStage } from "./src/stage.js";
  import { surface, SURFACES } from "./src/surfaces.js";
  import { landscape } from "./src/terrain.js";
  import { Mesh, BoxGeometry, Color, MeshBasicMaterial } from "three";
  const pixels = async stage => {
    const img = new Image(); img.src = stage.snapshot(); await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    return { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data };
  };
  const stageOf = () => { const el = document.createElement("div"); el.style.cssText = "width:400px;height:400px"; document.body.appendChild(el); return [makeStage(el, { bg: "#101014" }, { fog: false, quality: "plain", lit: true }), el]; };
  // a slab seen from above, scaled from a unit box, from one fixed place: the brightness along its middle line
  window.slab = async (kind, width, unlit) => {
    const [stage, el] = stageOf(), matte = unlit ? new MeshBasicMaterial({ color: "#c0c0c0" }) : stage.material("matte", "#c0c0c0"), material = kind ? surface(matte, kind) : matte;
    const box = new Mesh(new BoxGeometry(1, 1, 1), material); box.scale.set(width, 1, width); stage.scene.add(box);
    stage.orbit(0, 1.5707, 40);   // no fit(): the camera stays put whatever the slab's size
    const p = await pixels(stage), row = [];
    for (let i = p.w * 0.3; i < p.w * 0.7; i++) row.push(p.d[((p.h >> 1) * p.w + Math.floor(i)) * 4]);
    // the picture the material drew, as the page sees it: the same for the same kind every time
    let sum = 0; for (let i = 0; i < p.d.length; i += 997) sum = (sum * 31 + p.d[i]) % 1000003;
    let count = 0; material.userData.surface?.addEventListener("dispose", () => count++); material.dispose();
    const freed = count;   // read before the stage's own teardown frees what is left
    stage.dispose(); el.remove(); return { sum, freed, row };
  };
  window.kinds = () => Object.keys(SURFACES);
  window.land = async () => {
    const [stage, el] = stageOf(), made = landscape(stage, { core: { x: [-10, 10], z: [-10, 10] }, base: new Color("#101014"), dim: 0.3 });
    stage.scene.add(made.group);
    const meshes = []; made.group.traverse(o => { if (o.isMesh) meshes.push(o); });
    const out = { meshes: meshes.length, framed: meshes.filter(o => !o.userData.backdrop).length, textured: meshes.filter(o => o.material.userData.surface).length, trees: made.counts.trees, water: made.counts.water };
    stage.dispose(); el.remove(); return out;
  };`;
const bundle = await esbuild.build({ stdin: { contents: entry, resolveDir: root }, bundle: true, write: false, format: "iife", logLevel: "silent" });
const code = bundle.outputFiles[0].text.split("</script").join("<" + String.fromCharCode(92) + "/script");
const tab = await cdp.open({ html: `<!doctype html><meta charset="utf-8"><body><script>${code}</script>` });
if (!tab) skip(NAME);
const kinds = await tab.ev("window.kinds()");
same("the kit holds the surfaces views need", ["asphalt", "paving", "grass", "gravel", "cobble", "plaster", "water"].filter(k => !kinds.includes(k)), []);
// the same slab with no surface: what its light alone does along the line is not texture
const bare = await tab.ev("window.slab(null, 12)");
const texture = row => { const d = row.map((v, i) => v - bare.row[i]), mean = d.reduce((a, b) => a + b, 0) / d.length; return Math.sqrt(d.reduce((a, b) => a + (b - mean) ** 2, 0) / d.length); };
const flat = [];
for (const kind of kinds) { const s = await tab.ev(`window.slab("${kind}", 12)`), t = texture(s.row); console.log(`  ${kind}: ${t.toFixed(2)}`); if (!(t > 1.5)) flat.push([kind, +t.toFixed(2)]); same(`${kind}: freed with its material`, s.freed, 1); }
same("every surface shows a texture, not a flat colour", flat, []);
// an unlit material too (the sea floor): its shader has no lit normal to read, and a shader that fails to compile draws nothing
const unlit = await tab.ev(`window.slab("plaster", 12, true)`), plain = await tab.ev(`window.slab(null, 12, true)`);
ok(unlit.row.reduce((s, v, i) => s + Math.abs(v - plain.row[i]), 0) / plain.row.length > 1.5 && Math.max(...unlit.row) > 60, `an unlit shape is drawn and textured (${Math.max(...unlit.row)} brightest)`);
const a = await tab.ev(`window.slab("paving", 12)`), b = await tab.ev(`window.slab("paving", 12)`);
same("a surface is drawn the same each time", a.sum, b.sum);
// two slabs of different widths seen from one place: the ground both cover looks the same, so the texture did not stretch
const narrow = await tab.ev(`window.slab("paving", 20)`), wide = await tab.ev(`window.slab("paving", 48)`);
const off = narrow.row.reduce((sum, v, i) => sum + Math.abs(v - wide.row[i]), 0) / narrow.row.length;
ok(off < 1.5, `a texture keeps its size in the world instead of stretching with the shape (${off.toFixed(2)} apart)`);
const l = await tab.ev("window.land()");
ok(l.meshes >= 4 && l.trees > 100 && l.water === 1, `the land is drawn with its woods and lake (${JSON.stringify(l)})`);
same("none of it is framed as the view's own", l.framed, 0);
ok(l.textured >= 2, "its ground and water are textured");
await tab.close();
done();
